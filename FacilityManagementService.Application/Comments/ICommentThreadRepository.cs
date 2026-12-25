using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Comments;

/// <summary>
/// Persistence of <see cref="CommentThread"/> aggregates for command handlers (ADR-0014).
/// Loads a thread with the current version of each comment only (ADR-0016), and never calls
/// <c>SaveChanges</c>. There is no <c>Remove</c>: a thread is soft-deleted, never removed.
/// </summary>
public interface ICommentThreadRepository
{
    Task<CommentThread?> GetAsync(CommentThreadId id, CancellationToken cancellationToken = default);

    void Add(CommentThread thread);
}
