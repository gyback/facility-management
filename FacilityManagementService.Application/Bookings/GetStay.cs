using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Reads one stay, scoped to facilities where the caller is a member. A deleted stay is found
/// only by an administrator of its facility (ADR-0016).
/// </summary>
public sealed record GetStay(StayId StayId) : IQuery<StayDetails>;

/// <summary>
/// A stay's details.
/// </summary>
/// <param name="DeletedAt">When it was deleted; only administrators see deleted stays.</param>
public sealed record StayDetails(
    StayId Id,
    FacilityId FacilityId,
    UserId OwnerId,
    string OwnerDisplayName,
    DateOnly Arrival,
    DateOnly Departure,
    int PartySize,
    StayStatus Status,
    bool IsExclusive,
    string? Note,
    DateTimeOffset CreatedAt,
    DateTimeOffset? DeletedAt,
    UserId? DeletedByUserId);
