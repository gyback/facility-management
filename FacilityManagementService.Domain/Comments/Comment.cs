using FacilityManagementService.Domain.Entities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Comments;

/// <summary>
/// One version of a comment in a <see cref="CommentThread"/> (ADR-0013, ADR-0016).
/// </summary>
/// <remarks>
/// The <b>current</b> version keeps the comment's id, so links, requests and ordering stay
/// stable across edits. Each edit inserts a <b>superseded</b> row holding the replaced body,
/// and the current row's <see cref="PreviousVersionId"/> points at it; that row's own
/// <see cref="PreviousVersionId"/> points at the version before it, so the history is a chain
/// from newest to oldest. A superseded row is never changed again.
/// <para>
/// Every version has the same shape: <see cref="PostedAt"/> is when the comment was first
/// posted, and <see cref="WrittenAt"/> is when this version's body was written.
/// </para>
/// </remarks>
public sealed class Comment : Entity<CommentId>
{
    /// <summary>
    /// The most characters a body may have, counted as <see cref="string.Length"/> (UTF-16 code
    /// units), the same unit as the <c>nvarchar(4000)</c> column (ADR-0016).
    /// </summary>
    public const int MaxBodyLength = 4000;

    private Comment(CommentId id)
        : base(id)
    {
    }

    public CommentThreadId ThreadId { get; private init; }

    public UserId AuthorId { get; private init; }

    /// <summary>Plain text, trimmed, never empty; never rendered as Markdown or HTML.</summary>
    public string Body { get; private set; } = null!;

    /// <summary>When the comment was first posted. Threads are ordered by it.</summary>
    public DateTimeOffset PostedAt { get; private init; }

    /// <summary>When this version's body replaced an earlier one; <see langword="null"/> for the first version.</summary>
    public DateTimeOffset? EditedAt { get; private set; }

    /// <summary>The version this one replaced; <see langword="null"/> for the first version.</summary>
    public CommentId? PreviousVersionId { get; private set; }

    /// <summary>When a newer version replaced this one; <see langword="null"/> for the current version.</summary>
    public DateTimeOffset? SupersededAt { get; private init; }

    /// <summary>When the comment was deleted; only ever set on the current version.</summary>
    public DateTimeOffset? DeletedAt { get; private set; }

    /// <summary>Who deleted the comment: its author, or a moderator.</summary>
    public UserId? DeletedByUserId { get; private set; }

    public bool IsDeleted => DeletedAt is not null;

    public bool IsSuperseded => SupersededAt is not null;

    /// <summary>When this version's body was written.</summary>
    public DateTimeOffset WrittenAt => EditedAt ?? PostedAt;

    internal static Comment Post(CommentThreadId threadId, UserId author, string body, DateTimeOffset now) =>
        new(CommentId.New())
        {
            ThreadId = threadId,
            AuthorId = author,
            Body = NormalizeBody(body),
            PostedAt = now,
        };

    /// <summary>
    /// Replaces the body, keeping the replaced one as a superseded version.
    /// </summary>
    /// <returns>
    /// The new superseded row holding the replaced body, which the thread stages for insertion;
    /// <see langword="null"/> when <paramref name="body"/> is unchanged, which records nothing.
    /// </returns>
    /// <exception cref="ForbiddenException"><paramref name="by"/> is not the author.</exception>
    /// <exception cref="CommentDeletedException">The comment is deleted.</exception>
    internal Comment? Edit(UserId by, string body, DateTimeOffset now)
    {
        EnsureCurrent();

        if (by != AuthorId)
        {
            throw new ForbiddenException("Only the author may edit a comment.");
        }

        if (IsDeleted)
        {
            throw new CommentDeletedException();
        }

        var normalized = NormalizeBody(body);

        if (normalized == Body)
        {
            return null;
        }

        var replaced = new Comment(CommentId.New())
        {
            ThreadId = ThreadId,
            AuthorId = AuthorId,
            Body = Body,
            PostedAt = PostedAt,
            EditedAt = EditedAt,
            PreviousVersionId = PreviousVersionId,
            SupersededAt = now,
        };

        Body = normalized;
        EditedAt = now;
        PreviousVersionId = replaced.Id;

        return replaced;
    }

    /// <summary>
    /// Soft-deletes the comment, keeping its body and version chain. Deleting it again changes
    /// nothing, so a retried request does no harm.
    /// </summary>
    /// <exception cref="ForbiddenException">
    /// <paramref name="by"/> is neither the author nor a moderator.
    /// </exception>
    internal void Delete(UserId by, bool asModerator, DateTimeOffset now)
    {
        EnsureCurrent();

        if (by != AuthorId && !asModerator)
        {
            throw new ForbiddenException("Only the author or a moderator may delete a comment.");
        }

        if (IsDeleted)
        {
            return;
        }

        DeletedAt = now;
        DeletedByUserId = by;
    }

    /// <summary>
    /// Trims <paramref name="body"/> and checks it is not empty and at most
    /// <see cref="MaxBodyLength"/> characters (ADR-0016). Validators check the same rules first,
    /// so a client should never reach these exceptions.
    /// </summary>
    public static string NormalizeBody(string body)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(body);
        var trimmed = body.Trim();

        if (trimmed.Length > MaxBodyLength)
        {
            throw new ArgumentOutOfRangeException(
                nameof(body),
                $"A comment's body must be at most {MaxBodyLength} characters.");
        }

        return trimmed;
    }

    private void EnsureCurrent()
    {
        if (IsSuperseded)
        {
            throw new InvalidOperationException("A superseded version of a comment is never changed.");
        }
    }
}
