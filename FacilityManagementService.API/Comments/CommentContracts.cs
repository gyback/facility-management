using FacilityManagementService.Application.Comments;

namespace FacilityManagementService.API.Comments;

/// <summary>
/// A comment as members see it, the one shape every feature's thread returns (ADR-0013,
/// ADR-0016). A deleted comment is a placeholder: <c>body</c> and <c>editedAt</c> are
/// <see langword="null"/>, and <c>removedByModerator</c> tells "deleted" from "removed by an
/// administrator".
/// </summary>
internal sealed record CommentResponse(
    Guid Id,
    Guid AuthorId,
    string AuthorDisplayName,
    string? Body,
    DateTime PostedAt,
    DateTime? EditedAt,
    bool IsDeleted,
    bool RemovedByModerator)
{
    public static CommentResponse From(CommentView comment) => new(
        comment.Id.Value,
        comment.AuthorId.Value,
        comment.AuthorDisplayName,
        comment.Body,
        comment.PostedAt.UtcDateTime,
        comment.EditedAt?.UtcDateTime,
        comment.IsDeleted,
        comment.RemovedByModerator);
}

/// <summary>One version of a comment's body, newest first in every list.</summary>
internal sealed record CommentVersionResponse(string Body, DateTime WrittenAt)
{
    public static CommentVersionResponse From(CommentVersion version) =>
        new(version.Body, version.WrittenAt.UtcDateTime);
}

/// <summary>Everything about a comment, for moderators only (ADR-0016).</summary>
internal sealed record ModeratedCommentResponse(
    Guid Id,
    Guid AuthorId,
    string AuthorDisplayName,
    DateTime PostedAt,
    DateTime? EditedAt,
    DateTime? DeletedAt,
    Guid? DeletedByUserId,
    string? DeletedByDisplayName,
    IReadOnlyList<CommentVersionResponse> Versions)
{
    public static ModeratedCommentResponse From(ModeratedComment comment) => new(
        comment.Id.Value,
        comment.AuthorId.Value,
        comment.AuthorDisplayName,
        comment.PostedAt.UtcDateTime,
        comment.EditedAt?.UtcDateTime,
        comment.DeletedAt?.UtcDateTime,
        comment.DeletedByUserId?.Value,
        comment.DeletedByDisplayName,
        comment.Versions.Select(CommentVersionResponse.From).ToArray());
}

/// <summary>A whole thread for moderators, including whether it was deleted with its owner.</summary>
internal sealed record ModeratedCommentThreadResponse(
    DateTime? DeletedAt,
    Guid? DeletedByUserId,
    string? DeletedByDisplayName,
    IReadOnlyList<ModeratedCommentResponse> Comments)
{
    public static ModeratedCommentThreadResponse From(ModeratedCommentThread thread) => new(
        thread.DeletedAt?.UtcDateTime,
        thread.DeletedByUserId?.Value,
        thread.DeletedByDisplayName,
        thread.Comments.Select(ModeratedCommentResponse.From).ToArray());
}
