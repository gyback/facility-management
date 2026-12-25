import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { apiUrl, bootstrapFacility } from "./stack.ts";

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
}

test("sign in, create a stay and see the capacity warning", async ({ page }) => {
  const invitationToken = bootstrapFacility("Lake Cabin", 2);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expectAccessible(page);

  const currentUserRequest = page.waitForRequest(
    (request) => request.url() === `${apiUrl}/users/me` && request.method() === "GET",
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  // The mock server's own login page.
  await page.locator("input[name=username]").fill("astrid");
  await page.locator("[type=submit]").click();

  const authorization = await (await currentUserRequest).headerValue("Authorization");
  // Compose doesn't wait until the API answers. The app tries again for about a minute.
  await expect(page.getByRole("heading", { name: "Ask for an invitation" })).toBeVisible({
    timeout: 75_000,
  });
  await expectAccessible(page);

  // There is no screen for accepting an invitation yet.
  const accepted = await page.request.post(`${apiUrl}/invitations/accept`, {
    headers: { Authorization: authorization ?? "", "Idempotency-Key": randomUUID() },
    data: { token: invitationToken, displayName: "Astrid" },
  });
  expect(accepted.status(), await accepted.text()).toBe(200);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Stays at Lake Cabin" })).toBeVisible();
  await expect(page.getByText("Nobody has planned a stay on these dates yet.")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Add a stay" }).click();
  await expect(page.getByRole("heading", { name: "Add a stay" })).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel("Arrival").fill("2030-07-01");
  await page.getByLabel("Departure").fill("2030-07-04");
  await page.getByLabel("Number of people").fill("3");
  await page.getByRole("button", { name: "Save stay" }).click();

  await expect(page.getByRole("heading", { name: "Your stay is saved" })).toBeVisible();
  await expect(
    page.getByText("3 nights have more people than the 2 the place sleeps."),
  ).toBeVisible();
  // The night of 4 July is not part of the stay.
  await expect(page.getByRole("main").getByRole("listitem")).toHaveText([/1 Jul\D+3 Jul 2030/]);
  await expectAccessible(page);

  await page.getByRole("link", { name: "See the stays" }).click();
  await expect(page.getByRole("heading", { name: "Stays at Lake Cabin" })).toBeVisible();
  await expect(page.getByText("Astrid", { exact: true })).toBeVisible();
  await expect(page.getByText("3 people")).toBeVisible();
  await expectAccessible(page);
});
