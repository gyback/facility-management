import type { ProblemCode } from "@/api/client";
import { createUser, expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, lakeCabin, problem, registeredUser, server } from "@/test/server";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { UserManager } from "oidc-client-ts";
import { describe, expect, it, vi } from "vitest";

const path = "/invitations/accept";
const link = `${path}#token=secret-1`;
const nameLabel = "Your name, as the others will see it";

const accepted = () =>
  HttpResponse.json({
    facilityId: lakeCabin.id,
    userId: registeredUser.userId,
    role: "member",
    warnings: [],
  });

/**
 * Answers like the API for someone who is not registered until an invitation is accepted. Each
 * response is used in turn, and then accepting succeeds.
 */
function answer(responses: (() => Response)[] = [], displayName: string | null = null) {
  const requests: { body: unknown; key: string | null }[] = [];
  let isRegistered = false;
  server.use(
    http.get(`${apiBaseUrl}/users/me`, () =>
      HttpResponse.json(
        isRegistered
          ? registeredUser
          : { ...registeredUser, isRegistered, userId: null, displayName },
      ),
    ),
    http.post(`${apiBaseUrl}/invitations/accept`, async ({ request }) => {
      requests.push({ body: await request.json(), key: request.headers.get("Idempotency-Key") });
      const next = responses.shift();
      if (next) return next();
      isRegistered = true;
      return accepted();
    }),
  );
  return requests;
}

const accept = async () =>
  userEvent.click(await screen.findByRole("button", { name: "Accept invitation" }));

/** The values in session storage that hold the token. */
const stored = () =>
  Array.from({ length: sessionStorage.length }, (_, index) =>
    sessionStorage.getItem(sessionStorage.key(index) ?? ""),
  ).filter((value) => value?.includes("secret-1"));

describe("AcceptInvitationScreen", () => {
  it("takes the token out of the address, sends it in the body and opens the facility", async () => {
    const requests = answer();
    const { container } = await renderApp({ path: link });
    expect(window.location.href).not.toContain("secret-1");

    await userEvent.type(await screen.findByLabelText(nameLabel), "Astrid");
    expect(document.title).toBe("Accept your invitation – Facility Management");
    await expectAccessible(container);
    await accept();

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/facilities/${lakeCabin.id}`);
    expect(requests).toEqual([
      {
        body: { token: "secret-1", displayName: "Astrid" },
        key: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      },
    ]);
    expect(stored()).toEqual([]);
  });

  it("never shows a new user how to get an invitation", async () => {
    answer();
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      seen.push(document.body.textContent);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    await renderApp({ path: link });
    await userEvent.type(await screen.findByLabelText(nameLabel), "Astrid");
    await accept();
    await screen.findByRole("heading", { name: "Stays at Lake Cabin" });
    observer.disconnect();

    expect(seen.filter((text) => text.includes("Ask for an invitation"))).toEqual([]);
  });

  it("keeps the token while signing in", async () => {
    const requests = answer([], "Astrid");
    const { container, signIn } = await renderApp({ signedIn: false, path: link });
    expect(await screen.findByText(/You’ve been invited\./)).toBeInTheDocument();
    expect(window.location.href).not.toContain("secret-1");
    await expectAccessible(container);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(signIn).toHaveBeenCalledWith({ state: { returnTo: path } });

    // The identity provider sends the browser back, which loads the app again.
    cleanup();
    vi.spyOn(UserManager.prototype, "signinCallback").mockResolvedValue(
      createUser({ returnTo: path }),
    );
    await renderApp({ path: "/auth/callback?code=code-1&state=state-1" });
    await accept();

    await screen.findByRole("heading", { name: "Stays at Lake Cabin" });
    expect(requests).toMatchObject([{ body: { token: "secret-1", displayName: null } }]);
  });

  it.each([
    ["signing in failed", "/auth/callback?error=access_denied&state=unknown"],
    ["signing out to use another account", "/"],
  ])("comes back to the invitation after %s", async (_, address) => {
    await renderApp({ signedIn: false, path: link });
    cleanup();
    const { signIn } = await renderApp({ signedIn: false, path: address });

    expect(await screen.findByText(/You’ve been invited\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(signIn).toHaveBeenCalledWith({ state: { returnTo: path } });
  });

  it("asks for a name only if there is none to fall back on", async () => {
    const requests = answer();
    await renderApp({ path: link });
    await accept();

    expect(await screen.findByText("This is required.")).toBeInTheDocument();
    expect(requests).toEqual([]);

    cleanup();
    answer([], "Astrid from Google");
    await renderApp({ path: link });
    expect(await screen.findByLabelText(nameLabel)).toHaveAccessibleDescription(
      "Optional. If you leave it empty, we’ll use Astrid from Google.",
    );
  });

  it("does not ask a registered user for a name", async () => {
    server.use(http.post(`${apiBaseUrl}/invitations/accept`, accepted));
    await renderApp({ path: link });

    expect(await screen.findByText("You’ll join as Astrid.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await accept();
    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
  });

  it("puts a refused name on its field", async () => {
    answer([
      () =>
        problem(400, "validation-failed", {
          errors: {
            displayName: [{ code: "too-long", message: "Server", parameters: { maxLength: 100 } }],
          },
        }),
    ]);
    await renderApp({ path: link });
    await userEvent.type(await screen.findByLabelText(nameLabel), "Astrid");
    await accept();

    const field = await screen.findByLabelText(nameLabel);
    await waitFor(() => {
      expect(field).toHaveAccessibleDescription("Use at most 100 characters.");
    });
    expect(stored()).toEqual(["secret-1"]);
  });

  it.each<[number, ProblemCode, string]>([
    [409, "invitation-expired", "This invitation has expired"],
    [409, "invitation-used", "This invitation has already been used"],
    [404, "not-found", "We don’t know this invitation"],
    [409, "already-facility-member", "You’re already a member"],
  ])("explains %i %s and forgets the token", async (status, code, title) => {
    answer([() => problem(status, code)], "Astrid");
    const { container } = await renderApp({ path: link });
    await accept();

    expect(await screen.findByRole("heading", { name: title })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Accept invitation" })).not.toBeInTheDocument();
    expect(stored()).toEqual([]);
    await expectAccessible(container);
  });

  it("opens the place that an existing member already belongs to", async () => {
    const otherPlace = { ...lakeCabin, id: "0198c0de-0000-7000-8000-000000000009" };
    server.use(
      // With several places, the start page would not open one by itself.
      http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([otherPlace, lakeCabin])),
      http.post(`${apiBaseUrl}/invitations/accept`, () =>
        problem(409, "already-facility-member", { facilityId: lakeCabin.id }),
      ),
    );
    await renderApp({ path: link });
    await accept();
    const open = await screen.findByRole("link", { name: "Go to the place" });
    expect(open).toHaveAttribute("href", `/facilities/${lakeCabin.id}`);
    await userEvent.click(open);

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
  });

  it("opens the places of an existing member when the API does not say which one", async () => {
    server.use(
      http.post(`${apiBaseUrl}/invitations/accept`, () => problem(409, "already-facility-member")),
    );
    await renderApp({ path: link });
    await accept();
    await userEvent.click(await screen.findByRole("link", { name: "Go to your places" }));

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
  });

  it.each<[number, ProblemCode, string]>([
    [422, "idempotency-key-reused", "This was already saved with other details."],
    [500, "internal-error", "Something went wrong on our side."],
  ])("keeps the token after %i %s, so the user can try again", async (status, code, text) => {
    answer([() => problem(status, code)], "Astrid");
    await renderApp({ path: link });
    await accept();

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(/secret-1/)).not.toBeInTheDocument();
    expect(stored()).toEqual(["secret-1"]);
    await accept();
    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
  });

  it.each([path, `${path}#token=`])("explains a link without a token: %s", async (address) => {
    await renderApp({ path: address });

    expect(
      await screen.findByRole("heading", { name: "Open your invitation link" }),
    ).toBeInTheDocument();
  });
});
