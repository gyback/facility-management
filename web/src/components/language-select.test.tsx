import { captureInvitationToken } from "@/auth/invitation-token";
import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, lakeCabin, registeredUser, server } from "@/test/server";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

const stays = `/facilities/${lakeCabin.id}?from=2027-07-01&to=2027-08-01`;

function useBrowserLanguages(...languages: string[]) {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
}

function blockStorage() {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the language", () => {
  it("follows the browser until the user chooses one", async () => {
    useBrowserLanguages("sv-SE", "en-GB");
    await renderApp({ signedIn: false });

    expect(await screen.findByRole("heading", { name: "Logga in" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Språk" })).toHaveValue("sv");
    expect(document.documentElement.lang).toBe("sv-SE");
    expect(localStorage).toHaveLength(0);
  });

  it("changes the texts, dates, title and lang, and is remembered", async () => {
    const { container } = await renderApp({ path: stays });
    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en-US");

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Language" }), "Svenska");

    const title = "Vistelser på Lake Cabin";
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(await screen.findByText(/^lör 10 juli 2027 till mån 12 juli 2027$/)).toBeInTheDocument();
    expect(screen.getByText("4 personer")).toBeInTheDocument();
    expect(document.title).toBe(`${title} – Facility Management`);
    expect(document.documentElement.lang).toBe("sv");
    await expectAccessible(container);

    cleanup();
    await renderApp({ path: stays });
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
  });

  it("shows English dates the way the browser's region writes them", async () => {
    useBrowserLanguages("sv-SE", "sv", "en-US", "en");
    await renderApp({ path: stays });

    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Språk" }),
      "English",
    );

    expect(await screen.findByText(/^Sat, 10 Jul 2027 to Mon, 12 Jul 2027$/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en-SE");
  });

  it("can be chosen on the invitation screen, which keeps what was filled in", async () => {
    server.use(
      http.get(`${apiBaseUrl}/users/me`, () =>
        HttpResponse.json({ ...registeredUser, isRegistered: false, userId: null }),
      ),
    );
    window.history.replaceState(null, "", "/invitations/accept#token=secret");
    captureInvitationToken();
    await renderApp({ path: "/invitations/accept" });
    await userEvent.type(await screen.findByLabelText(/^Your name/), "Astrid Lind");

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Language" }), "Svenska");

    expect(screen.getByRole("heading", { name: "Tacka ja till din inbjudan" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Ditt namn/)).toHaveValue("Astrid Lind");
  });

  it("ignores a saved language that the app does not have", async () => {
    localStorage.setItem("language", "de");
    await renderApp({ signedIn: false });

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("can still be changed when local storage is unavailable", async () => {
    blockStorage();
    await renderApp({ signedIn: false });

    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Language" }),
      "Svenska",
    );

    expect(screen.getByRole("heading", { name: "Logga in" })).toBeInTheDocument();
  });
});
