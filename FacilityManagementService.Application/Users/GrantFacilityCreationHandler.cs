using FacilityManagementService.Application.Messaging;

namespace FacilityManagementService.Application.Users;

internal sealed class GrantFacilityCreationHandler(IUserRepository users)
    : ICommandHandler<GrantFacilityCreation, Unit>
{
    public async Task<Unit> HandleAsync(
        GrantFacilityCreation command,
        CancellationToken cancellationToken = default)
    {
        var user = await users.GetAsync(command.UserId, cancellationToken)
            ?? throw new NotFoundException("The user was not found.");

        user.GrantFacilityCreation();

        return Unit.Value;
    }
}
