import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { bootstrapFacility } from "./stack.ts";

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
}

/** Signs in on the mock server's own login page. */
async function signIn(page: Page, username: string) {
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.locator("input[name=username]").fill(username);
  await page.locator("[type=submit]").click();
}

/** The Content Security Policy blocks silently, apart from a message in the console. */
function collectPolicyViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) violations.push(message.text());
  });
  return violations;
}

test("accept an invitation, set the capacity, create, change, discuss and delete a stay over it, invite someone, add a place, and change the display name", async ({
  page,
  browser,
}) => {
  const policyViolations = collectPolicyViolations(page);
  const bootstrapLink = bootstrapFacility("Lake Cabin", 8);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expectAccessible(page);

  await signIn(page, "astrid");
  // Compose doesn't wait until the API answers. The app tries again for about a minute.
  await expect(page.getByRole("heading", { name: "Ask for an invitation" })).toBeVisible({
    timeout: 75_000,
  });
  await expectAccessible(page);

  await page.goto(bootstrapLink);
  await expect(page.getByRole("heading", { name: "Accept your invitation" })).toBeVisible();
  expect(page.url()).not.toContain("token");
  await expectAccessible(page);
  await page.getByLabel("Your name, as the others will see it").fill("Astrid");
  await page.getByRole("button", { name: "Accept invitation" }).click();

  await expect(page.getByRole("heading", { name: "Stays at Lake Cabin" })).toBeVisible();
  await expect(page.getByText("Nobody has planned a stay on these dates yet.")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings of Lake Cabin" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Change how many people it sleeps" }).click();
  await expect(
    page.getByRole("dialog", { name: "Change how many people it sleeps" }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("spinbutton", { name: "How many people it sleeps" }).fill("2");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your change is saved.")).toBeVisible();
  await expect(page.getByText("2 people", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Back to the stays" }).click();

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
  await expect(page.getByText("3 people", { exact: true })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Astrid", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your stay" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Change number of people" }).click();
  await expect(page.getByRole("dialog", { name: "Change number of people" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("spinbutton", { name: "Number of people" }).fill("5");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your change is saved.")).toBeVisible();
  await expect(
    page.getByText("3 nights have more people than the 2 the place sleeps."),
  ).toBeVisible();
  await expect(page.getByText("5 people", { exact: true })).toBeVisible();
  await expectAccessible(page);

  await expect(page.getByText("Nobody has written a comment yet.")).toBeVisible();
  await page.getByLabel("Write a comment").fill("Is there room for\n<b>five</b>?");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Your comment is posted.")).toBeVisible();
  const comment = page.getByRole("region", { name: "Comments" }).getByRole("listitem").first();
  await expect(comment).toContainText("<b>five</b>?");
  await expect(page.getByLabel("Write a comment")).toHaveValue("");
  await expectAccessible(page);

  await comment.getByRole("button", { name: /^Edit your comment/ }).click();
  const editing = page.getByRole("dialog", { name: "Edit your comment" });
  await expect(editing).toBeVisible();
  await expectAccessible(page);
  await editing.getByLabel("Comment").fill("Is there room for six?");
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your comment is changed.")).toBeVisible();
  await expect(comment.getByText("Is there room for six?")).toBeVisible();
  await comment.getByRole("button", { name: /^Versions/ }).click();
  await expect(comment.getByText("<b>five</b>?")).toBeVisible();
  await expectAccessible(page);

  await comment.getByRole("button", { name: /^Delete Astrid’s comment/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete comment" }).click();
  await expect(comment.getByText("Comment deleted")).toBeVisible();
  await expect(page.getByText("Is there room for six?")).toBeHidden();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Delete stay" }).click();
  const confirmation = page.getByRole("dialog", { name: "Delete this stay?" });
  await confirmation.getByRole("button", { name: "Delete stay" }).click();
  await expect(page.getByRole("heading", { name: "Stays at Lake Cabin" })).toBeVisible();
  await expect(page.getByText("Nobody has planned a stay on these dates yet.")).toBeVisible();

  await page.getByRole("link", { name: "Members" }).click();
  await expect(page.getByRole("heading", { name: "Members of Lake Cabin" })).toBeVisible();
  await expect(page.getByText("There are no invitations waiting to be accepted.")).toBeVisible();
  await page.getByRole("button", { name: "Create invitation link" }).click();
  const invitationLink = await page.getByLabel("Invitation link").inputValue();
  await expect(page.getByRole("button", { name: /^Revoke the invitation/ })).toBeVisible();
  await expectAccessible(page);

  // Someone else, on a device of their own, who is not signed in when they open the link.
  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(invitationLink);
  await expect(guest.getByText("You’ve been invited.")).toBeVisible();
  await expectAccessible(guest);

  // The choice of a language is there before signing in, and is remembered.
  await guest.getByLabel("Language").selectOption("Svenska");
  await expect(guest.getByText("Du har fått en inbjudan.")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("Du har fått en inbjudan.")).toBeVisible();
  await expect(guest.locator("html")).toHaveAttribute("lang", "sv");
  await expectAccessible(guest);
  await guest.getByLabel("Språk").selectOption("English");

  await signIn(guest, "bjorn");
  await guest.getByLabel("Your name, as the others will see it").fill("Bjorn");
  await guest.getByRole("button", { name: "Accept invitation" }).click();
  await expect(guest.getByRole("heading", { name: "Stays at Lake Cabin" })).toBeVisible();

  // The link works once. Opening it in the same tab changes only the fragment on this page.
  await guest.goto("/invitations/accept");
  await expect(guest.getByRole("heading", { name: "Open your invitation link" })).toBeVisible();
  await guest.goto(invitationLink);
  await guest.getByRole("button", { name: "Accept invitation" }).click();
  await expect(guest.getByRole("heading", { name: "You’re already a member" })).toBeVisible();
  await expectAccessible(guest);

  await guest.getByRole("link", { name: "Go to the place" }).click();
  await guest.getByRole("link", { name: "Members" }).click();
  await expect(guest.getByText("Bjorn (you)")).toBeVisible();
  await expect(guest.getByRole("button", { name: "Change role of Astrid" })).toBeHidden();
  await context.close();

  await page.reload();
  await page.getByRole("button", { name: "Change role of Bjorn" }).click();
  await expect(page.getByRole("dialog", { name: "Change role of Bjorn" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("radio", { name: "Owner" }).click();
  await page.getByRole("button", { name: "Save role" }).click();
  await expect(page.getByText("Bjorn now has this role: Owner.")).toBeVisible();

  await page.getByRole("link", { name: "Back to the stays" }).click();
  await page.getByRole("link", { name: "Add a place" }).click();
  await expect(page.getByRole("heading", { name: "Add a place" })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("Name").fill("Beach House");
  await page.getByLabel("How many people it sleeps").fill("6");
  await page.getByRole("button", { name: "Save place" }).click();
  await expect(page.getByRole("heading", { name: "Stays at Beach House" })).toBeVisible();
  await page.getByRole("link", { name: "All your places" }).click();
  await expect(page.getByRole("link", { name: /Beach House/ })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Change your name" }).click();
  await expect(page.getByRole("dialog", { name: "Change your name" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("textbox", { name: "Your name" }).fill("Astrid Lind");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your new name is saved.")).toBeVisible();
  await page.getByRole("link", { name: "Go to your places" }).click();
  await page.getByRole("link", { name: /Lake Cabin/ }).click();
  await page.getByRole("link", { name: "Members" }).click();
  await expect(page.getByText("Astrid Lind (you)")).toBeVisible();

  expect(policyViolations).toEqual([]);
});
