using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class CreateStayValidator : IValidator<CreateStay>
{
    public IEnumerable<ValidationError> Validate(CreateStay command) =>
        StayValidation.Dates(command.Arrival, command.Departure, nameof(CreateStay.Arrival), nameof(CreateStay.Departure))
            .Concat(StayValidation.PartySize(command.PartySize, nameof(CreateStay.PartySize)))
            .Concat(StayValidation.Status(command.Status, nameof(CreateStay.Status)))
            .Concat(StayValidation.Note(command.Note, nameof(CreateStay.Note)));
}
