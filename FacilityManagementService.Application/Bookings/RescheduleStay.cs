using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Moves a stay to new dates. Only its owner may do so. Refused and warned about like
/// <see cref="CreateStay"/>.
/// </summary>
public sealed record RescheduleStay(StayId StayId, DateOnly Arrival, DateOnly Departure)
    : ICommand<Outcome<Unit>>;
