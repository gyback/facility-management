using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Users;

/// <summary>
/// Operator command: stops <paramref name="UserId"/> from creating facilities (ADR-0015).
/// Facilities they already created are not affected. Run only from the operator command line,
/// never through the API. Revoking it again does nothing.
/// </summary>
public sealed record RevokeFacilityCreation(UserId UserId) : ICommand<Unit>;
