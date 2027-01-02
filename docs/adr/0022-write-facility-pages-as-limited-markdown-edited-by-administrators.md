# ADR-0022: Write facility pages as limited Markdown edited by administrators

- **Status:** Accepted
- **Date:** 2026-12-31
- **Deciders:** Gustav Gybäck (sole developer)

## Context

ADR-0003 names instructions as the second feature area: documentation and
how-to content for each facility (ADR-0004). The same kind of page is also
needed for general information about the facility and a short introduction to
it. No ADR says what a page contains, how pages are arranged, who may change
them, or what happens when two people change one at once.

Forces:

- **Structure matters.** A closing-up checklist or a step-by-step guide needs
  headings and lists. Comments are plain text (ADR-0016), which is enough for
  a conversation but not for a page that people follow while standing in the
  pump house.
- **Pictures matter.** "Turn the red valve" is clearer with a photo of it.
- **Pages must be easy to find.** They will be listed in a side menu, next to
  the facility's other areas, such as bookings. A few pages need only an
  order; many are easier to find in groups.
- **XSS matters.** Access tokens are held in the browser (ADR-0015), and the
  frontend has a strict Content Security Policy (ADR-0021). Content one user
  writes and others read must not be able to run script.
- **Read by many, changed by few.** Every member needs the pages. A wrong
  instruction can cause real damage, such as frozen pipes.
- **Edits take minutes.** Someone can have a page open for a long time before
  saving. A database row version compared only within the saving request does
  not notice that the page changed after the editor opened it.
- **Roles exist.** A facility has members, owners and administrators.
  Anything outside the caller's facilities is `404`, and a change the caller's
  role does not allow is `403` (ADR-0015).
- **Portability and cost.** Production uses free tiers (ADR-0006), and
  everything must also run on the homelab. API containers keep no state, and a
  new store needs an ADR (ADR-0007). The free database includes 32 GB of
  storage (ADR-0008).
- **Solo developer.** The feature is almost pure CRUD (ADR-0003), and every
  mechanism must pay for itself.

## Decision

We will give each facility any number of **pages**, written as limited
Markdown with images. Every member can read them and only administrators can
change them. Administrators arrange the pages in a menu, optionally in groups.
A save based on an outdated version is refused. Deleting a page is a soft
delete, and there is no version history. Passwords and access codes do not
belong in pages.

### One kind of page

- How-to content, general information and the introduction are all the same
  kind of page. The feature is called **pages** in code, in the API and in the
  interface. "Instructions" in earlier ADRs means this feature.
- An introduction is an ordinary page that administrators place first. Like
  every page, only members can read it.

### Content and format

- A page has a **title** and a **body**, and belongs to one facility.
- The title is plain text, required, and at most 200 characters after
  trimming.
- The body is **Markdown source**, stored and returned exactly as written, and
  at most 20,000 characters, counted as in ADR-0016. That exceeds
  `nvarchar(4000)`, so the column is `nvarchar(max)`, with the limit enforced
  in Domain. The body may be empty.
- The supported Markdown is headings, paragraphs, line breaks, bold, italic,
  ordered and unordered lists, task lists, links, block quotes, code,
  horizontal rules and the facility's images. Task list boxes are shown but
  cannot be ticked.
- **Raw HTML is never rendered as HTML.** It is shown as the text that was
  written. Links are limited to `http`, `https`, `mailto` and `tel`.
- **The frontend enforces this when it renders.** The API treats the body as
  text: it neither parses Markdown, sanitises it nor returns HTML. Every
  future client must apply the same rules.
- Titles and bodies are shown as written, never translated (ADR-0017).

### Images

- An image **belongs to the facility**, and any of its pages can use it, as
  often as needed. Turning the water on and off are two pages with the same
  pictures. Writers choose an image the facility already has or upload a new
  one, also before a new page is first saved.
- Images are stored **in the database**, in their own table. Queries that list
  or read pages never load the image bytes.
- The body refers to an image as `![description](image:<id>)`. The frontend
  renders only images that belong to the page's facility. An image address of
  any other kind is not loaded, and its description is shown instead. The same
  happens when the image has been removed.
- An upload is a `POST` whose body is the **image itself**, not a multipart
  form. The idempotency fingerprint covers the raw body (ADR-0017), and a
  browser picks a new multipart boundary for each request, so a retried form
  would look like a different request.
- The API accepts **JPEG, PNG and WebP up to 2 MB**, and decides the type from
  the content, not from what the client claims. SVG is refused because it can
  contain script.
- The frontend shrinks and re-encodes a photo before uploading it. That also
  removes its metadata, such as where it was taken. The API does not process
  images, so another client must do the same.
- Every member may read the facility's images, as they may read its pages.
  Listing them all is for administrators, who choose from the list. An `<img>`
  element cannot send the access token, so the frontend fetches the image and
  shows it through a `blob:` URL. The Content Security Policy in ADR-0021
  therefore gains **`img-src 'self' blob:`**.
- An image never changes, so browsers may keep a private copy of it. A new
  picture is a new image.
- **Removing an image is permanent, and it stops showing on every page that
  uses it.** The page texts are not changed. The API can list the pages whose
  text contains the image's id, without parsing the Markdown. The frontend
  shows that list and asks before removing. The API does not refuse to remove
  an image that is in use.
- Uploading or removing an image does not change any page's version.

### Who may read and change pages

- Every member of the facility may **read** its pages, whatever their role.
- Only the facility's **administrators** may create, change, arrange or delete
  pages, groups and images. Members and owners get `403`. Someone who is not a
  member gets `404`, for reads and changes alike.

### Groups and order

- A page may be in **one group or none**. A group has only a title, with the
  same rules as a page title. Groups cannot contain groups.
- The menu is **one ordered list whose entries are ungrouped pages and
  groups**, mixed as administrators want. They also set the order of the pages
  in each group.
- Each facility has one **page layout**, an aggregate of its own that holds the
  groups and the place of every page. Arranging pages therefore changes one
  aggregate, and never a page's version or last-changed details.
- A new page or group goes last in the menu. Deleting a page takes it out of
  the layout.
- **Deleting a group keeps its pages.** They become ungrouped and take the
  group's place in the menu, in the order they had.
- Administrators see empty groups. Members do not.
- Reading the menu returns titles, groups and order, but not page bodies. The
  facility's other menu entries belong to the frontend, not to this API.

### Simultaneous edits

- A page has a **version number**, which starts at 1 and increases each time
  its title or body changes. Reading a page returns it.
- A change **must send the version it was based on**, as a required field in
  the request body. If that is not the current version, the change is refused
  with `409` and the domain rule code `page-changed` (ADR-0017), and nothing is
  saved.
- The page layout has its own version, which increases whenever a page or a
  group is added, removed or moved. Saving an arrangement sends the whole
  layout and the version it was based on, and is refused with
  `409 page-layout-changed` if that is outdated.
- Each version is also the EF Core concurrency token, so two saves that pass
  the check at the same moment cannot both succeed. The loser gets
  `409 conflict` from `UnitOfWork`.
- The frontend keeps refused text on screen, so the administrator can copy it
  into the newer version. Nothing is merged automatically.
- A save that **already matches what is stored succeeds**, whatever version it
  sends, and changes nothing. This applies to pages and layouts. A change is a
  `PUT`, which ignores idempotency keys (ADR-0017), so without this rule a
  retry after a lost response would be refused because of its own first
  attempt.
- Renaming a group does not send a version. The later name wins.

### History and deletion

- A page records who created it and when, and **who last changed the title or
  body and when**. Members see the last change.
- There is **no version history**. A change overwrites the earlier text.
- Deleting a page is a **soft delete** that records who deleted it and when.
  The page disappears from the menu, and reading it gives `404`. The images it
  used stay with the facility until an administrator removes them.
- Changing a deleted page is refused with `409 page-deleted`, so an
  administrator with the page open learns what happened. Deleting it again
  succeeds and changes nothing.
- A delete does not send a version. There is no restore in the API. An
  operator can recover a page from the database.
- Groups hold no content, so deleting one removes it for real.

### Passwords and codes

- **Wi-Fi passwords, door codes, alarm codes and other secrets do not belong in
  pages**, in text or in pictures. Every member can read a page, it is stored
  as ordinary data, and a deleted page stays in the database.
- This is a rule for people, not a check. The API cannot recognise a secret in
  free text or a photo. The editor says so next to the body field.
- Pages may say whom to ask for a code. Members share secrets outside this
  service.

## Options considered

### Kinds of page

#### Option 1: One kind of page (chosen)

- Pros: One set of rules, tables and screens; a page can change purpose
  without being moved.
- Cons: Nothing in the data says which page is the introduction.

#### Option 2: Separate instructions, information and introduction

- Pros: Each kind can get its own fields and place in the interface.
- Cons: Three features with the same content and rules, and administrators
  must decide which kind a page is.

### Format

#### Option 1: Limited Markdown without raw HTML (chosen)

- Pros: Headings and lists; stays readable as source; stored as plain text;
  no HTML to sanitise on the server.
- Cons: Administrators must learn a little syntax or be helped by the editor;
  each client must render the same subset safely.

#### Option 2: Plain text

- Pros: Nothing to learn or render; no XSS surface beyond escaping; the same
  as comments.
- Cons: Long guides become walls of text, and pictures have no place in them.

#### Option 3: HTML from a rich text editor

- Pros: Familiar editing with nothing to learn.
- Cons: The server must sanitise HTML and keep the sanitiser up to date; one
  gap exposes tokens; ties stored content to an editor's output.

### Where images are stored

#### Option 1: In the database (chosen)

- Pros: No new service, credentials or backup; the same on Azure and the
  homelab; an image is saved in the same transaction as the rest. Hundreds of
  shrunk photos of a few hundred kB each take roughly 100 MB of the 32 GB.
- Cons: Images pass through the API and use database compute; the database and
  its backups grow; unsuitable for video or large volumes.

#### Option 2: Blob storage

- Pros: Made for files; cheap at any size; keeps the database small.
- Cons: A second store to run, secure and back up in both environments, with a
  different service on the homelab; an image and its row can get out of step.

#### Option 3: Links to images on other sites

- Pros: Nothing to store.
- Cons: Pictures disappear when the other site changes; that site sees who
  reads the page; the Content Security Policy must allow it.

### Who an image belongs to

#### Option 1: The facility (chosen)

- Pros: Pages can share pictures without uploading them again; text copied to
  another page keeps its pictures; no need to save a page before adding one;
  access is the same as for pages, which every member can read.
- Cons: Removing an image can affect several pages; deleting a page leaves its
  images behind.

#### Option 2: One page

- Pros: An image follows its page, also when the page is deleted.
- Cons: The same picture must be uploaded for each page, and copied text loses
  its pictures.

#### Option 3: Linked to each page that uses it

- Pros: Pages share pictures, and the links say where each is used.
- Cons: Copied text shows missing pictures until each is linked; the links and
  the text can disagree; more to build.

### Arranging pages

#### Option 1: One order with optional groups (chosen)

- Pros: A facility with few pages needs no groups; a larger one gets a menu
  that is easy to scan.
- Cons: The menu's entries are of two kinds, so the layout and the screen for
  arranging it must handle both.

#### Option 2: One flat order

- Pros: Simplest.
- Cons: Hard to scan once there are many pages.

#### Option 3: Pages nested to any depth

- Pros: Can mirror any structure.
- Cons: Harder to arrange, to show on a phone and to validate; more than a
  family's cabin needs.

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
  can be evidence in a dispute (ADR-0016); pages are not.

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

- Pages can have structure and pictures without the server handling HTML or a
  new storage service.
- One feature covers instructions, general information and the introduction.
- An outdated save cannot silently overwrite someone's text or arrangement.
- The feature reuses the existing roles and error contract. Creating a page,
  group or image is a `POST` with an idempotency key like any other
  (ADR-0019).

### Negative

- Rendering safely is the frontend's job. Its tests must cover raw HTML,
  `javascript:` links and image addresses other than the facility's own.
- The Content Security Policy becomes slightly wider, on both hosts.
- Images that no page uses stay stored, and readable by members who have their
  id, until an administrator removes them.
- An administrator who ignores the warning can remove a picture that other
  pages need, and it cannot be brought back.
- Creating or deleting a page also changes the layout, so two administrators
  doing so at the same moment can get a `409`, and one must try again.
- A bad edit cannot be undone in the service.
- The rule about secrets relies on people following it. A secret saved by
  mistake must be edited out before the page is deleted, and a picture of one
  must be removed from the facility's images. The secret should also be
  changed, since database backups may still hold it.

### Follow-up

- Build the pages API
  ([#147](https://github.com/gyback/facility-management/issues/147)).
- Add a side menu for each facility
  ([#154](https://github.com/gyback/facility-management/issues/154)).
- Build the screens for reading, editing and arranging pages
  ([#148](https://github.com/gyback/facility-management/issues/148)).
- Add images to pages
  ([#155](https://github.com/gyback/facility-management/issues/155)).

## References

- Issue [#146: Decide how facility pages are written, stored and changed](https://github.com/gyback/facility-management/issues/146)
- [ADR-0003: Use Clean Architecture](0003-use-clean-architecture.md)
- [ADR-0004: Use a relational database](0004-use-a-relational-database.md)
- [ADR-0006: Deploy to Azure free tiers with the homelab as staging](0006-deploy-to-azure-free-tiers-with-homelab-staging.md)
- [ADR-0007: Keep the deployment portable between Azure and the homelab](0007-keep-the-deployment-target-portable.md)
- [ADR-0008: Use Azure SQL Database](0008-use-azure-sql-database.md)
- [ADR-0015: Authenticate with Entra External ID and link identities to users by invitation](0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)
- [ADR-0016: Keep the history of edited and deleted comments](0016-keep-the-history-of-edited-and-deleted-comments.md)
- [ADR-0017: Use minimal APIs with problem details, warnings and idempotency keys](0017-use-minimal-apis-with-problem-details-warnings-and-idempotency-keys.md)
- [ADR-0019: Make commands idempotent with commit markers](0019-make-commands-idempotent-with-commit-markers.md)
- [ADR-0021: Build the frontend as a React single-page app with Vite](0021-build-the-frontend-as-a-react-single-page-app-with-vite.md)
