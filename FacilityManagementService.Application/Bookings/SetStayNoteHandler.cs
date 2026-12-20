using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayNoteHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays) : ICommandHandler<SetStayNote, Unit>
{
    public async Task<Unit> HandleAsync(
        SetStayNote command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var (stay, _) = await StayAccess.GetVisibleAsync(stays, facilities, command.StayId, userId, cancellationToken);

        stay.SetNote(userId, command.Note);

        return Unit.Value;
    }
}
