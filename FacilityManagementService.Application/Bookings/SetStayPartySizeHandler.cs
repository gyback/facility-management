using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayPartySizeHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays) : ICommandHandler<SetStayPartySize, Outcome<Unit>>
{
    public async Task<Outcome<Unit>> HandleAsync(
        SetStayPartySize command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, facility) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);

        stay.SetPartySize(userId, command.PartySize);

        var overlapping = await stays.ListOverlappingAsync(
            stay.FacilityId,
            stay.Arrival,
            stay.Departure,
            cancellationToken);

        return new Outcome<Unit>(Unit.Value, CapacityExceededWarning.For(stay, overlapping, facility.Capacity));
    }
}
