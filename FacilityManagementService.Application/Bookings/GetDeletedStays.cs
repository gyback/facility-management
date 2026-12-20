using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Lists a facility's deleted stays, most recently deleted first, so its moderators can find
/// them and read their threads (ADR-0016). Only an administrator of the facility may do so.
/// </summary>
public sealed record GetDeletedStays(FacilityId FacilityId) : IQuery<IReadOnlyList<DeletedStaySummary>>;

/// <summary>
/// A deleted stay, and who deleted it.
/// </summary>
public sealed record DeletedStaySummary(
    StayId Id,
    UserId OwnerId,
    string OwnerDisplayName,
    DateOnly Arrival,
    DateOnly Departure,
    DateTimeOffset DeletedAt,
    UserId DeletedByUserId,
    string DeletedByDisplayName);
