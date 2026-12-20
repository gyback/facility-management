using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// The stay was saved, but on these nights the party sizes of all stays add up to more than
/// the facility's capacity (ADR-0005, ADR-0017).
/// </summary>
/// <param name="Nights">The nights over capacity, in order.</param>
/// <param name="Capacity">The facility's capacity in people.</param>
public sealed record CapacityExceededWarning(IReadOnlyList<DateOnly> Nights, int Capacity) : Warning
{
    public override string Code => WarningCodes.CapacityExceeded;

    public override string Message => $"{Nights.Count} nights exceed the facility's capacity of {Capacity}.";

    /// <summary>
    /// The warnings about <paramref name="stay"/> given the other stays that overlap it: one
    /// <see cref="CapacityExceededWarning"/>, or none when every night fits.
    /// </summary>
    internal static IReadOnlyList<Warning> For(Stay stay, IEnumerable<Stay> otherStays, int capacity)
    {
        var nights = StayScheduling.NightsOverCapacity(stay, otherStays, capacity);
        return nights.Count == 0 ? [] : [new CapacityExceededWarning(nights, capacity)];
    }
}
