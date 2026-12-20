using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Makes a stay exclusive or not (ADR-0005). Only its owner may do so. Making it exclusive is
/// refused with <c>exclusive-stay-overlaps</c> while another stay shares any of its nights.
/// </summary>
public sealed record SetStayExclusive(StayId StayId, bool IsExclusive) : ICommand<Unit>;
