using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayPartySizeValidator : IValidator<SetStayPartySize>
{
    public IEnumerable<ValidationError> Validate(SetStayPartySize command) =>
        StayValidation.PartySize(command.PartySize, nameof(SetStayPartySize.PartySize));
}
