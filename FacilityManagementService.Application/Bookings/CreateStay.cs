using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Books a stay at a facility for the caller, with a new comment thread (ADR-0005, ADR-0013).
/// Any member of the facility may do so.
/// </summary>
/// <remarks>
/// Refused with <c>exclusive-stay-overlaps</c> if it shares a night with another stay and either
/// is exclusive. Warns with <see cref="CapacityExceededWarning"/> when nights go over the
/// facility's capacity; the stay is saved anyway.
/// </remarks>
/// <param name="Arrival">The day of arrival, the first night.</param>
/// <param name="Departure">The day of departure, the day after the last night.</param>
public sealed record CreateStay(
    FacilityId FacilityId,
    DateOnly Arrival,
    DateOnly Departure,
    int PartySize,
    StayStatus Status,
    bool IsExclusive,
    string? Note) : ICommand<Outcome<StayId>>;
