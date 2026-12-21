using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayExclusiveHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays) : ICommandHandler<SetStayExclusive, Unit>
{
    public async Task<Unit> HandleAsync(
        SetStayExclusive command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, _) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);

        stay.SetExclusive(userId, command.IsExclusive);

        if (stay.IsExclusive)
        {
            await stays.LockSchedulingAsync(stay.FacilityId, cancellationToken);
            var overlapping = await stays.ListOverlappingAsync(
                stay.FacilityId,
                stay.Arrival,
                stay.Departure,
                cancellationToken);
            StayScheduling.EnsureNoExclusiveOverlap(stay, overlapping);
        }

        return Unit.Value;
    }
}
