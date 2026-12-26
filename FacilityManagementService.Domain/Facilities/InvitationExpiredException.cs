using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Facilities;

/// <summary>
/// Thrown when an invitation that nobody has accepted has expired.
/// </summary>
public sealed class InvitationExpiredException()
    : DomainRuleException(
        RuleCodes.InvitationExpired,
        "The invitation has expired.");
