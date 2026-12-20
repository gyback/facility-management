using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetStayCommentsHandler(
    ICurrentUser currentUser,
    IReadDbContext dbContext) : IQueryHandler<GetStayComments, IReadOnlyList<CommentView>>
{
    public async Task<IReadOnlyList<CommentView>> HandleAsync(
        GetStayComments query,
        CancellationToken cancellationToken = default)
    {
        var stay = await StayReadAccess.GetVisibleAsync(dbContext, query.StayId, currentUser.Id, cancellationToken);
        return await dbContext.ReadForMembersAsync(stay.CommentThreadId, cancellationToken);
    }
}
