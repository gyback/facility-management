using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// Thrown when a stay would share a night with another stay and either of them is exclusive,
/// the only hard block between stays (ADR-0005).
/// </summary>
public sealed class ExclusiveStayOverlapsException : DomainRuleException
{
    /// <param name="nights">The nights the stays would share, in order.</param>
    public ExclusiveStayOverlapsException(IReadOnlyList<DateOnly> nights)
        : base(
            RuleCodes.ExclusiveStayOverlaps,
            $"The stay would share {(nights.Count == 1 ? "1 night" : $"{nights.Count} nights")} with another stay, and one of them is exclusive.",
            new Dictionary<string, object?> { ["nights"] = nights })
    {
        Nights = nights;
    }

    /// <summary>The nights the stays would share, in order.</summary>
    public IReadOnlyList<DateOnly> Nights { get; }
}
