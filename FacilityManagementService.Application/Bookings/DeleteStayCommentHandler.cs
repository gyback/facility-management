using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class DeleteStayCommentHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays,
    ICommentThreadRepository threads,
    TimeProvider timeProvider) : ICommandHandler<DeleteStayComment, Unit>
{
    public async Task<Unit> HandleAsync(
        DeleteStayComment command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, facility) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);
        var thread = await StayAccess.GetThreadAsync(threads, stay, cancellationToken);

        if (thread.Find(command.CommentId) is null)
        {
            throw new NotFoundException();
        }

        thread.Delete(
            command.CommentId,
            userId,
            asModerator: StayAccess.IsModerator(facility, userId),
            timeProvider.GetUtcNow());

        return Unit.Value;
    }
}
