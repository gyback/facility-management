# ADR-0022: Write instructions as limited Markdown edited by administrators

- **Status:** Proposed
- **Date:** 2026-12-29
- **Deciders:** Gustav Gybäck (sole developer)

## Context

Instructions are the second feature area (ADR-0003): how-to content attached
to a facility (ADR-0004), such as how to turn on the water, what to do before
leaving, and where the rubbish goes. No ADR says what an instruction page
contains, who may change it, or what happens when two people change it at
once.

Forces:

- **Structure matters.** A closing-up checklist or a step-by-step guide needs
  headings and lists. Comments are plain text (ADR-0016), which is enough for
  a conversation but not for a page that people follow while standing in the
  pump house.
- **XSS matters.** Access tokens are held in the browser (ADR-0015), and the
  frontend has a strict Content Security Policy (ADR-0021). Content one user
  writes and others read must not be able to run script.
- **Read by many, changed by few.** Every member needs the instructions. A
  wrong one can cause real damage, such as frozen pipes.
- **Edits take minutes.** Someone can have a page open for a long time before
  saving. A database row version compared only within the saving request does
  not notice that the page changed after the editor opened it.
- **Roles exist.** A facility has members, owners and administrators.
  Anything outside the caller's facilities is `404`, and a change the caller's
  role does not allow is `403` (ADR-0015).
- **Solo developer.** The feature is almost pure CRUD (ADR-0003), and every
  mechanism must pay for itself.

## Decision

We will store each instruction as a page of limited Markdown that every member
of the facility can read and only its administrators can change. A save based
on an outdated version is refused. Deleting is a soft delete, and there is no
version history. Passwords and access codes do not belong in instructions.

### Content and format

- An instruction has a **title** and a **body**, and belongs to one facility.
- The title is plain text, required, and at most 200 characters after
  trimming.
- The body is **Markdown source**, stored and returned exactly as written, and
  at most 20,000 characters, counted as in ADR-0016. That exceeds
  `nvarchar(4000)`, so the column is `nvarchar(max)`, with the limit enforced
  in Domain. The body may be empty.
- The supported Markdown is headings, paragraphs, line breaks, bold, italic,
  ordered and unordered lists, task lists, links, block quotes, code and
  horizontal rules. Task list boxes are shown but cannot be ticked.
- **Raw HTML is never rendered as HTML.** It is shown as the text that was
  written. Links are limited to `http`, `https`, `mailto` and `tel`. Images are
  not rendered.
- **The frontend enforces this when it renders.** The API treats the body as
  text: it neither parses Markdown, sanitises it nor returns HTML. Every
  future client must apply the same rules.

### Who may read and change instructions

- Every member of the facility may **read** its instructions, whatever their
  role.
- Only the facility's **administrators** may create, change, reorder or delete
  them. Members and owners get `403`. Someone who is not a member gets `404`,
  for reads and changes alike.

### Simultaneous edits

- An instruction has a **version number**, which starts at 1 and increases
  each time its title or body changes. Reading an instruction returns it.
- A change **must send the version it was based on**, as a required field in
  the request body. If that is not the current version, the change is refused
  with `409` and the domain rule code `instruction-changed` (ADR-0017), and
  nothing is saved.
- The version is also the EF Core concurrency token, so two saves that pass
  the check at the same moment cannot both succeed. The loser gets
  `409 conflict` from `UnitOfWork`.
- The frontend keeps the refused text on screen, so the administrator can
  copy it into the newer version. Nothing is merged automatically.
- A save whose title and body **already match the stored ones succeeds**,
  whatever version it sends, and leaves the version and the last-changed
  details alone. A change is a `PUT`, which ignores idempotency keys
  (ADR-0017), so without this rule a retry after a lost response would be
  refused because of its own first attempt.

### History and deletion

- An instruction records who created it and when, and **who last changed the
  title or body and when**. Members see the last change.
- There is **no version history**. A change overwrites the earlier text.
- Deleting is a **soft delete** that records who deleted it and when. The
  instruction disappears from every list, and reading it gives `404`.
- Changing a deleted instruction is refused with `409 instruction-deleted`, so
  an administrator with the page open learns what happened. Deleting it again
  succeeds and changes nothing.
- A delete does not send a version. There is no restore in the API. An
  operator can recover a page from the database.

### Order

- Administrators set one order per facility. A new instruction goes last.
- Reordering sends the ids of **all** the facility's instructions in the
  wanted order. If they are not exactly the ones that exist, because one was
  added or deleted meanwhile, the request is refused with
  `409 instruction-list-changed`.
- Two reorderings of the same set do not conflict: the later one wins. An
  order is quick to set again, unlike lost text.
- Reordering does not change an instruction's version or its last-changed
  details, so it does not cause someone's open edit to be refused.
- Two instructions created at the same moment can get the same position. The
  id breaks the tie, and it follows creation time (ADR-0018).

### Passwords and codes

- **Wi-Fi passwords, door codes, alarm codes and other secrets do not belong in
  instructions.** Every member can read a page, it is stored as ordinary text,
  and a deleted page stays in the database.
- This is a rule for people, not a check. The API cannot recognise a secret in
  free text. The editor says so next to the body field.
- Pages may say whom to ask for a code. Members share secrets outside this
  service.

## Options considered

### Format

#### Option 1: Limited Markdown without raw HTML (chosen)

- Pros: Headings and lists; stays readable as source; stored as plain text;
  no HTML to sanitise on the server.
- Cons: Administrators must learn a little syntax or be helped by the editor;
  each client must render the same subset safely.

#### Option 2: Plain text

- Pros: Nothing to learn or render; no XSS surface beyond escaping; the same
  as comments.
- Cons: Long guides become walls of text, and checklists are only dashes.

#### Option 3: HTML from a rich text editor

- Pros: Familiar editing with nothing to learn.
- Cons: The server must sanitise HTML and keep the sanitiser up to date; one
  gap exposes tokens; ties stored content to an editor's output.

### Who may edit

#### Option 1: Administrators only (chosen)

- Pros: Someone is responsible for what the page says; uses an existing role.
- Cons: A member who spots a mistake must ask an administrator to fix it.

#### Option 2: Administrators and owners

- Pros: Those who own the cabin usually know it best.
- Cons: Gives the owner role a right to manage content; an owner who needs it
  can be made an administrator.

#### Option 3: Every member

- Pros: Mistakes are fixed by whoever finds them.
- Cons: Anyone can change or remove instructions others rely on, with no
  history to restore from.

### Simultaneous edits

#### Option 1: A version in the request body, refused with 409 (chosen)

- Pros: Catches edits minutes apart, not only overlapping requests; appears in
  the generated client as a required field; uses the existing `409` handling.
- Cons: The administrator must combine the two texts by hand.

#### Option 2: `ETag` and `If-Match`, refused with 412

- Pros: The standard HTTP mechanism.
- Cons: A second way to say "changed meanwhile" next to `409` (ADR-0017);
  headers are easier for a client to forget than a required field.

#### Option 3: The last save wins

- Pros: Simplest.
- Cons: Silently loses someone's work, and with no history it cannot be
  recovered.

### History

#### Option 1: Soft delete and last change only (chosen)

- Pros: Small; answers "who changed this?"; an accidental delete can be
  recovered.
- Cons: A bad edit cannot be undone, and earlier wording is gone.

#### Option 2: Every version kept, as for comments

- Pros: Any edit can be inspected and undone.
- Cons: More storage, queries and screens. Comments keep history because they
  can be evidence in a dispute (ADR-0016); instructions are not.

### Passwords and codes

#### Option 1: Keep all of them out (chosen)

- Pros: A leaked account or database does not open the cabin; no secret
  outlives its page in a soft-deleted row.
- Cons: Guests must get the Wi-Fi password some other way; nothing stops an
  administrator from writing one anyway.

#### Option 2: Allow Wi-Fi passwords but not door codes

- Pros: Covers the most common question at low risk.
- Cons: A line that people must remember, and Wi-Fi passwords are often
  reused.

#### Option 3: Allow both

- Pros: Everything a visitor needs in one place.
- Cons: Every member's account becomes a key to the house.

## Consequences

### Positive

- Instructions can be structured without the server handling HTML.
- Nobody's edit is overwritten without them knowing.
- The feature reuses the existing roles and error contract. Creating an
  instruction is a `POST` with an idempotency key like any other (ADR-0019).

### Negative

- Rendering safely is the frontend's job. Its tests must cover raw HTML,
  `javascript:` links and images.
- A bad edit cannot be undone in the service.
- The rule about secrets relies on people following it. A secret saved by
  mistake must be edited out before the page is deleted, and changed if it
  matters, since database backups may still hold it.
- Reordering touches several aggregates in one command.

### Follow-up

- Build the instructions API
  ([#147](https://github.com/gyback/facility-management/issues/147)).
- Build the screens for reading and editing instructions, with the Markdown
  renderer and the note about secrets
  ([#148](https://github.com/gyback/facility-management/issues/148)).

## References

- Issue [#146: Decide how instructions are written, stored and changed](https://github.com/gyback/facility-management/issues/146)
- [ADR-0003: Use Clean Architecture](0003-use-clean-architecture.md)
- [ADR-0004: Use a relational database](0004-use-a-relational-database.md)
- [ADR-0015: Authenticate with Entra External ID and link identities to users by invitation](0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)
- [ADR-0016: Keep the history of edited and deleted comments](0016-keep-the-history-of-edited-and-deleted-comments.md)
- [ADR-0017: Use minimal APIs with problem details, warnings and idempotency keys](0017-use-minimal-apis-with-problem-details-warnings-and-idempotency-keys.md)
- [ADR-0018: Use domain-generated version 7 GUIDs as strongly typed IDs](0018-use-domain-generated-version-7-guids-as-strongly-typed-ids.md)
- [ADR-0019: Make commands idempotent with commit markers](0019-make-commands-idempotent-with-commit-markers.md)
- [ADR-0021: Build the frontend as a React single-page app with Vite](0021-build-the-frontend-as-a-react-single-page-app-with-vite.md)
