import type { components } from "@/api/client";
import { expectAccessible, renderApp } from "@/test/render-app";
import {
  apiBaseUrl,
  calendar,
  lakeCabin,
  problem,
  registeredUser,
  server,
  stay as summary,
} from "@/test/server";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

type Schemas = components["schemas"];

const path = `/stays/${summary.id}`;
const stayUrl = `${apiBaseUrl}/stays/${summary.id}`;

const bjornsStay: Schemas["StayResponse"] = {
  ...summary,
  facilityId: lakeCabin.id,
  note: "Bringing the dog",
  createdAt: "2027-01-01T10:00:00Z",
  deletedAt: null,
  deletedByUserId: null,
};
const ownStay = { ...bjornsStay, ownerId: registeredUser.userId ?? "", ownerDisplayName: "Astrid" };

/** A small API for one stay. `refuse` answers the next command instead of running it. */
function serve(stay: Schemas["StayResponse"], role: Schemas["FacilityRole"] = "member") {
  const state = {
    stay: stay as Schemas["StayResponse"] | null,
    requests: [] as string[],
    warnings: [] as Schemas["WarningResponse"][],
    refuse: null as (() => Response) | null,
  };
  const run = (request: string, change: () => void) => {
    state.requests.push(request);
    const { refuse } = state;
    state.refuse = null;
    if (refuse) return refuse();
    change();
    return HttpResponse.json({ warnings: state.warnings });
  };
  server.use(
    http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([{ ...lakeCabin, role }])),
    http.get(stayUrl, () =>
      state.stay ? HttpResponse.json(state.stay) : problem(404, "not-found"),
    ),
    http.put(`${stayUrl}/:part`, async ({ request, params: { part } }) => {
      const body = (await request.json()) as Partial<Schemas["StayResponse"]>;
      return run(`PUT ${String(part)} ${JSON.stringify(body)}`, () => {
        if (state.stay) state.stay = { ...state.stay, ...body };
      });
    }),
    http.delete(stayUrl, () =>
      run("DELETE", () => {
        state.stay = null;
      }),
    ),
  );
  return state;
}

const click = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
const inDialog = () => within(screen.getByRole("dialog"));
const save = () => userEvent.click(inDialog().getByRole("button", { name: "Save" }));
const detail = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling;

describe("StayScreen", () => {
  it("opens from the list, read-only for someone else than the owner", async () => {
    serve(bjornsStay);
    await renderApp({ path: `/facilities/${lakeCabin.id}?from=2027-07-01&to=2027-08-01` });
    await userEvent.click(await screen.findByRole("link", { name: "Bjorn" }));

    expect(await screen.findByRole("heading", { name: "Bjorn’s stay" })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    expect(document.title).toBe("Bjorn’s stay – Facility Management");
    expect(detail("Planned by")).toHaveTextContent("Bjorn");
    expect(detail("Arrival and departure")).toHaveTextContent(
      "Sat, Jul 10, 2027 to Mon, Jul 12, 2027",
    );
    expect(detail("Number of people")).toHaveTextContent("4 people");
    expect(detail("Status")).toHaveTextContent("Confirmed");
    expect(detail("Sharing the place")).toHaveTextContent("Others can stay on the same nights");
    expect(detail("Note")).toHaveTextContent("Bringing the dog");
    expect(screen.queryByRole("button", { name: /^(Change|Delete)/ })).not.toBeInTheDocument();
    await expectAccessible(document.body);

    await userEvent.click(screen.getByRole("link", { name: "Back to the stays" }));
    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
    expect(window.location.search).toBe("?from=2027-07-10&to=2027-08-21");
  });

  it.each([
    {
      button: "Change arrival and departure",
      edit: () => {
        fireEvent.change(screen.getByLabelText("Arrival"), { target: { value: "2027-07-20" } });
        fireEvent.change(screen.getByLabelText("Departure"), { target: { value: "2027-07-22" } });
        return Promise.resolve();
      },
      request: 'PUT nights {"arrival":"2027-07-20","departure":"2027-07-22"}',
      label: "Arrival and departure",
      shown: "Tue, Jul 20, 2027 to Thu, Jul 22, 2027",
    },
    {
      button: "Change number of people",
      edit: async () => {
        const people = screen.getByLabelText("Number of people");
        await userEvent.clear(people);
        await userEvent.type(people, "6");
      },
      request: 'PUT party-size {"partySize":6}',
      label: "Number of people",
      shown: "6 people",
    },
    {
      button: "Change status",
      edit: () => userEvent.click(screen.getByRole("radio", { name: "Tentative" })),
      request: 'PUT status {"status":"tentative"}',
      label: "Status",
      shown: "Tentative",
    },
    {
      button: "Change sharing the place",
      edit: () => userEvent.click(screen.getByRole("checkbox")),
      request: 'PUT exclusive {"isExclusive":true}',
      label: "Sharing the place",
      shown: "Has the place to itself",
    },
    {
      button: "Change note",
      edit: () => userEvent.clear(screen.getByLabelText("Note (optional)")),
      request: 'PUT note {"note":null}',
      label: "Note",
      shown: "No note",
    },
  ])("lets the owner: $button", async ({ button, edit, request, label, shown }) => {
    const state = serve(ownStay);
    await renderApp({ path });
    expect(await screen.findByRole("heading", { name: "Your stay" })).toBeInTheDocument();
    await click(button);
    await expectAccessible(document.body);
    await edit();
    await save();

    expect(await screen.findByText("Your change is saved.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.requests).toEqual([request]);
    await waitFor(() => {
      expect(detail(label)).toHaveTextContent(shown);
    });
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Your stay" })).toHaveFocus();
    });
  });

  it("saves with the Enter key, and starts from the saved values after a cancel", async () => {
    const state = serve(ownStay);
    await renderApp({ path });
    await click("Change number of people");
    await userEvent.type(screen.getByLabelText("Number of people"), "0");
    await click("Cancel");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Change number of people" })).toHaveFocus();
    });
    await click("Change number of people");
    expect(screen.getByLabelText("Number of people")).toHaveValue(4);
    await userEvent.type(screen.getByLabelText("Number of people"), "1{Enter}");

    expect(await screen.findByText("Your change is saved.")).toBeInTheDocument();
    expect(state.requests).toEqual(['PUT party-size {"partySize":41}']);
  });

  it("starts from the saved dates before the stay is loaded again", async () => {
    const state = serve(ownStay);
    await renderApp({ path });
    await click("Change arrival and departure");
    fireEvent.change(screen.getByLabelText("Arrival"), { target: { value: "2027-07-09" } });
    server.use(http.get(stayUrl, () => delay("infinite")));
    await save();
    await screen.findByText("Your change is saved.");
    expect(detail("Arrival and departure")).toHaveTextContent("Fri, Jul 9, 2027");

    await click("Change arrival and departure");
    fireEvent.change(screen.getByLabelText("Departure"), { target: { value: "2027-07-14" } });
    await save();
    await waitFor(() => {
      expect(state.requests[1]).toBe(
        'PUT nights {"arrival":"2027-07-09","departure":"2027-07-14"}',
      );
    });
  });

  it("shows a warning after a reschedule, until the next change", async () => {
    const state = serve(ownStay);
    state.warnings = [
      { code: "capacity-exceeded", message: "Server", nights: ["2027-07-10"], capacity: 12 },
    ];
    await renderApp({ path });
    await click("Change arrival and departure");
    await save();

    const warning = "1 night has more people than the 12 the place sleeps.";
    expect(await screen.findByText(warning)).toBeInTheDocument();
    expect(screen.getByText("Sat, Jul 10, 2027")).toBeInTheDocument();
    await expectAccessible(document.body);

    state.warnings = [];
    await click("Change status");
    await save();
    await waitFor(() => {
      expect(screen.queryByText(warning)).not.toBeInTheDocument();
    });
  });

  it("has the place for the result ready, also behind a dialog", async () => {
    serve(ownStay);
    await renderApp({ path });
    await click("Change status");
    // The first is the stay's, the second the comments'.
    const [status] = within(screen.getByRole("main", { hidden: true })).getAllByRole("status");
    expect(status).toBeEmptyDOMElement();
    await save();

    await waitFor(() => {
      expect(status).toHaveTextContent("Your change is saved.");
    });
  });

  it("does not show the result on another stay", async () => {
    serve(ownStay);
    server.use(
      http.get(`${apiBaseUrl}/stays/stay-2`, () =>
        HttpResponse.json({ ...ownStay, id: "stay-2", partySize: 7 }),
      ),
    );
    await renderApp({ path });
    await click("Change status");
    await save();
    await screen.findByText("Your change is saved.");

    // As when going back several pages at once.
    act(() => {
      window.history.pushState(null, "", "/stays/stay-2");
    });
    expect(await screen.findByText("7 people")).toBeInTheDocument();
    expect(screen.queryByText("Your change is saved.")).not.toBeInTheDocument();
  });

  it("asks for the facility's stays again after a change", async () => {
    let reads = 0;
    serve(ownStay);
    server.use(
      http.get(`${apiBaseUrl}/facilities/:facilityId/stays`, () => {
        reads++;
        return HttpResponse.json(calendar({ ...summary, ownerDisplayName: "Astrid" }));
      }),
    );
    // The same range as the link back.
    await renderApp({ path: `/facilities/${lakeCabin.id}?from=2027-07-10&to=2027-08-21` });
    await userEvent.click(await screen.findByRole("link", { name: "Astrid" }));
    await click("Change status");
    await save();
    await screen.findByText("Your change is saved.");
    expect(reads).toBe(1);

    await userEvent.click(screen.getByRole("link", { name: "Back to the stays" }));
    await waitFor(() => {
      expect(reads).toBe(2);
    });
  });

  it("shows an exclusive overlap at the dates", async () => {
    const state = serve(ownStay);
    state.refuse = () => problem(409, "exclusive-stay-overlaps", { nights: ["2027-07-10"] });
    await renderApp({ path });
    await click("Change arrival and departure");
    await save();

    await waitFor(() => {
      expect(screen.getByLabelText("Arrival")).toHaveAccessibleDescription(
        /share them: Sat, Jul 10, 2027\.$/,
      );
    });
    expect(screen.getByLabelText("Arrival")).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an exclusive overlap above the buttons when there are no dates", async () => {
    const state = serve(ownStay);
    state.refuse = () => problem(409, "exclusive-stay-overlaps", { nights: ["2027-07-10"] });
    await renderApp({ path });
    await click("Change sharing the place");
    await userEvent.click(screen.getByRole("checkbox"));
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent("share them: Sat, Jul 10, 2027.");
  });

  it("shows a validation error at its field", async () => {
    const state = serve(ownStay);
    const parameters = { minimum: 1, maximum: 1000 };
    state.refuse = () =>
      problem(400, "validation-failed", {
        errors: { partySize: [{ code: "out-of-range", message: "Server", parameters }] },
      });
    await renderApp({ path });
    await click("Change number of people");
    await save();

    await waitFor(() => {
      expect(screen.getByLabelText("Number of people")).toHaveAccessibleDescription(
        "Must be between 1 and 1,000.",
      );
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says so when the API does not allow a change", async () => {
    const state = serve(ownStay);
    state.refuse = () => problem(403, "forbidden");
    await renderApp({ path });
    await click("Change note");
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
  });

  it("shows that the stay is deleted when a change finds out", async () => {
    const state = serve(ownStay, "administrator");
    state.refuse = () => problem(409, "stay-deleted");
    await renderApp({ path });
    await click("Change note");
    state.stay = { ...ownStay, deletedAt: "2027-02-03T10:00:00Z" };
    await save();
    expect(await screen.findByRole("alert")).toHaveTextContent("This stay has been deleted.");
    await click("Cancel");

    expect(await screen.findByText("This stay was deleted on Feb 3, 2027.")).toBeInTheDocument();
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("takes a stay that turns out to be deleted off the list", async () => {
    const state = serve(ownStay, "administrator");
    state.refuse = () => problem(409, "stay-deleted");
    server.use(
      http.get(`${apiBaseUrl}/facilities/:facilityId/stays`, () =>
        HttpResponse.json(
          state.stay?.deletedAt === null
            ? calendar({ ...summary, ownerDisplayName: "Astrid" })
            : calendar(),
        ),
      ),
    );
    // The same range as the link back.
    await renderApp({ path: `/facilities/${lakeCabin.id}?from=2027-07-10&to=2027-08-21` });
    await userEvent.click(await screen.findByRole("link", { name: "Astrid" }));
    await click("Change note");
    state.stay = { ...ownStay, deletedAt: "2027-02-03T10:00:00Z" };
    await save();
    await screen.findByRole("alert");
    await click("Cancel");
    await screen.findByText("This stay was deleted on Feb 3, 2027.");

    await userEvent.click(screen.getByRole("link", { name: "Back to the stays" }));
    expect(
      await screen.findByText("Nobody has planned a stay on these dates yet."),
    ).toBeInTheDocument();
  });

  it("shows a deleted stay to an administrator without controls", async () => {
    serve({ ...bjornsStay, deletedAt: "2027-02-03T10:00:00Z" }, "administrator");
    await renderApp({ path });

    expect(await screen.findByText("This stay was deleted on Feb 3, 2027.")).toBeInTheDocument();
    expect(detail("Planned by")).toHaveTextContent("Bjorn");
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await expectAccessible(document.body);
  });

  it("says that a stay which is gone may have been removed", async () => {
    serve(bjornsStay).stay = null;
    await renderApp({ path });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn’t find this. It may have been removed.",
    );
  });

  it.each([
    ["the owner", ownStay, "member"],
    ["an administrator", bjornsStay, "administrator"],
  ] as const)("lets %s delete the stay after a confirmation", async (_who, stay, role) => {
    const state = serve(stay, role);
    let reads = 0;
    server.events.on("request:start", ({ request }) => {
      if (request.method === "GET" && request.url === stayUrl) reads++;
    });
    await renderApp({ path });
    if (stay === bjornsStay) {
      await screen.findByRole("button", { name: "Delete stay" });
      expect(screen.queryByRole("button", { name: /^Change/ })).not.toBeInTheDocument();
    }
    await click("Delete stay");
    expect(state.requests).toEqual([]);
    await expectAccessible(document.body);
    await userEvent.click(inDialog().getByRole("button", { name: "Delete stay" }));

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
    expect(state.requests).toEqual(["DELETE"]);
    expect(window.location.pathname).toBe(`/facilities/${lakeCabin.id}`);
    // Not again after the delete, which would have shown an error on the way out.
    expect(reads).toBe(1);
    server.events.removeAllListeners();
  });

  it("keeps the dialog open when deleting fails", async () => {
    const state = serve(ownStay);
    state.refuse = () => problem(403, "forbidden");
    await renderApp({ path });
    await click("Delete stay");
    await userEvent.click(inDialog().getByRole("button", { name: "Delete stay" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
    expect(window.location.pathname).toBe(path);
  });
});
