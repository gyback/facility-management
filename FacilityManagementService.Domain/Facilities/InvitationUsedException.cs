using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Facilities;

/// <summary>
/// Thrown when an invitation has already been accepted and the user is not a member of its
/// facility. A member gets <see cref="AlreadyFacilityMemberException"/> instead.
/// </summary>
public sealed class InvitationUsedException()
    : DomainRuleException(
        RuleCodes.InvitationUsed,
        "The invitation has already been used.");
