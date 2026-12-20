namespace FacilityManagementService.Application.Facilities;

/// <summary>
/// Thrown by <see cref="BootstrapFacility"/> once any user exists: the first user has already
/// joined, so further users are invited through the API (ADR-0015).
/// </summary>
public sealed class AlreadyBootstrappedException()
    : Exception("A user already exists, so the bootstrap is no longer needed. Invite new users from a facility instead.");
