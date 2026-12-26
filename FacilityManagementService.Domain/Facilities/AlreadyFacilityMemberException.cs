using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Facilities;

/// <summary>
/// Thrown when a user is already a member of the facility they are being added to.
/// </summary>
public sealed class AlreadyFacilityMemberException : DomainRuleException
{
    /// <param name="facilityId">The facility the user already belongs to.</param>
    public AlreadyFacilityMemberException(FacilityId facilityId)
        : base(
            RuleCodes.AlreadyFacilityMember,
            "The user is already a member of this facility.",
            new Dictionary<string, object?> { ["facilityId"] = facilityId.Value })
    {
        FacilityId = facilityId;
    }

    /// <summary>The facility the user already belongs to.</summary>
    public FacilityId FacilityId { get; }
}
