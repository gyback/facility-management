using FacilityManagementService.Application.Messaging;

namespace FacilityManagementService.Application.Users;

internal sealed class RevokeFacilityCreationHandler(IUserRepository users)
    : ICommandHandler<RevokeFacilityCreation, Unit>
{
    public async Task<Unit> HandleAsync(
        RevokeFacilityCreation command,
        CancellationToken cancellationToken = default)
    {
        var user = await users.GetAsync(command.UserId, cancellationToken)
            ?? throw new NotFoundException("The user was not found.");

        user.RevokeFacilityCreation();

        return Unit.Value;
    }
}
