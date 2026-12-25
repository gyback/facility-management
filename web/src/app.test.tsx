import { createUser, expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, authority, lakeCabin, problem, registeredUser, server } from "@/test/server";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { UserManager } from "oidc-client-ts";
import { describe, expect, it, vi } from "vitest";

const home = "Stays at Lake Cabin";

describe("signed out", () => {
  it("shows the sign-in screen and comes back to the same page", async () => {
    const { container, signIn } = await renderApp({ signedIn: false, path: "/stays/1?from=2027" });

    await userEvent.click(await screen.findByRole("button", { name: "Sign in" }));

    expect(signIn).toHaveBeenCalledWith({ state: { returnTo: "/stays/1?from=2027" } });
    await expectAccessible(container);
  });

  it("says so when signing in failed, and does not come back to the callback", async () => {
    const { signIn } = await renderApp({
      signedIn: false,
      path: "/auth/callback?error=access_denied&state=unknown",
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("Signing in didn’t work.");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(signIn).toHaveBeenCalledWith({ state: { returnTo: "/" } });
  });
});

describe("signing in", () => {
  it("returns to the original page and takes the code out of the address", async () => {
    vi.spyOn(UserManager.prototype, "signinCallback").mockResolvedValue(
      createUser({ returnTo: `/facilities/${lakeCabin.id}?from=2027-07-01&to=2027-08-01` }),
    );
    await renderApp({ path: "/auth/callback?code=code-1&state=state-1" });

    expect(await screen.findByRole("heading", { name: home })).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(
      `/facilities/${lakeCabin.id}?from=2027-07-01&to=2027-08-01`,
    );
  });
});

describe("signing out", () => {
  it("does not claim that signing in failed when the provider cannot be reached", async () => {
    server.use(
      http.get(`${authority}/.well-known/openid-configuration`, () => HttpResponse.error()),
    );
    // Aborts the navigation that failed; jsdom does not implement it.
    vi.spyOn(window, "stop").mockImplementation(() => undefined);
    await renderApp();

    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You’re signed out of this app");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("signed in", () => {
  it("shows a page for an address that does not exist", async () => {
    await renderApp({ path: "/nowhere" });

    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });

  it("shows a failure with a reference, never the server's text, and tries again", async () => {
    server.use(http.get(`${apiBaseUrl}/facilities`, () => problem(500, "internal-error")));
    await renderApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong on our side.");
    expect(alert).toHaveTextContent("Reference: trace-1");
    expect(alert).not.toHaveTextContent("Server");

    server.resetHandlers();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: home })).toBeInTheDocument();
  });

  it("shows a translated failure when a screen crashes, never the exception", async () => {
    // React logs the exception that the router catches.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    server.use(http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([null])));
    await renderApp();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something unexpected happened.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText(/null/)).not.toBeInTheDocument();
  });

  it("returns to the sign-in screen when the API refuses the token", async () => {
    server.use(http.get(`${apiBaseUrl}/users/me`, () => problem(401, "unauthenticated")));
    await renderApp();

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("not registered", () => {
  it("shows only how to get an invitation", async () => {
    server.use(
      http.get(`${apiBaseUrl}/users/me`, () =>
        HttpResponse.json({ ...registeredUser, isRegistered: false, userId: null }),
      ),
      http.get(`${apiBaseUrl}/facilities`, () => problem(403, "user-not-registered")),
    );
    const { container } = await renderApp();

    expect(
      await screen.findByRole("heading", { name: "Ask for an invitation" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: home })).not.toBeInTheDocument();
    await expectAccessible(container);
  });

  it("switches to that screen when another request finds out", async () => {
    let registered = true;
    server.use(
      http.get(`${apiBaseUrl}/users/me`, () =>
        HttpResponse.json({ ...registeredUser, isRegistered: registered }),
      ),
      http.get(`${apiBaseUrl}/facilities`, async () => {
        await waitFor(() => {
          expect(screen.getByRole("banner")).toBeInTheDocument();
        });
        registered = false;
        return problem(403, "user-not-registered");
      }),
    );
    await renderApp();

    expect(
      await screen.findByRole("heading", { name: "Ask for an invitation" }),
    ).toBeInTheDocument();
  });
});
