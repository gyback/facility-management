using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Changes how many people a stay brings. Only its owner may do so. Warns with
/// <see cref="CapacityExceededWarning"/> when nights go over the facility's capacity.
/// </summary>
public sealed record SetStayPartySize(StayId StayId, int PartySize) : ICommand<Outcome<Unit>>;
