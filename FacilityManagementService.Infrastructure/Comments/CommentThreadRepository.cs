using FacilityManagementService.Application.Comments;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Infrastructure.Comments;

internal sealed class CommentThreadRepository(AppDbContext context) : ICommentThreadRepository
{
    /// <summary>
    /// The thread with the current version of each comment only; commands never read history
    /// (ADR-0016).
    /// </summary>
    public Task<CommentThread?> GetAsync(CommentThreadId id, CancellationToken cancellationToken = default) =>
        context.Set<CommentThread>()
            .Include(thread => thread.Comments.Where(comment => comment.SupersededAt == null))
            .FirstOrDefaultAsync(thread => thread.Id == id, cancellationToken);

    public void Add(CommentThread thread) => context.Set<CommentThread>().Add(thread);
}
