using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayStatusValidator : IValidator<SetStayStatus>
{
    public IEnumerable<ValidationError> Validate(SetStayStatus command) =>
        StayValidation.Status(command.Status, nameof(SetStayStatus.Status));
}
