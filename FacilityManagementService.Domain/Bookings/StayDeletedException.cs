using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// Thrown when a deleted stay is changed (ADR-0016).
/// </summary>
public sealed class StayDeletedException()
    : DomainRuleException(
        RuleCodes.StayDeleted,
        "The stay is deleted and cannot be changed.");
