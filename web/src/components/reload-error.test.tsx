import { renderApp } from "@/test/render-app";
import {
  apiBaseUrl,
  astrid,
  bjorn,
  calendar,
  facility,
  lakeCabin,
  problem,
  registeredUser,
  server,
  stay,
} from "@/test/server";
import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

const message = "We couldn’t load the latest. What you see may be out of date.";
const administered = { ...lakeCabin, role: "administrator" };
const facilityUrl = `${apiBaseUrl}/facilities/${lakeCabin.id}`;
const membersPath = `/facilities/${lakeCabin.id}/members`;

/** As when the user comes back to the tab after a while. */
const comeBack = () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
};

afterEach(() => {
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
});

const screens = [
  {
    name: "the stay",
    path: `/stays/${stay.id}`,
    url: `${apiBaseUrl}/stays/${stay.id}`,
    data: {
      ...stay,
      facilityId: lakeCabin.id,
      createdAt: "2027-01-01T10:00:00Z",
      deletedAt: null,
      deletedByUserId: null,
    },
    shown: "4 people",
    heading: "Bjorn’s stay",
  },
  {
    name: "the stays",
    path: `/facilities/${lakeCabin.id}?from=2027-07-01&to=2027-08-01`,
    url: `${facilityUrl}/stays`,
    data: calendar(stay),
    shown: "4 people",
    heading: "Stays at Lake Cabin",
  },
  {
    name: "the facilities",
    path: "/facilities",
    url: `${apiBaseUrl}/facilities`,
    data: [lakeCabin, { ...lakeCabin, id: "other", name: "Beach House" }],
    shown: "Beach House",
    heading: "Your places",
  },
  {
    name: "the members",
    path: membersPath,
    url: facilityUrl,
    data: facility(astrid, bjorn),
    shown: "Bjorn",
    heading: "Members of Lake Cabin",
  },
  {
    name: "the user's role",
    path: membersPath,
    url: `${apiBaseUrl}/facilities`,
    data: [lakeCabin],
    shown: "Bjorn",
    heading: "Members of Lake Cabin",
  },
  {
    name: "the settings",
    path: `/facilities/${lakeCabin.id}/settings`,
    url: facilityUrl,
    data: facility(astrid, bjorn),
    shown: "12 people",
    heading: "Settings of Lake Cabin",
  },
  {
    name: "the profile",
    path: "/profile",
    url: `${apiBaseUrl}/users/me`,
    data: registeredUser,
    shown: "Astrid",
    heading: "Your profile",
  },
  {
    name: "the pending invitations",
    path: membersPath,
    url: `${facilityUrl}/invitations`,
    data: [
      {
        id: "invitation-1",
        role: "owner",
        createdAt: "2027-07-01T10:00:00Z",
        expiresAt: "2027-07-15T10:00:00Z",
      },
    ],
    shown: /^Created/,
    heading: "Pending invitations",
  },
];

describe("ReloadError", () => {
  it.each(screens)(
    "keeps $name on the screen, and loads it again",
    async ({ path, url, data, shown, heading }) => {
      server.use(
        // The first one that matches answers.
        http.get(url, () => HttpResponse.json(data)),
        http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([administered])),
        http.get(`${facilityUrl}/invitations`, () => HttpResponse.json([])),
      );
      await renderApp({ path });
      await screen.findByText(shown);
      expect(screen.queryByText(message)).not.toBeInTheDocument();

      server.use(http.get(url, () => problem(500, "internal-error")));
      comeBack();
      const status = (await screen.findByText(message)).closest("[role=status]");
      expect(status).toHaveTextContent("Something went wrong on our side.");
      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(document.body).toHaveFocus();

      server.use(http.get(url, () => HttpResponse.json(data)));
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() => {
        expect(screen.queryByText(message)).not.toBeInTheDocument();
      });
      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: heading })).toHaveFocus();
    },
  );

  it.each([
    {
      name: "invitations",
      path: membersPath,
      url: `${facilityUrl}/invitations`,
      data: [],
      empty: "There are no invitations waiting to be accepted.",
    },
    {
      name: "stays",
      path: `/facilities/${lakeCabin.id}?from=2027-07-01&to=2027-08-01`,
      url: `${facilityUrl}/stays`,
      data: calendar(),
      empty: "Nobody has planned a stay on these dates yet.",
    },
    {
      name: "facilities",
      path: "/facilities",
      url: `${apiBaseUrl}/facilities`,
      data: [],
      empty: "You don’t have access to any places yet.",
    },
  ])("does not claim that there are no $name", async ({ path, url, data, empty }) => {
    server.use(
      // The first one that matches answers.
      http.get(url, () => HttpResponse.json(data)),
      http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([administered])),
    );
    await renderApp({ path });
    await screen.findByText(empty);

    server.use(http.get(url, () => problem(500, "internal-error")));
    comeBack();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByText(empty)).not.toBeInTheDocument();

    server.use(http.get(url, () => HttpResponse.json(data)));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(empty)).toBeInTheDocument();
  });

  it("says that it is loading, and announces it when that fails too", async () => {
    await renderApp({ path: membersPath });
    await screen.findByText("Bjorn");
    server.use(http.get(facilityUrl, () => problem(500, "internal-error")));
    comeBack();
    const first = await screen.findByText(message);

    server.use(
      http.get(facilityUrl, async () => {
        await delay(50);
        return problem(500, "internal-error");
      }),
    );
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_000);
    const button = screen.getByRole("button", { name: "Try again" });
    await userEvent.click(button);

    expect(await screen.findByText("Loading…")).toBeInTheDocument();
    expect(first).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    });
    // Another element, which a screen reader reads again.
    expect(first).not.toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("treats a later reload as its own once trying again has failed", async () => {
    await renderApp({ path: membersPath });
    await screen.findByText("Bjorn");
    server.use(http.get(facilityUrl, () => problem(500, "internal-error")));
    comeBack();
    const first = await screen.findByText(message);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_000);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(first).not.toBeInTheDocument();
    });

    // The user goes on, and the data loads again without being asked to.
    await userEvent.click(document.body);
    expect(document.body).toHaveFocus();
    let answer: (() => void) | undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const requested = vi.fn();
    server.use(
      http.get(facilityUrl, async () => {
        requested();
        await answered;
        return HttpResponse.json(facility(astrid, bjorn));
      }),
    );
    comeBack();
    await waitFor(() => {
      expect(requested).toHaveBeenCalled();
    });
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();

    answer?.();
    await waitFor(() => {
      expect(screen.queryByText(message)).not.toBeInTheDocument();
    });
    expect(document.body).toHaveFocus();
  });
});
