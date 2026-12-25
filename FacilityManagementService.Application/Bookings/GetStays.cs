using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// The calendar of a facility: every stay that is not deleted and has a night from
/// <paramref name="From"/> up to, but not including, <paramref name="To"/>, and how many people
/// each of those nights has (ADR-0005). Scoped to facilities where the caller is a member.
/// </summary>
/// <param name="From">The first night shown.</param>
/// <param name="To">The day after the last night shown, at most <see cref="MaxNights"/> nights later.</param>
public sealed record GetStays(FacilityId FacilityId, DateOnly From, DateOnly To) : IQuery<StayCalendar>
{
    /// <summary>The most nights one calendar query may cover.</summary>
    public const int MaxNights = 366;
}

/// <summary>
/// The stays in a range of nights, with the facility's name, its capacity and each night's occupancy, so
/// overlaps and nights over capacity can be shown (ADR-0005).
/// </summary>
/// <param name="Stays">The stays in order of arrival.</param>
/// <param name="Nights">Every night in the range that has at least one person, in order.</param>
public sealed record StayCalendar(
    FacilityId FacilityId,
    string FacilityName,
    int Capacity,
    IReadOnlyList<StaySummary> Stays,
    IReadOnlyList<NightOccupancy> Nights);

/// <summary>
/// A stay on the calendar.
/// </summary>
public sealed record StaySummary(
    StayId Id,
    UserId OwnerId,
    string OwnerDisplayName,
    DateOnly Arrival,
    DateOnly Departure,
    int PartySize,
    StayStatus Status,
    bool IsExclusive,
    string? Note);

/// <summary>
/// How many people the stays on <paramref name="Night"/> bring, tentative ones included.
/// </summary>
public sealed record NightOccupancy(DateOnly Night, int People);
