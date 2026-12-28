import type { components } from "@/api/client";
import { expectAccessible, renderApp } from "@/test/render-app";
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
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

type Schemas = components["schemas"];

const path = "/profile";
const userUrl = `${apiBaseUrl}/users/me`;

/** A small API in which Astrid, the user, has a stay with a comment, and can change the name. */
function api() {
  const state = { name: "Astrid", requests: [] as unknown[] };
  const ownStay = () => ({ ...stay, ownerId: astrid.userId, ownerDisplayName: state.name });
  server.use(
    http.get(userUrl, () => HttpResponse.json({ ...registeredUser, displayName: state.name })),
    http.put(userUrl, async ({ request }) => {
      const body = (await request.json()) as Schemas["UpdateCurrentUserRequest"];
      state.requests.push(body);
      state.name = body.displayName;
      return HttpResponse.json({ warnings: [] });
    }),
    http.get(`${apiBaseUrl}/facilities/${lakeCabin.id}`, () =>
      HttpResponse.json(facility({ ...astrid, displayName: state.name }, bjorn)),
    ),
    http.get(`${apiBaseUrl}/facilities/${lakeCabin.id}/stays`, () =>
      HttpResponse.json(calendar(ownStay())),
    ),
    http.get(`${apiBaseUrl}/stays/${stay.id}`, () =>
      HttpResponse.json({
        ...ownStay(),
        facilityId: lakeCabin.id,
        createdAt: "2027-01-01T10:00:00Z",
        deletedAt: null,
        deletedByUserId: null,
      }),
    ),
    http.get(`${apiBaseUrl}/stays/${stay.id}/comments`, () =>
      HttpResponse.json([
        {
          id: "0198c0de-0000-7000-8000-000000000005",
          authorId: astrid.userId,
          authorDisplayName: state.name,
          body: "Is there room for five?",
          postedAt: "2027-01-01T10:00:00Z",
          editedAt: null,
          isDeleted: false,
        },
      ]),
    ),
  );
  return state;
}

const openDialog = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Change your name" }));
  return within(screen.getByRole("dialog"));
};
const follow = async (name: string) => {
  await userEvent.click(await screen.findByRole("link", { name }));
};

describe("ProfileScreen", () => {
  it("changes the name", async () => {
    const state = api();
    const { container } = await renderApp({ path: "/facilities" });
    await follow("Profile");
    const heading = await screen.findByRole("heading", { name: "Your profile" });
    expect(window.location.pathname).toBe(path);
    await expectAccessible(container);

    const dialog = await openDialog();
    await expectAccessible(document.body);
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(/^Everyone you share a place/);
    const name = dialog.getByLabelText("Your name");
    expect(name).toHaveValue("Astrid");
    await userEvent.clear(name);
    await userEvent.type(name, " Astrid Lind ");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Your new name is saved.")).toBeInTheDocument();
    expect(state.requests).toEqual([{ displayName: "Astrid Lind" }]);
    expect(screen.getByText("Astrid Lind")).toBeInTheDocument();
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
  });

  it("shows the new name on the stays, comments and members that were already loaded", async () => {
    api();
    await renderApp({ path: `/facilities/${lakeCabin.id}/members` });
    await screen.findByText("Astrid (you)");
    await follow("Back to the stays");
    await follow("Astrid");
    await screen.findByText("Is there room for five?");
    expect(screen.getAllByText("Astrid")).toHaveLength(2);

    await follow("Profile");
    const dialog = await openDialog();
    const name = dialog.getByLabelText("Your name");
    await userEvent.clear(name);
    await userEvent.type(name, "Embla");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await screen.findByText("Your new name is saved.");

    // With one place, the list of places opens it.
    await follow("Go to your places");
    await follow("Embla");
    await screen.findByText("Is there room for five?");
    await waitFor(() => {
      expect(screen.getAllByText("Embla")).toHaveLength(2);
    });
    expect(screen.queryByText("Astrid")).not.toBeInTheDocument();
    await follow("Back to the stays");
    await follow("Members");
    expect(await screen.findByText("Embla (you)")).toBeInTheDocument();
  });

  it("asks for a name before it asks the API", async () => {
    const state = api();
    await renderApp({ path });
    const dialog = await openDialog();
    const name = dialog.getByLabelText("Your name");
    await userEvent.clear(name);
    await userEvent.type(name, "  ");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(name).toHaveAccessibleDescription("This is required.");
    });
    expect(state.requests).toEqual([]);
  });

  it("shows the API's validation error at the field", async () => {
    api();
    server.use(
      http.put(userUrl, () =>
        problem(400, "validation-failed", {
          errors: {
            displayName: [
              { code: "too-long", message: "Server text", parameters: { maxLength: 200 } },
            ],
          },
        }),
      ),
    );
    await renderApp({ path });
    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(dialog.getByLabelText("Your name")).toHaveAccessibleDescription(
        "Use at most 200 characters.",
      );
    });
    expect(dialog.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the old name when saving fails", async () => {
    api();
    server.use(http.put(userUrl, () => problem(500, "internal-error")));
    await renderApp({ path });
    const dialog = await openDialog();
    await userEvent.type(dialog.getByLabelText("Your name"), " Lind");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side.");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Astrid")).toBeInTheDocument();
    expect(screen.queryByText("Your new name is saved.")).not.toBeInTheDocument();
  });
});
