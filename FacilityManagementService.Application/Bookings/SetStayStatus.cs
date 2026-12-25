using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Marks a stay tentative or confirmed (ADR-0005). Only its owner may do so.
/// </summary>
public sealed record SetStayStatus(StayId StayId, StayStatus Status) : ICommand<Unit>;
