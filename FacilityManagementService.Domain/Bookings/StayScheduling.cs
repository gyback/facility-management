namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// The rules between a stay and the other stays at its facility (ADR-0005): exclusivity, the
/// only hard block, and capacity, which only warns.
/// </summary>
/// <remarks>
/// Handlers pass the other stays that overlap the stay's nights, as loaded by the repository.
/// The stay itself, deleted stays and stays at other facilities in that list are ignored.
/// </remarks>
public static class StayScheduling
{
    /// <summary>
    /// Refuses <paramref name="stay"/> if it shares a night with another stay and either of them
    /// is exclusive.
    /// </summary>
    /// <exception cref="ExclusiveStayOverlapsException">They would share nights.</exception>
    public static void EnsureNoExclusiveOverlap(Stay stay, IEnumerable<Stay> otherStays)
    {
        ArgumentNullException.ThrowIfNull(stay);

        if (stay.IsDeleted)
        {
            return;
        }

        var sharedNights = Others(stay, otherStays)
            .Where(other => stay.IsExclusive || other.IsExclusive)
            .SelectMany(other => stay.Nights.Where(other.Covers))
            .Distinct()
            .Order()
            .ToArray();

        if (sharedNights.Length > 0)
        {
            throw new ExclusiveStayOverlapsException(sharedNights);
        }
    }

    /// <summary>
    /// The nights of <paramref name="stay"/> on which the party sizes of every stay add up to
    /// more than <paramref name="capacity"/>, in order. Tentative and confirmed stays both count.
    /// </summary>
    public static IReadOnlyList<DateOnly> NightsOverCapacity(
        Stay stay,
        IEnumerable<Stay> otherStays,
        int capacity)
    {
        ArgumentNullException.ThrowIfNull(stay);

        if (stay.IsDeleted)
        {
            return [];
        }

        var others = Others(stay, otherStays).ToArray();

        return stay.Nights
            .Where(night => stay.PartySize + others.Where(other => other.Covers(night)).Sum(other => other.PartySize) > capacity)
            .ToArray();
    }

    private static IEnumerable<Stay> Others(Stay stay, IEnumerable<Stay> otherStays) =>
        otherStays.Where(other =>
            other.Id != stay.Id &&
            !other.IsDeleted &&
            other.FacilityId == stay.FacilityId &&
            other.Overlaps(stay.Arrival, stay.Departure));
}
