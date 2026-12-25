# ADR-0020: Keep the comment version chain linear with two filtered unique indexes

- **Status:** Accepted
- **Date:** 2026-12-21
- **Deciders:** Gustav Gybäck (sole developer)

## Context

[ADR-0016](0016-keep-the-history-of-edited-and-deleted-comments.md) stores every
version of a comment as a row in the `Comments` table. The current row keeps the
comment's id and its `PreviousVersionId` points at the version it replaced, so the
history is a chain from newest to oldest. ADR-0016 says "a unique index on
`PreviousVersionId` keeps the chain linear".

Building the booking feature
([#8](https://github.com/gyback/facility-management/issues/8)) showed that one
unique index over all rows refuses every edit after the first:

- An edit inserts a row for the replaced version. That row takes over the current
  row's `PreviousVersionId`, so the chain stays intact.
- Only then can the current row point at the new row, because the foreign key on
  `PreviousVersionId` needs the new row to exist first.
- SQL Server checks a unique index per statement, not at commit. Between the
  `INSERT` and the `UPDATE`, the new row and the current row hold the same
  `PreviousVersionId`, so the `INSERT` fails.

On the first edit that value is `NULL`, which a filtered index ignores, so the
problem only shows from the second edit on.

## Decision

We will keep the chain linear with **two filtered unique indexes on
`PreviousVersionId`** instead of one:

- `IX_Comments_PreviousVersionId_Superseded` over superseded rows
  (`PreviousVersionId IS NOT NULL AND SupersededAt IS NOT NULL`);
- `IX_Comments_PreviousVersionId_Current` over current rows
  (`PreviousVersionId IS NOT NULL AND SupersededAt IS NULL`).

No two superseded rows and no two current rows can point at the same version, which
is what keeps each chain linear. A superseded row and a current row may share a
value only for the moment between the two statements of an edit.

The first edit's superseded row has no previous version, so neither index covers it.
A row version on `Comments` makes the losing edit of two concurrent first edits fail
with `409 conflict` instead of leaving a version outside the chain.

Everything else in ADR-0016 stands.

## Options considered

### Option 1: One unique index on `PreviousVersionId` (ADR-0016 as written)

- Pros: one index, simplest to explain.
- Cons: refuses every edit after the first, because SQL Server checks it per
  statement.

### Option 2: Insert the replaced row without a pointer, then fix it up

Insert the replaced row with a `NULL` pointer, update the current row, then set the
replaced row's pointer in a third statement.

- Pros: one plain unique index works.
- Cons: three statements per edit, a superseded row that briefly breaks the chain,
  and EF Core would need a manual extra save inside `Comment.Edit`'s unit of work.

### Option 3: Two filtered unique indexes (chosen)

- Pros: two statements per edit as EF Core orders them; each chain is still
  guaranteed linear by the database.
- Cons: two indexes instead of one; the first edit's superseded row is covered by
  neither, so a concurrency token is needed for that race.

## Consequences

### Positive

- Comments can be edited any number of times, and the database still refuses a
  forked chain.

### Negative

- The rule is split across two indexes and a row version, so it needs the comment
  in `CommentConfiguration` to be understood.

### Follow-up

- None.

## References

- [ADR-0016: Keep the history of edited and deleted comments](0016-keep-the-history-of-edited-and-deleted-comments.md)
- Issue [#8: Build the booking feature end to end](https://github.com/gyback/facility-management/issues/8)
- PR [#90](https://github.com/gyback/facility-management/pull/90)
