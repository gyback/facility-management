using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Comments;

/// <summary>
/// A comment as every member sees it (ADR-0016), the one shape all features return for a
/// thread (ADR-0013).
/// </summary>
/// <param name="Body">
/// The current body; <see langword="null"/> when the comment is deleted, which members see as a
/// placeholder.
/// </param>
/// <param name="EditedAt">
/// When the current body was written, if the comment was edited; <see langword="null"/> when it
/// was not, or is deleted.
/// </param>
/// <param name="IsDeleted">Whether the comment is deleted and shown as a placeholder.</param>
/// <param name="RemovedByModerator">
/// Whether someone other than the author deleted it, shown as "removed by an administrator"
/// rather than "deleted".
/// </param>
public sealed record CommentView(
    CommentId Id,
    UserId AuthorId,
    string AuthorDisplayName,
    string? Body,
    DateTimeOffset PostedAt,
    DateTimeOffset? EditedAt,
    bool IsDeleted,
    bool RemovedByModerator);

/// <summary>
/// One version of a comment's body (ADR-0016).
/// </summary>
/// <param name="WrittenAt">When this body was written: posted, or replaced an earlier version.</param>
public sealed record CommentVersion(string Body, DateTimeOffset WrittenAt);

/// <summary>
/// Everything about a comment, for moderators only (ADR-0016): its versions even when it is
/// deleted, and who deleted it.
/// </summary>
/// <param name="Versions">Every version, newest (current) first.</param>
public sealed record ModeratedComment(
    CommentId Id,
    UserId AuthorId,
    string AuthorDisplayName,
    DateTimeOffset PostedAt,
    DateTimeOffset? EditedAt,
    DateTimeOffset? DeletedAt,
    UserId? DeletedByUserId,
    string? DeletedByDisplayName,
    IReadOnlyList<CommentVersion> Versions);

/// <summary>
/// A whole thread for moderators (ADR-0016), including whether it was deleted with its owner.
/// </summary>
/// <param name="Comments">Every comment in posted order, deleted ones included.</param>
public sealed record ModeratedCommentThread(
    DateTimeOffset? DeletedAt,
    UserId? DeletedByUserId,
    string? DeletedByDisplayName,
    IReadOnlyList<ModeratedComment> Comments);
