using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

internal sealed class RescheduleStayHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays) : ICommandHandler<RescheduleStay, Outcome<Unit>>
{
    public async Task<Outcome<Unit>> HandleAsync(
        RescheduleStay command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, facility) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);

        stay.Reschedule(userId, command.Arrival, command.Departure);

        await stays.LockSchedulingAsync(stay.FacilityId, cancellationToken);
        var overlapping = await stays.ListOverlappingAsync(
            stay.FacilityId,
            stay.Arrival,
            stay.Departure,
            cancellationToken);
        StayScheduling.EnsureNoExclusiveOverlap(stay, overlapping);

        return new Outcome<Unit>(Unit.Value, CapacityExceededWarning.For(stay, overlapping, facility.Capacity));
    }
}
