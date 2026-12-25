using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Soft-deletes a stay and its comment thread, and frees its exclusive nights (ADR-0016). Its
/// owner may do so, and so may an administrator of its facility. Deleting it again changes
/// nothing.
/// </summary>
public sealed record DeleteStay(StayId StayId) : ICommand<Unit>;
