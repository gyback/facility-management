using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Users;

/// <summary>
/// Operator command: allows <paramref name="UserId"/> to create facilities (ADR-0015). Run
/// only from the operator command line, never through the API. Granting it again does nothing.
/// </summary>
public sealed record GrantFacilityCreation(UserId UserId) : ICommand<Unit>;
