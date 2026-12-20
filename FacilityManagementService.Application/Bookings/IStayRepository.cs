using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Persistence of <see cref="Stay"/> aggregates for command handlers (ADR-0014). Always loads a
/// stay with its exclusive nights, and never calls <c>SaveChanges</c>. There is no
/// <c>Remove</c>: a stay is soft-deleted, never removed (ADR-0016).
/// </summary>
public interface IStayRepository
{
    /// <summary>The stay, deleted or not; <see langword="null"/> if it does not exist.</summary>
    Task<Stay?> GetAsync(StayId id, CancellationToken cancellationToken = default);

    /// <summary>
    /// Every stay at <paramref name="facilityId"/> that is not deleted and has a night from
    /// <paramref name="arrival"/> up to, but not including, <paramref name="departure"/>: the
    /// stays to check exclusivity and capacity against (ADR-0005).
    /// </summary>
    Task<IReadOnlyList<Stay>> ListOverlappingAsync(
        FacilityId facilityId,
        DateOnly arrival,
        DateOnly departure,
        CancellationToken cancellationToken = default);

    void Add(Stay stay);
}
