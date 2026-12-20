using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayStatusHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays) : ICommandHandler<SetStayStatus, Unit>
{
    public async Task<Unit> HandleAsync(
        SetStayStatus command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, _) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);

        stay.SetStatus(userId, command.Status);

        return Unit.Value;
    }
}
