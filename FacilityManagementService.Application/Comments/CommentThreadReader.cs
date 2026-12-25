using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Application.Comments;

/// <summary>
/// The shared read helpers for comment threads (ADR-0013), and the only place that decides
/// what each reader may see (ADR-0016). Every query that reads a thread goes through here, so a
/// deleted body never reaches a member.
/// </summary>
/// <remarks>
/// The owning feature first checks that the caller may read the thread, and for
/// <see cref="ReadForModeratorAsync"/> that they are a moderator.
/// </remarks>
public static class CommentThreadReader
{
    /// <summary>
    /// The thread as members see it: every comment in posted order, deleted ones as
    /// placeholders without their body.
    /// </summary>
    public static async Task<IReadOnlyList<CommentView>> ReadForMembersAsync(
        this IReadDbContext dbContext,
        CommentThreadId threadId,
        CancellationToken cancellationToken = default)
    {
        var rows = await LoadRowsAsync(dbContext, threadId, cancellationToken);
        var names = await LoadDisplayNamesAsync(dbContext, rows.Select(row => row.AuthorId), cancellationToken);

        return Current(rows)
            .Select(row => row.DeletedAt is null
                ? new CommentView(
                    row.Id,
                    row.AuthorId,
                    names[row.AuthorId],
                    row.Body,
                    row.PostedAt,
                    row.EditedAt,
                    IsDeleted: false,
                    RemovedByModerator: false)
                : new CommentView(
                    row.Id,
                    row.AuthorId,
                    names[row.AuthorId],
                    Body: null,
                    row.PostedAt,
                    EditedAt: null,
                    IsDeleted: true,
                    RemovedByModerator: row.DeletedByUserId != row.AuthorId))
            .ToArray();
    }

    /// <summary>
    /// Every version of one comment, newest first, as members may read it.
    /// </summary>
    /// <exception cref="NotFoundException">The comment is not in the thread.</exception>
    /// <exception cref="CommentDeletedException">The comment is deleted; only moderators may read its versions.</exception>
    public static async Task<IReadOnlyList<CommentVersion>> ReadVersionsForMembersAsync(
        this IReadDbContext dbContext,
        CommentThreadId threadId,
        CommentId commentId,
        CancellationToken cancellationToken = default)
    {
        var rows = await LoadRowsAsync(dbContext, threadId, cancellationToken);

        var comment = Current(rows).FirstOrDefault(row => row.Id == commentId)
            ?? throw new NotFoundException();

        if (comment.DeletedAt is not null)
        {
            throw new CommentDeletedException();
        }

        return Versions(comment, rows.ToDictionary(row => row.Id));
    }

    /// <summary>
    /// The whole thread for moderators: every comment with every version, deleted bodies
    /// included, and who deleted what.
    /// </summary>
    /// <exception cref="NotFoundException">The thread does not exist.</exception>
    public static async Task<ModeratedCommentThread> ReadForModeratorAsync(
        this IReadDbContext dbContext,
        CommentThreadId threadId,
        CancellationToken cancellationToken = default)
    {
        var thread = await dbContext.CommentThreads
            .Where(existing => existing.Id == threadId)
            .Select(existing => new { existing.DeletedAt, existing.DeletedByUserId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException();

        var rows = await LoadRowsAsync(dbContext, threadId, cancellationToken);

        var userIds = rows
            .Select(row => row.AuthorId)
            .Concat(rows.Select(row => row.DeletedByUserId).OfType<UserId>());

        if (thread.DeletedByUserId is { } threadDeletedBy)
        {
            userIds = userIds.Append(threadDeletedBy);
        }

        var names = await LoadDisplayNamesAsync(dbContext, userIds, cancellationToken);

        var rowsById = rows.ToDictionary(row => row.Id);

        var comments = Current(rows)
            .Select(row => new ModeratedComment(
                row.Id,
                row.AuthorId,
                names[row.AuthorId],
                row.PostedAt,
                row.EditedAt,
                row.DeletedAt,
                row.DeletedByUserId,
                row.DeletedByUserId is { } deletedBy ? names[deletedBy] : null,
                Versions(row, rowsById)))
            .ToArray();

        return new ModeratedCommentThread(
            thread.DeletedAt,
            thread.DeletedByUserId,
            thread.DeletedByUserId is { } by ? names[by] : null,
            comments);
    }

    private static Task<List<Row>> LoadRowsAsync(
        IReadDbContext dbContext,
        CommentThreadId threadId,
        CancellationToken cancellationToken) =>
        dbContext.CommentThreads
            .Where(thread => thread.Id == threadId)
            .SelectMany(thread => thread.Comments)
            .Select(comment => new Row(
                comment.Id,
                comment.AuthorId,
                comment.Body,
                comment.PostedAt,
                comment.EditedAt,
                comment.PreviousVersionId,
                comment.SupersededAt,
                comment.DeletedAt,
                comment.DeletedByUserId))
            .ToListAsync(cancellationToken);

    private static async Task<Dictionary<UserId, string>> LoadDisplayNamesAsync(
        IReadDbContext dbContext,
        IEnumerable<UserId> userIds,
        CancellationToken cancellationToken)
    {
        var ids = userIds.Distinct().ToList();

        if (ids.Count == 0)
        {
            return [];
        }

        return await dbContext.Users
            .Where(user => ids.Contains(user.Id))
            .ToDictionaryAsync(user => user.Id, user => user.DisplayName, cancellationToken);
    }

    /// <summary>The current version of each comment, oldest first, with the id as the tie-breaker (ADR-0016).</summary>
    private static IEnumerable<Row> Current(IEnumerable<Row> rows) =>
        rows
            .Where(row => row.SupersededAt is null)
            .OrderBy(row => row.PostedAt)
            .ThenBy(row => row.Id.Value);

    /// <summary>Walks the version chain from <paramref name="current"/> to the first version.</summary>
    private static CommentVersion[] Versions(Row current, IReadOnlyDictionary<CommentId, Row> byId)
    {
        var versions = new List<CommentVersion>();

        for (Row? version = current; version is not null;)
        {
            versions.Add(new CommentVersion(version.Body, version.EditedAt ?? version.PostedAt));
            version = version.PreviousVersionId is { } previous ? byId.GetValueOrDefault(previous) : null;
        }

        return versions.ToArray();
    }

    private sealed record Row(
        CommentId Id,
        UserId AuthorId,
        string Body,
        DateTimeOffset PostedAt,
        DateTimeOffset? EditedAt,
        CommentId? PreviousVersionId,
        DateTimeOffset? SupersededAt,
        DateTimeOffset? DeletedAt,
        UserId? DeletedByUserId);
}
