using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class RescheduleStayValidator : IValidator<RescheduleStay>
{
    public IEnumerable<ValidationError> Validate(RescheduleStay command) =>
        StayValidation.Dates(
            command.Arrival,
            command.Departure,
            nameof(RescheduleStay.Arrival),
            nameof(RescheduleStay.Departure));
}
