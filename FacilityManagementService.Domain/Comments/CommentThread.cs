using FacilityManagementService.Domain.Entities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Comments;

/// <summary>
/// A discussion attached to a commentable entity, such as a stay (ADR-0013). Every rule about
/// comments lives here, so it applies the same way in every feature (ADR-0016).
/// </summary>
/// <remarks>
/// The thread does not know its owner: the owner holds a required <c>CommentThreadId</c>, checks
/// who may read or write, and decides who counts as a moderator. A thread is never removed; when
/// its owner is deleted it is soft-deleted and accepts nothing more.
/// <para>
/// The repository loads only current versions of comments. A version superseded by an edit in
/// this unit of work is staged here for insertion but is not part of <see cref="Comments"/>.
/// </para>
/// </remarks>
public sealed class CommentThread : AggregateRoot<CommentThreadId>
{
    private readonly List<Comment> _comments = [];

    private CommentThread(CommentThreadId id)
        : base(id)
    {
    }

    public DateTimeOffset CreatedAt { get; private init; }

    public DateTimeOffset? DeletedAt { get; private set; }

    public UserId? DeletedByUserId { get; private set; }

    public bool IsDeleted => DeletedAt is not null;

    /// <summary>
    /// The current version of every comment, deleted ones included, in posted order.
    /// </summary>
    /// <remarks>
    /// Mapped to the <c>Comments</c> table through its backing field. In a query this navigation
    /// is every row of the thread, superseded versions included; the shared read helpers filter
    /// it (ADR-0016).
    /// </remarks>
    public IEnumerable<Comment> Comments => _comments
        .Where(comment => !comment.IsSuperseded)
        .OrderBy(comment => comment.PostedAt)
        .ThenBy(comment => comment.Id.Value);

    /// <summary>Starts an empty thread for a new owner (ADR-0013, ADR-0018).</summary>
    public static CommentThread Start(DateTimeOffset now) =>
        new(CommentThreadId.New()) { CreatedAt = now };

    /// <summary>The current version of the comment, or <see langword="null"/> if it is not in this thread.</summary>
    public Comment? Find(CommentId commentId) =>
        _comments.FirstOrDefault(comment => comment.Id == commentId && !comment.IsSuperseded);

    /// <summary>
    /// Posts a comment by <paramref name="author"/>. The owning feature has already checked that
    /// they may write in the thread.
    /// </summary>
    /// <exception cref="CommentThreadDeletedException">The thread is deleted.</exception>
    public Comment Post(UserId author, string body, DateTimeOffset now)
    {
        EnsureNotDeleted();

        var comment = Comment.Post(Id, author, body, now);
        _comments.Add(comment);

        return comment;
    }

    /// <summary>
    /// Replaces a comment's body, keeping every earlier version (ADR-0016). Only its author may
    /// do so, at any time while it is not deleted. An unchanged body records nothing.
    /// </summary>
    /// <exception cref="CommentThreadDeletedException">The thread is deleted.</exception>
    /// <exception cref="Rules.ForbiddenException"><paramref name="by"/> is not the author.</exception>
    /// <exception cref="CommentDeletedException">The comment is deleted.</exception>
    public void Edit(CommentId commentId, UserId by, string body, DateTimeOffset now)
    {
        EnsureNotDeleted();

        var replaced = Get(commentId).Edit(by, body, now);

        if (replaced is not null)
        {
            _comments.Add(replaced);
        }
    }

    /// <summary>
    /// Soft-deletes a comment (ADR-0016). Its author may delete it, and so may a moderator, as
    /// decided by the owning feature. Deleting it again changes nothing.
    /// </summary>
    /// <exception cref="CommentThreadDeletedException">The thread is deleted.</exception>
    /// <exception cref="Rules.ForbiddenException">
    /// <paramref name="by"/> is neither the author nor a moderator.
    /// </exception>
    public void Delete(CommentId commentId, UserId by, bool asModerator, DateTimeOffset now)
    {
        EnsureNotDeleted();
        Get(commentId).Delete(by, asModerator, now);
    }

    /// <summary>
    /// Soft-deletes the thread together with its owner (ADR-0016). It then accepts no new
    /// comments, edits or deletes. Deleting it again changes nothing.
    /// </summary>
    public void Delete(UserId by, DateTimeOffset now)
    {
        if (IsDeleted)
        {
            return;
        }

        DeletedAt = now;
        DeletedByUserId = by;
    }

    private Comment Get(CommentId commentId) =>
        Find(commentId) ?? throw new InvalidOperationException("The comment is not in this thread.");

    private void EnsureNotDeleted()
    {
        if (IsDeleted)
        {
            throw new CommentThreadDeletedException();
        }
    }
}
