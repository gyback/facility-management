namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// How certain a <see cref="Stay"/> is (ADR-0005). Both count towards a night's occupancy.
/// </summary>
public enum StayStatus
{
    /// <summary>An early plan, shown so others can plan around it.</summary>
    Tentative,

    /// <summary>A settled plan.</summary>
    Confirmed,
}
