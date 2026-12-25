using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class EditStayCommentHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays,
    ICommentThreadRepository threads,
    TimeProvider timeProvider) : ICommandHandler<EditStayComment, Unit>
{
    public async Task<Unit> HandleAsync(
        EditStayComment command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, _) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);
        var thread = await StayAccess.GetThreadAsync(threads, stay, cancellationToken);

        if (thread.Find(command.CommentId) is null)
        {
            throw new NotFoundException();
        }

        thread.Edit(command.CommentId, userId, command.Body, timeProvider.GetUtcNow());

        return Unit.Value;
    }
}
