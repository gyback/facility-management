import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, server } from "@/test/server";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { describe, expect, it } from "vitest";

const wakingUp =
  "Waking up the service. This can take up to a minute when nobody has used it for a while.";

describe("HelpScreen", () => {
  it("opens from the header and leads back to the places", async () => {
    await renderApp();

    await userEvent.click(await screen.findByRole("link", { name: "Help" }));
    expect(await screen.findByRole("heading", { name: "Help" })).toBeInTheDocument();
    expect(document.title).toBe("Help – Facility Management");

    await userEvent.click(screen.getByRole("link", { name: "Go to your places" }));
    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
  });

  it("explains a cold start while the service is still waking up", async () => {
    server.use(http.all(`${apiBaseUrl}/*`, () => delay("infinite")));
    const { container } = await renderApp({ path: "/help" });

    expect(
      await screen.findByRole("heading", { name: "Why does it sometimes take a while to open?" }),
    ).toBeInTheDocument();
    expect(screen.getByText(wakingUp)).toBeInTheDocument();
    await expectAccessible(container);
  });
});
