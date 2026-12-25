using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetStayCommentHistoryForModeratorHandler(
    ICurrentUser currentUser,
    IReadDbContext dbContext) : IQueryHandler<GetStayCommentHistoryForModerator, ModeratedCommentThread>
{
    public async Task<ModeratedCommentThread> HandleAsync(
        GetStayCommentHistoryForModerator query,
        CancellationToken cancellationToken = default)
    {
        var stay = await StayReadAccess.GetModeratedAsync(dbContext, query.StayId, currentUser.Id, cancellationToken);
        return await dbContext.ReadForModeratorAsync(stay.CommentThreadId, cancellationToken);
    }
}
