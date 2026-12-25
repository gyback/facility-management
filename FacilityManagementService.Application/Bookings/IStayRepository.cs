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
    /// Serialises changes to the nights of <paramref name="facilityId"/> until the unit of work
    /// commits, waiting for any other unit of work that holds it (ADR-0005). Call it before
    /// <see cref="ListOverlappingAsync"/> whenever the result decides an exclusivity check, so a
    /// concurrent booking cannot slip in between the check and the commit. The unique key on
    /// exclusive nights only catches two exclusive stays; this also covers an exclusive stay
    /// against a non-exclusive one.
    /// </summary>
    Task LockSchedulingAsync(FacilityId facilityId, CancellationToken cancellationToken = default);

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
