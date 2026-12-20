using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// One night of an exclusive <see cref="Stay"/>, materialised so that a unique key on
/// <c>(FacilityId, Night)</c> keeps two exclusive stays off the same night even under a race
/// (ADR-0005). Identified by those values rather than an id of its own (ADR-0018).
/// </summary>
/// <remarks>
/// The rows only enforce the rule; the stay's own dates are the record. They exist while the
/// stay is exclusive and not deleted, and are removed when it is deleted (ADR-0016).
/// </remarks>
public sealed class ExclusiveNight
{
    internal ExclusiveNight(StayId stayId, FacilityId facilityId, DateOnly night)
    {
        StayId = stayId;
        FacilityId = facilityId;
        Night = night;
    }

    // For EF Core.
    private ExclusiveNight()
    {
    }

    public StayId StayId { get; private init; }

    public FacilityId FacilityId { get; private init; }

    public DateOnly Night { get; private init; }
}
