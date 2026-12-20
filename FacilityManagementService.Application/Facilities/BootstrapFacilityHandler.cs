using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Facilities;

internal sealed class BootstrapFacilityHandler(
    IUserRepository users,
    IFacilityRepository facilities,
    IFacilityInvitationRepository invitations,
    TimeProvider timeProvider) : ICommandHandler<BootstrapFacility, BootstrappedFacility>
{
    public async Task<BootstrappedFacility> HandleAsync(
        BootstrapFacility command,
        CancellationToken cancellationToken = default)
    {
        if (await users.AnyAsync(cancellationToken))
        {
            throw new AlreadyBootstrappedException();
        }

        var now = timeProvider.GetUtcNow();
        var unclaimed = await facilities.FindUnclaimedAsync(cancellationToken);

        if (unclaimed is not null)
        {
            foreach (var earlier in await invitations.ListByFacilityAsync(unclaimed.Id, cancellationToken))
            {
                invitations.Remove(earlier);
            }

            var (reissued, reissuedToken) = unclaimed.ReissueBootstrapInvitation(now);
            invitations.Add(reissued);

            return new BootstrappedFacility(
                unclaimed.Id,
                unclaimed.Name,
                unclaimed.Capacity,
                reissuedToken,
                reissued.ExpiresAt,
                Reissued: true);
        }

        var (facility, invitation, token) = Facility.Bootstrap(command.Name, command.Capacity, now);
        facilities.Add(facility);
        invitations.Add(invitation);

        return new BootstrappedFacility(
            facility.Id,
            facility.Name,
            facility.Capacity,
            token,
            invitation.ExpiresAt,
            Reissued: false);
    }
}
