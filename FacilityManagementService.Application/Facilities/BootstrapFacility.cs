using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Facilities;

/// <summary>
/// Operator command: creates the first facility before any user exists and issues its
/// administrator invitation, which also grants the capability to create facilities
/// (ADR-0015). Run only from the operator command line, never through the API.
/// </summary>
/// <remarks>
/// Refused with <see cref="AlreadyBootstrappedException"/> once any user exists. If an earlier
/// bootstrap's facility is still unclaimed, for example because its invitation expired or was
/// lost, no new facility is created: that facility gets a new invitation, its earlier
/// invitations are revoked, and <see cref="Name"/> and <see cref="Capacity"/> are ignored.
/// </remarks>
public sealed record BootstrapFacility(string Name, int Capacity) : ICommand<BootstrappedFacility>;

/// <summary>
/// The facility <see cref="BootstrapFacility"/> created or found, and its new invitation.
/// </summary>
/// <param name="FacilityId">The facility's id.</param>
/// <param name="Name">The facility's name.</param>
/// <param name="Capacity">The facility's capacity.</param>
/// <param name="InvitationToken">The secret invitation token, shown only this once.</param>
/// <param name="ExpiresAt">When the invitation expires.</param>
/// <param name="Reissued">
/// Whether an earlier bootstrap's unclaimed facility got a new invitation instead of a new
/// facility being created.
/// </param>
public sealed record BootstrappedFacility(
    FacilityId FacilityId,
    string Name,
    int Capacity,
    string InvitationToken,
    DateTimeOffset ExpiresAt,
    bool Reissued);
