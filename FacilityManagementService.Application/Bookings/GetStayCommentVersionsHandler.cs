using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetStayCommentVersionsHandler(
    ICurrentUser currentUser,
    IReadDbContext dbContext) : IQueryHandler<GetStayCommentVersions, IReadOnlyList<CommentVersion>>
{
    public async Task<IReadOnlyList<CommentVersion>> HandleAsync(
        GetStayCommentVersions query,
        CancellationToken cancellationToken = default)
    {
        var stay = await StayReadAccess.GetVisibleAsync(dbContext, query.StayId, currentUser.Id, cancellationToken);
        return await dbContext.ReadVersionsForMembersAsync(stay.CommentThreadId, query.CommentId, cancellationToken);
    }
}
