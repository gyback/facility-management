using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Replaces a stay's note, or clears it with <see langword="null"/> or blank text. Only its
/// owner may do so.
/// </summary>
public sealed record SetStayNote(StayId StayId, string? Note) : ICommand<Unit>;
