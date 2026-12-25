using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

internal sealed class PostStayCommentHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays,
    ICommentThreadRepository threads,
    TimeProvider timeProvider) : ICommandHandler<PostStayComment, CommentId>
{
    public async Task<CommentId> HandleAsync(
        PostStayComment command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, _) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);
        var thread = await StayAccess.GetThreadAsync(threads, stay, cancellationToken);

        return thread.Post(userId, command.Body, timeProvider.GetUtcNow()).Id;
    }
}
