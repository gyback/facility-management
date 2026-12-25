using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Bookings;

internal sealed class DeleteStayHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays,
    ICommentThreadRepository threads,
    TimeProvider timeProvider) : ICommandHandler<DeleteStay, Unit>
{
    public async Task<Unit> HandleAsync(
        DeleteStay command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var stay = await stays.GetAsync(command.StayId, cancellationToken) ?? throw new NotFoundException();
        var facility = await facilities.GetAsync(stay.FacilityId, cancellationToken);
        var role = facility?.FindRole(userId);

        // Unlike other stay commands, the owner still reaches their own deleted stay here, so a
        // repeated DELETE succeeds and changes nothing instead of answering 404.
        if (role is null || (stay.IsDeleted && stay.OwnerId != userId && role != FacilityRole.Administrator))
        {
            throw new NotFoundException();
        }

        if (stay.IsDeleted)
        {
            return Unit.Value;
        }

        var now = timeProvider.GetUtcNow();
        stay.Delete(userId, asAdministrator: role == FacilityRole.Administrator, now);

        var thread = await StayAccess.GetThreadAsync(threads, stay, cancellationToken);
        thread.Delete(userId, now);

        return Unit.Value;
    }
}
