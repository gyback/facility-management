import type { components } from "@/api/client";
import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, lakeCabin, problem, registeredUser, server, stay } from "@/test/server";
import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

type Schemas = components["schemas"];
type Comment = Schemas["CommentResponse"];

const path = `/stays/${stay.id}`;
const stayUrl = `${apiBaseUrl}/stays/${stay.id}`;
const commentsUrl = `${stayUrl}/comments`;

const bjornsComment: Comment = {
  id: "comment-1",
  authorId: stay.ownerId,
  authorDisplayName: "Bjorn",
  body: "First line\n<b>second</b> line",
  postedAt: "2027-02-01T10:00:00Z",
  editedAt: null,
  isDeleted: false,
  removedByModerator: false,
};
const ownComment: Comment = {
  ...bjornsComment,
  id: "comment-2",
  authorId: registeredUser.userId ?? "",
  authorDisplayName: "Astrid",
  body: "We bring the boat",
  postedAt: "2027-02-02T10:00:00Z",
};
const deleted = { body: null, editedAt: null, isDeleted: true };

interface ServeOptions {
  role?: Schemas["FacilityRole"];
  deletedAt?: string;
}

/** A small API for one thread. `refuse` answers the next command instead of running it. */
function serve(comments: Comment[], { role = "member", deletedAt }: ServeOptions = {}) {
  const state = {
    comments,
    versions: [] as Schemas["CommentVersionResponse"][],
    requests: [] as string[],
    keys: [] as (string | null)[],
    refuse: null as (() => Response) | null,
  };
  const run = (request: string, change: () => void) => {
    state.requests.push(request);
    const { refuse } = state;
    state.refuse = null;
    if (refuse) return refuse();
    change();
    return HttpResponse.json({ id: "comment-new", warnings: [] });
  };
  const update = (id: unknown, change: Partial<Comment>) => {
    state.comments = state.comments.map((comment) =>
      comment.id === id ? { ...comment, ...change } : comment,
    );
  };
  server.use(
    http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([{ ...lakeCabin, role }])),
    http.get(stayUrl, () =>
      HttpResponse.json({
        ...stay,
        facilityId: lakeCabin.id,
        createdAt: "2027-01-01T10:00:00Z",
        deletedAt: deletedAt ?? null,
        deletedByUserId: null,
      }),
    ),
    http.get(commentsUrl, () => HttpResponse.json(state.comments)),
    http.get(`${commentsUrl}/:id/versions`, () => HttpResponse.json(state.versions)),
    http.post(commentsUrl, async ({ request }) => {
      const { body } = (await request.json()) as { body: string };
      state.keys.push(request.headers.get("Idempotency-Key"));
      return run(`POST ${JSON.stringify(body)}`, () => {
        state.comments = [...state.comments, { ...ownComment, id: "comment-new", body }];
      });
    }),
    http.put(`${commentsUrl}/:id`, async ({ request, params: { id } }) => {
      const { body } = (await request.json()) as { body: string };
      return run(`PUT ${String(id)} ${JSON.stringify(body)}`, () => {
        update(id, { body, editedAt: "2027-02-03T10:00:00Z" });
      });
    }),
    http.delete(`${commentsUrl}/:id`, ({ params: { id } }) =>
      run(`DELETE ${String(id)}`, () => {
        update(id, deleted);
      }),
    ),
  );
  return state;
}

const thread = () => screen.findByRole("region", { name: "Comments" });
const items = async () => within(await thread()).findAllByRole("listitem");
const itemOf = async (name: string) => {
  const item = (await items()).find((candidate) => within(candidate).queryByText(name));
  if (!item) throw new Error(`No comment by ${name}`);
  return item;
};
const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const inDialog = () => within(screen.getByRole("dialog"));
const field = () => screen.findByLabelText("Write a comment");
const reloadError = "We couldn’t load the latest. What you see may be out of date.";
const editButton = /^Edit your comment from Feb 2, 2027/;
const deleteButton = (name: string) => new RegExp(`^Delete ${name}’s comment from`);

/** As when the user comes back to the tab. */
const comeBack = () => {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
};

afterEach(() => {
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
});

describe("CommentThread", () => {
  it("shows the comments in order, as plain text", async () => {
    serve([bjornsComment, ownComment]);
    await renderApp({ path });

    const [first, second] = await items();
    expect(first).toHaveTextContent("Bjorn");
    expect(first).toHaveTextContent("Feb 1, 2027");
    const body = screen.getByText(/First line/);
    expect(body.textContent).toBe("First line\n<b>second</b> line");
    expect(body).toHaveClass("whitespace-pre-line");
    expect(second).toHaveTextContent("We bring the boat");
    expect(screen.queryByText(/^Edited/)).not.toBeInTheDocument();
    await expectAccessible(document.body);
  });

  it("posts a comment", async () => {
    const state = serve([]);
    await renderApp({ path });
    expect(await screen.findByText("Nobody has written a comment yet.")).toBeInTheDocument();
    await userEvent.type(await field(), "Hello{Enter}there");
    await click("Post comment");

    const notice = await screen.findByText("Your comment is posted.");
    expect(notice.parentElement).toHaveFocus();
    expect(state.requests).toEqual(['POST "Hello\\nthere"']);
    expect(state.keys[0]).toBeTruthy();
    expect(await itemOf("Astrid")).toHaveTextContent("Hello there");
    expect(await field()).toHaveValue("");
  });

  it("does not post an empty comment", async () => {
    const state = serve([]);
    await renderApp({ path });
    await userEvent.type(await field(), "  ");
    await click("Post comment");

    await waitFor(async () => {
      expect(await field()).toHaveAccessibleDescription("This is required.");
    });
    expect(state.requests).toEqual([]);
  });

  it("keeps the text when the API refuses it, and shows why at the field", async () => {
    const state = serve([]);
    state.refuse = () =>
      problem(400, "validation-failed", {
        errors: {
          body: [{ code: "too-long", message: "Server", parameters: { maxLength: 4000 } }],
        },
      });
    await renderApp({ path });
    await userEvent.type(await field(), "Long");
    await click("Post comment");

    await waitFor(async () => {
      expect(await field()).toHaveAccessibleDescription("Use at most 4,000 characters.");
    });
    expect(await field()).toHaveValue("Long");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the text when posting fails, and tries again with the same key", async () => {
    const state = serve([]);
    state.refuse = () => problem(500, "internal-error");
    await renderApp({ path });
    await userEvent.type(await field(), "Hello");
    await click("Post comment");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side.");
    expect(await field()).toHaveValue("Hello");
    await click("Post comment");
    await screen.findByText("Your comment is posted.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(state.keys).toHaveLength(2);
    expect(state.keys[1]).toBe(state.keys[0]);
  });

  it("lets the author edit a comment", async () => {
    const state = serve([bjornsComment, ownComment]);
    await renderApp({ path });
    await click(editButton);
    expect(inDialog().getByText(/can still read its earlier versions/)).toBeInTheDocument();
    await expectAccessible(document.body);
    const text = inDialog().getByLabelText("Comment");
    expect(text).toHaveValue("We bring the boat");
    await userEvent.clear(text);
    await userEvent.type(text, "No boat");
    await userEvent.click(inDialog().getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Your comment is changed.")).toBeInTheDocument();
    expect(state.requests).toEqual(['PUT comment-2 "No boat"']);
    expect(await screen.findByText(/^Edited Feb 3, 2027/)).toBeInTheDocument();
    const item = await itemOf("Astrid");
    expect(item).toHaveTextContent("No boat");
    await waitFor(() => {
      expect(item).toHaveFocus();
    });
  });

  it("starts from the saved text before the thread is loaded again", async () => {
    serve([ownComment]);
    await renderApp({ path });
    await click(editButton);
    await userEvent.type(inDialog().getByLabelText("Comment"), " too");
    server.use(http.get(commentsUrl, () => delay("infinite")));
    await userEvent.click(inDialog().getByRole("button", { name: "Save" }));
    await screen.findByText("Your comment is changed.");

    await click(editButton);
    expect(inDialog().getByLabelText("Comment")).toHaveValue("We bring the boat too");
  });

  it("keeps what the author is writing when the comment turns out to be deleted", async () => {
    const state = serve([ownComment]);
    await renderApp({ path });
    await click(editButton);
    await userEvent.type(inDialog().getByLabelText("Comment"), " too");
    state.comments = [{ ...ownComment, ...deleted, removedByModerator: true }];
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    comeBack();
    await screen.findByText("Comment removed by an administrator");
    expect(inDialog().getByLabelText("Comment")).toHaveValue("We bring the boat too");

    state.refuse = () => problem(409, "comment-deleted");
    await userEvent.click(inDialog().getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This comment has been deleted.");
    await click("Cancel");
    expect(screen.queryByRole("button", { name: editButton })).not.toBeInTheDocument();
    await waitFor(async () => {
      expect(await itemOf("Astrid")).toHaveFocus();
    });
  });

  it("shows the versions of an edited comment", async () => {
    const state = serve([{ ...bjornsComment, editedAt: "2027-02-03T10:00:00Z", body: "New" }]);
    state.versions = [
      { body: "New", writtenAt: "2027-02-03T10:00:00Z" },
      { body: "Old", writtenAt: "2027-02-01T10:00:00Z" },
    ];
    await renderApp({ path });
    const button = await screen.findByRole("button", { name: /^Versions of Bjorn’s comment/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);

    expect(await screen.findByText("Old")).toBeInTheDocument();
    expect(screen.getByText(/^Current version, written Feb 3, 2027/)).toBeInTheDocument();
    expect(screen.getByText(/^Earlier version, written Feb 1, 2027/)).toBeInTheDocument();
    expect(button).toHaveAttribute("aria-expanded", "true");
    await expectAccessible(document.body);
    await userEvent.click(button);
    expect(screen.queryByText("Old")).not.toBeInTheDocument();
  });

  it("finds out from the versions that a comment is deleted", async () => {
    const state = serve([{ ...bjornsComment, editedAt: "2027-02-03T10:00:00Z" }]);
    server.use(http.get(`${commentsUrl}/:id/versions`, () => problem(409, "comment-deleted")));
    await renderApp({ path });
    await click(/^Versions of/);
    expect(await screen.findByRole("alert")).toHaveTextContent("This comment has been deleted.");
    state.comments = [{ ...bjornsComment, ...deleted }];
    await click("Try again");

    expect(await screen.findByText("Comment deleted")).toBeInTheDocument();
    expect(screen.queryByText(/First line/)).not.toBeInTheDocument();
  });

  it("lets the author delete a comment after a confirmation", async () => {
    const state = serve([ownComment]);
    await renderApp({ path });
    await click(deleteButton("Astrid"));
    expect(inDialog().getByText(/Administrators can still read it/)).toBeInTheDocument();
    expect(state.requests).toEqual([]);
    await expectAccessible(document.body);
    await userEvent.click(inDialog().getByRole("button", { name: "Delete comment" }));

    expect(await screen.findByText("Comment deleted")).toBeInTheDocument();
    expect(screen.getByText("The comment is deleted.")).toBeInTheDocument();
    expect(state.requests).toEqual(["DELETE comment-2"]);
    const item = await itemOf("Astrid");
    expect(within(item).queryByRole("button")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(item).toHaveFocus();
    });
  });

  it("tells a comment that an administrator removed apart", async () => {
    serve([
      { ...bjornsComment, ...deleted },
      { ...ownComment, ...deleted, removedByModerator: true },
    ]);
    await renderApp({ path });

    expect(await itemOf("Bjorn")).toHaveTextContent("Comment deleted");
    expect(await itemOf("Astrid")).toHaveTextContent("Comment removed by an administrator");
    await expectAccessible(document.body);
  });

  it.each([
    ["a member", "member", []],
    ["an administrator", "administrator", [deleteButton("Bjorn")]],
  ] as const)("lets %s do only what they may with others' comments", async (_who, role, names) => {
    serve([bjornsComment, ownComment], { role });
    await renderApp({ path });
    if (role === "administrator") await screen.findByRole("button", { name: "Delete stay" });

    const others = within(await itemOf("Bjorn")).queryAllByRole("button");
    expect(others).toHaveLength(names.length);
    names.forEach((name, index) => {
      expect(others[index]).toHaveAccessibleName(name);
    });
    const own = within(await itemOf("Astrid"));
    expect(await own.findAllByRole("button")).toHaveLength(2);
  });

  it("says so when the API does not allow it", async () => {
    const state = serve([ownComment]);
    state.refuse = () => problem(403, "forbidden");
    await renderApp({ path });
    await click(deleteButton("Astrid"));
    await userEvent.click(inDialog().getByRole("button", { name: "Delete comment" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
  });

  it("is read-only on a deleted stay", async () => {
    serve([bjornsComment, ownComment], {
      role: "administrator",
      deletedAt: "2027-02-04T10:00:00Z",
    });
    await renderApp({ path });

    expect(await items()).toHaveLength(2);
    expect(within(await thread()).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Write a comment")).not.toBeInTheDocument();
  });

  it("fails apart from the stay, and can be tried again", async () => {
    serve([bjornsComment]);
    server.use(http.get(commentsUrl, () => problem(500, "internal-error")));
    await renderApp({ path });

    expect(await within(await thread()).findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bjorn’s stay" })).toBeInTheDocument();
    server.use(http.get(commentsUrl, () => HttpResponse.json([bjornsComment])));
    await click("Try again");
    expect(await itemOf("Bjorn")).toBeInTheDocument();
  });

  it("picks up what others wrote when the user comes back, and keeps the draft", async () => {
    const state = serve([]);
    await renderApp({ path });
    await userEvent.type(await field(), "Draft");
    state.comments = [bjornsComment];
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    comeBack();

    expect(await itemOf("Bjorn")).toBeInTheDocument();
    expect(await field()).toHaveValue("Draft");
  });

  it("no longer shows the thread to someone who may not read it", async () => {
    serve([bjornsComment]);
    await renderApp({ path });
    await itemOf("Bjorn");
    server.use(http.get(commentsUrl, () => problem(404, "not-found")));
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    comeBack();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/First line/)).not.toBeInTheDocument();
  });

  it("says so when the thread could not be loaded again after a comment", async () => {
    const state = serve([]);
    await renderApp({ path });
    await userEvent.type(await field(), "Hello");
    server.use(http.get(commentsUrl, () => problem(500, "internal-error")));
    await click("Post comment");

    const message = await screen.findByText(reloadError);
    expect(message.closest("[role=status]")).toHaveAttribute("aria-live", "polite");
    const notice = screen.getByText("Your comment is posted.");
    expect(notice.parentElement).toHaveFocus();
    expect(screen.queryByText("Nobody has written a comment yet.")).not.toBeInTheDocument();
    await expectAccessible(document.body);

    server.use(http.get(commentsUrl, () => HttpResponse.json(state.comments)));
    await click("Try again");
    expect(await itemOf("Astrid")).toHaveTextContent("Hello");
    expect(screen.queryByText(reloadError)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Comments" })).toHaveFocus();
  });

  it("keeps the comments, the draft and the focus when loading them again fails", async () => {
    serve([bjornsComment]);
    await renderApp({ path });
    await userEvent.type(await field(), "Draft");
    server.use(http.get(commentsUrl, () => problem(500, "internal-error")));
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    comeBack();

    expect(await screen.findByText(reloadError)).toBeInTheDocument();
    expect(await itemOf("Bjorn")).toBeInTheDocument();
    expect(await field()).toHaveValue("Draft");
    expect(await field()).toHaveFocus();
  });

  it("shows the placeholder before the thread is loaded again", async () => {
    const state = serve([{ ...ownComment, editedAt: "2027-02-03T10:00:00Z" }]);
    state.versions = [{ body: "Old", writtenAt: "2027-02-01T10:00:00Z" }];
    await renderApp({ path });
    await click(/^Versions of/);
    await screen.findByText("Old");
    await click(deleteButton("Astrid"));
    server.use(
      http.get(commentsUrl, () => delay("infinite")),
      http.get(`${commentsUrl}/:id/versions`, () => problem(409, "comment-deleted")),
    );
    await userEvent.click(inDialog().getByRole("button", { name: "Delete comment" }));

    await screen.findByText("The comment is deleted.");
    expect(await screen.findByText("Comment deleted")).toBeInTheDocument();
    expect(screen.queryByText("We bring the boat")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not say that a comment is posted while the next one fails", async () => {
    const state = serve([]);
    await renderApp({ path });
    await userEvent.type(await field(), "Hello");
    await click("Post comment");
    await screen.findByText("Your comment is posted.");
    state.refuse = () => problem(500, "internal-error");
    await userEvent.type(await field(), "Again");
    await click("Post comment");

    await screen.findByRole("alert");
    expect(screen.queryByText("Your comment is posted.")).not.toBeInTheDocument();
  });

  it("moves the focus to the comment when it was deleted while its dialog was open", async () => {
    const state = serve([ownComment]);
    await renderApp({ path });
    await click(editButton);
    state.comments = [{ ...ownComment, ...deleted, removedByModerator: true }];
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    comeBack();
    await screen.findByText("Comment removed by an administrator");
    await click("Cancel");

    await waitFor(async () => {
      expect(await itemOf("Astrid")).toHaveFocus();
    });
  });
});
