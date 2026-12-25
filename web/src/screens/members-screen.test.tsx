import type { components } from "@/api/client";
import { expectAccessible, renderApp } from "@/test/render-app";
import {
  apiBaseUrl,
  astrid,
  bjorn,
  facility,
  lakeCabin,
  problem,
  registeredUser,
  server,
} from "@/test/server";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

type Schemas = components["schemas"];

const path = `/facilities/${lakeCabin.id}/members`;
const facilityUrl = `${apiBaseUrl}/facilities/${lakeCabin.id}`;
const link = "http://localhost:5173/invitations/accept#token=secret-1";

const pending: Schemas["FacilityInvitationResponse"] = {
  id: "0198c0de-0000-7000-8000-000000000005",
  role: "owner",
  createdAt: "2027-07-01T10:00:00Z",
  expiresAt: "2027-07-15T10:00:00Z",
};

/** A small API for a facility that Astrid, the user, administers. */
function administer({ bjornsRole = "member" } = {}) {
  const state = {
    members: [
      { ...astrid, role: "administrator" },
      { ...bjorn, role: bjornsRole },
    ] as Schemas["FacilityMemberResponse"][],
    invitations: [pending],
    requests: [] as string[],
  };
  const me = () => state.members.find(({ userId }) => userId === registeredUser.userId);
  server.use(
    http.get(`${apiBaseUrl}/facilities`, () => {
      const role = me()?.role;
      return HttpResponse.json(role ? [{ ...lakeCabin, role }] : []);
    }),
    http.get(facilityUrl, () =>
      me() ? HttpResponse.json(facility(...state.members)) : problem(404, "not-found"),
    ),
    http.get(`${facilityUrl}/invitations`, () => HttpResponse.json(state.invitations)),
    http.post(`${facilityUrl}/invitations`, async ({ request }) => {
      state.requests.push(`POST ${JSON.stringify(await request.json())}`);
      const created = { ...pending, id: "new", role: "member" as const };
      state.invitations = [...state.invitations, created];
      return HttpResponse.json(
        { id: created.id, token: "secret-1", link, expiresAt: created.expiresAt, warnings: [] },
        { status: 201 },
      );
    }),
    http.delete(`${facilityUrl}/invitations/:id`, ({ params: { id } }) => {
      state.requests.push(`DELETE ${String(id)}`);
      state.invitations = state.invitations.filter((invitation) => invitation.id !== id);
      return HttpResponse.json({ warnings: [] });
    }),
    http.put(`${facilityUrl}/members/:userId`, async ({ request, params: { userId } }) => {
      const { role } = (await request.json()) as Schemas["SetFacilityMemberRoleRequest"];
      state.requests.push(`PUT ${role}`);
      state.members = state.members.map((m) => (m.userId === userId ? { ...m, role } : m));
      return HttpResponse.json({ warnings: [] });
    }),
    http.delete(`${facilityUrl}/members/:userId`, ({ params: { userId } }) => {
      state.requests.push("DELETE member");
      state.members = state.members.filter((m) => m.userId !== userId);
      return HttpResponse.json({ warnings: [] });
    }),
  );
  return state;
}

const click = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
const inDialog = () => within(screen.getByRole("dialog"));

describe("MembersScreen", () => {
  it("lists the members, without controls for someone who is not an administrator", async () => {
    let invitationReads = 0;
    server.use(
      http.get(`${facilityUrl}/invitations`, () => {
        invitationReads++;
        return problem(403, "forbidden");
      }),
    );
    const { container } = await renderApp();
    await userEvent.click(await screen.findByRole("link", { name: "Members" }));

    expect(
      await screen.findByRole("heading", { name: "Members of Lake Cabin" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    const main = within(screen.getByRole("main"));
    expect(main.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Astrid (you)Member",
      "BjornAdministrator",
    ]);
    expect(main.queryByRole("button")).not.toBeInTheDocument();
    expect(main.queryByRole("heading", { name: "Invite someone" })).not.toBeInTheDocument();
    expect(invitationReads).toBe(0);
    await expectAccessible(container);
  });

  it("changes a member's role", async () => {
    const state = administer();
    const { container } = await renderApp({ path });
    await screen.findByText(/^Created/);
    await expectAccessible(container);

    await click("Change role of Bjorn");
    expect(inDialog().getByRole("radio", { name: "Member" })).toBeChecked();
    expect(inDialog().queryByRole("checkbox")).not.toBeInTheDocument();
    await expectAccessible(document.body);
    await userEvent.click(inDialog().getByRole("radio", { name: "Owner" }));
    await userEvent.click(inDialog().getByRole("button", { name: "Save role" }));

    expect(await screen.findByText("Bjorn now has this role: Owner.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.requests).toEqual(["PUT owner"]);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Members of Lake Cabin" })).toHaveFocus();
    });
    await waitFor(() => {
      expect(screen.getByText("Bjorn").closest("li")).toHaveTextContent("BjornOwner");
    });
  });

  it("asks again before giving up the user's own administrator role, and hides the controls", async () => {
    const state = administer({ bjornsRole: "administrator" });
    await renderApp({ path });
    await click("Change role of Astrid");
    await userEvent.click(inDialog().getByRole("radio", { name: "Member" }));
    const save = inDialog().getByRole("button", { name: "Save role" });
    expect(save).toBeDisabled();
    await userEvent.click(inDialog().getByRole("checkbox"));
    await userEvent.click(save);

    // By text, because everything behind an open dialog is hidden from roles.
    await waitFor(() => {
      expect(screen.queryByText("Invite someone")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Change role/ })).not.toBeInTheDocument();
    expect(state.requests).toEqual(["PUT member"]);
  });

  it("explains that the last administrator has to stay", async () => {
    administer();
    server.use(
      http.put(`${facilityUrl}/members/:userId`, () => problem(409, "last-facility-administrator")),
      http.delete(`${facilityUrl}/members/:userId`, () =>
        problem(409, "last-facility-administrator"),
      ),
    );
    const text = "Make someone else an administrator first.";
    await renderApp({ path });

    await click("Change role of Astrid");
    await userEvent.click(inDialog().getByRole("radio", { name: "Owner" }));
    await userEvent.click(inDialog().getByRole("checkbox"));
    await userEvent.click(inDialog().getByRole("button", { name: "Save role" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    await userEvent.click(inDialog().getByRole("button", { name: "Cancel" }));

    await click("Remove Astrid");
    expect(inDialog().queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(inDialog().getByRole("checkbox"));
    await userEvent.click(inDialog().getByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("removes a member after asking", async () => {
    const state = administer();
    await renderApp({ path });

    await click("Remove Bjorn");
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      /no longer see or use the place/,
    );
    await userEvent.click(inDialog().getByRole("button", { name: "Cancel" }));
    expect(state.requests).toEqual([]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Remove Bjorn" })).toHaveFocus();
    });

    await click("Remove Bjorn");
    await userEvent.click(inDialog().getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Bjorn has been removed.")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("Bjorn")).not.toBeInTheDocument();
    });
  });

  it("leaves the facility when the user removes themselves", async () => {
    administer({ bjornsRole: "administrator" });
    await renderApp({ path });
    await click("Remove Astrid");
    const remove = inDialog().getByRole("button", { name: "Remove" });
    expect(remove).toBeDisabled();
    await userEvent.click(inDialog().getByRole("checkbox"));
    await userEvent.click(remove);

    expect(await screen.findByText("You don’t have access to any places yet.")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/facilities");
  });

  it("follows the API when someone else has taken the role away", async () => {
    const state = administer();
    server.use(http.delete(`${facilityUrl}/members/:userId`, () => problem(403, "forbidden")));
    await renderApp({ path });
    await click("Remove Bjorn");
    state.members = [astrid, bjorn];
    await userEvent.click(inDialog().getByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
    await userEvent.click(inDialog().getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Remove Bjorn" })).not.toBeInTheDocument();
    });
  });

  it("follows the API when the role is put back after a refusal", async () => {
    const state = administer();
    server.use(http.put(`${facilityUrl}/members/:userId`, () => problem(403, "forbidden")));
    await renderApp({ path });
    await click("Change role of Bjorn");
    state.members = [astrid, bjorn];
    await userEvent.click(inDialog().getByRole("radio", { name: "Owner" }));
    await userEvent.click(inDialog().getByRole("button", { name: "Save role" }));
    await screen.findByRole("alert");
    await userEvent.click(inDialog().getByRole("radio", { name: "Member" }));
    await userEvent.click(inDialog().getByRole("button", { name: "Save role" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^Change role/ })).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Members of Lake Cabin" })).toBeInTheDocument();
    });
  });

  it("shows a problem in place of the members", async () => {
    server.use(http.get(facilityUrl, () => problem(404, "not-found")));
    await renderApp({ path });

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t find this.");
  });
});

describe("invitations", () => {
  it("shows a new link once, and copies it", async () => {
    const log = (["log", "info", "warn", "error"] as const).map((m) => vi.spyOn(console, m));
    const state = administer();
    const { container } = await renderApp({ path });
    await click("Create invitation link");

    expect(await screen.findByRole("heading", { name: "The invitation is ready" })).toHaveFocus();
    expect(state.requests).toEqual(['POST {"role":"member"}']);
    expect(screen.getByLabelText("Invitation link")).toHaveValue(link);
    expect(screen.getByText(/We can’t show it again\./)).toBeInTheDocument();
    expect(screen.getAllByText(/^Works until Jul 15, 2027/)).not.toHaveLength(0);
    await expectAccessible(container);

    // This gives jsdom a clipboard.
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const copy = screen.getByRole("button", { name: "Copy link" });
    await user.click(copy);
    expect(await screen.findByText("The link is copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(link);

    writeText.mockRejectedValue(new Error("Denied"));
    await user.click(copy);
    expect(await screen.findByText(/^We couldn’t copy the link\./)).toBeInTheDocument();

    await click("Done");
    expect(screen.queryByDisplayValue(link)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Invite someone" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Create invitation link" })).toBeInTheDocument();
    expect(JSON.stringify(log.map(({ mock }) => mock.calls.map(String)))).not.toContain("secret-1");
  });

  it("invites with the chosen role, and shows a refusal", async () => {
    administer();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${facilityUrl}/invitations`, async ({ request }) => {
        bodies.push(await request.json());
        return problem(403, "forbidden");
      }),
    );
    await renderApp({ path });
    const owner = await screen.findByRole("radio", { name: "Owner" });
    expect(owner).toHaveAccessibleDescription(/listed as an owner/);
    await userEvent.click(owner);
    await click("Create invitation link");

    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
    expect(bodies).toEqual([{ role: "owner" }]);
  });

  it("revokes an invitation after asking", async () => {
    const state = administer();
    await renderApp({ path });
    await userEvent.click(await screen.findByRole("button", { name: /^Revoke .*: Owner$/ }));
    expect(state.requests).toEqual([]);
    await userEvent.click(inDialog().getByRole("button", { name: "Revoke" }));

    expect(await screen.findByText("The invitation has been revoked.")).toBeInTheDocument();
    expect(state.requests).toEqual([`DELETE ${pending.id}`]);
    expect(
      await screen.findByText("There are no invitations waiting to be accepted."),
    ).toBeInTheDocument();
  });

  it("announces every revoked invitation, also when the text is the same", async () => {
    const state = administer();
    state.invitations = [pending, { ...pending, id: "second", role: "member" }];
    await renderApp({ path });
    const text = "The invitation has been revoked.";
    await userEvent.click(await screen.findByRole("button", { name: /^Revoke .*: Owner$/ }));
    await userEvent.click(inDialog().getByRole("button", { name: "Revoke" }));
    const first = await screen.findByText(text);
    await userEvent.click(await screen.findByRole("button", { name: /^Revoke .*: Member$/ }));
    await userEvent.click(inDialog().getByRole("button", { name: "Revoke" }));

    await waitFor(() => {
      expect(first).not.toBeInTheDocument();
    });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("takes the link away when its invitation is revoked", async () => {
    administer();
    await renderApp({ path });
    await click("Create invitation link");
    await userEvent.click(await screen.findByRole("button", { name: /^Revoke .*: Member$/ }));
    await userEvent.click(inDialog().getByRole("button", { name: "Revoke" }));

    await waitFor(() => {
      expect(screen.queryByDisplayValue(link)).not.toBeInTheDocument();
    });
  });
});
