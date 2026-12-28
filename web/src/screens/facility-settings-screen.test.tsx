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
  server,
} from "@/test/server";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

type Schemas = components["schemas"];

const path = `/facilities/${lakeCabin.id}/settings`;
const facilityUrl = `${apiBaseUrl}/facilities/${lakeCabin.id}`;

/** A small API for a facility that Astrid, the user, administers. */
function administer() {
  const state = {
    name: lakeCabin.name,
    capacity: lakeCabin.capacity,
    role: "administrator" as Schemas["FacilityRole"],
    requests: [] as unknown[],
  };
  const current = () => ({ name: state.name, capacity: state.capacity });
  server.use(
    http.get(`${apiBaseUrl}/facilities`, () =>
      HttpResponse.json([{ id: lakeCabin.id, role: state.role, ...current() }]),
    ),
    http.get(facilityUrl, () => HttpResponse.json({ ...facility(astrid, bjorn), ...current() })),
    http.get(`${facilityUrl}/stays`, () =>
      HttpResponse.json({ ...calendar(), facilityName: state.name, capacity: state.capacity }),
    ),
    http.put(`${facilityUrl}/name`, async ({ request }) => {
      const body = (await request.json()) as Schemas["RenameFacilityRequest"];
      state.requests.push(body);
      state.name = body.name;
      return HttpResponse.json({ warnings: [] });
    }),
    http.put(`${facilityUrl}/capacity`, async ({ request }) => {
      const body = (await request.json()) as Schemas["SetFacilityCapacityRequest"];
      state.requests.push(body);
      state.capacity = body.capacity;
      return HttpResponse.json({ warnings: [] });
    }),
  );
  return state;
}

const openDialog = async (name: string) => {
  await userEvent.click(await screen.findByRole("button", { name }));
  return within(screen.getByRole("dialog"));
};
const changeCapacity = "Change how many people it sleeps";

describe("FacilitySettingsScreen", () => {
  it("renames the facility, also on the stays screen", async () => {
    const state = administer();
    const { container } = await renderApp({ path: `/facilities/${lakeCabin.id}` });
    await userEvent.click(await screen.findByRole("link", { name: "Settings" }));
    expect(
      await screen.findByRole("heading", { name: "Settings of Lake Cabin" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    await expectAccessible(container);

    const dialog = await openDialog("Change name");
    await expectAccessible(document.body);
    const name = dialog.getByLabelText("Name");
    expect(name).toHaveValue("Lake Cabin");
    await userEvent.clear(name);
    await userEvent.type(name, " Forest Cabin ");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Your change is saved.")).toBeInTheDocument();
    expect(state.requests).toEqual([{ name: "Forest Cabin" }]);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Settings of Forest Cabin" })).toHaveFocus();
    });
    await userEvent.click(screen.getByRole("link", { name: "Back to the stays" }));
    expect(
      await screen.findByRole("heading", { name: "Stays at Forest Cabin" }),
    ).toBeInTheDocument();
  });

  it("changes the capacity, and says what lowering it does", async () => {
    const state = administer();
    await renderApp({ path });
    const dialog = await openDialog(changeCapacity);
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      /stays that are already planned are kept\. The calendar marks the nights/,
    );
    const capacity = dialog.getByLabelText("How many people it sleeps");
    expect(capacity).toHaveValue(12);
    await userEvent.clear(capacity);
    await userEvent.type(capacity, "4");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("4 people")).toBeInTheDocument();
    expect(state.requests).toEqual([{ capacity: 4 }]);
  });

  it("checks what the browser can see before it asks the API", async () => {
    const state = administer();
    await renderApp({ path });
    let dialog = await openDialog("Change name");
    const name = dialog.getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "  ");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(name).toHaveAccessibleDescription("This is required.");
    });
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    dialog = await openDialog(changeCapacity);
    const capacity = dialog.getByLabelText("How many people it sleeps");
    await userEvent.clear(capacity);
    await userEvent.type(capacity, "2.5");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(capacity).toHaveAccessibleDescription("Use a whole number.");
    });
    expect(state.requests).toEqual([]);
  });

  it("shows the API's validation errors at the field", async () => {
    administer();
    const message = "Server text";
    server.use(
      http.put(`${facilityUrl}/name`, () =>
        problem(400, "validation-failed", {
          errors: { name: [{ code: "too-long", message, parameters: { maxLength: 200 } }] },
        }),
      ),
      http.put(`${facilityUrl}/capacity`, () =>
        problem(400, "validation-failed", {
          errors: {
            capacity: [
              { code: "out-of-range", message, parameters: { minimum: 1, maximum: 1000 } },
            ],
          },
        }),
      ),
    );
    await renderApp({ path });

    let dialog = await openDialog("Change name");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(dialog.getByLabelText("Name")).toHaveAccessibleDescription(
        "Use at most 200 characters.",
      );
    });
    expect(dialog.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    dialog = await openDialog(changeCapacity);
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(dialog.getByLabelText("How many people it sleeps")).toHaveAccessibleDescription(
        "Must be between 1 and 1,000.",
      );
    });
  });

  it("has no controls for someone who is not an administrator", async () => {
    await renderApp({ path: `/facilities/${lakeCabin.id}` });
    await screen.findByRole("link", { name: "Members" });
    await screen.findByText("Bjorn");
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("only shows the settings to someone else who opens the address", async () => {
    await renderApp({ path });
    expect(
      await screen.findByText("Only an administrator of the place can change these."),
    ).toBeInTheDocument();
    expect(screen.getByText("12 people")).toBeInTheDocument();
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("follows the API when someone else has taken the role away", async () => {
    const state = administer();
    server.use(http.put(`${facilityUrl}/capacity`, () => problem(403, "forbidden")));
    await renderApp({ path });
    const dialog = await openDialog(changeCapacity);
    state.role = "member";
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(
      await screen.findByText("Only an administrator of the place can change these."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: changeCapacity })).not.toBeInTheDocument();
  });

  it("no longer shows the settings to someone who has been removed", async () => {
    administer();
    await renderApp({ path });
    const dialog = await openDialog("Change name");
    server.use(
      http.get(facilityUrl, () => problem(404, "not-found")),
      http.put(`${facilityUrl}/name`, () => problem(404, "not-found")),
    );
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t find this.");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByText("12 people")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t find this.");
  });

  it("shows a problem in place of the settings", async () => {
    server.use(http.get(facilityUrl, () => problem(404, "not-found")));
    await renderApp({ path });
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t find this.");
  });
});
