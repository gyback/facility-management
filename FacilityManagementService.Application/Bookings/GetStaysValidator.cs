using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetStaysValidator : IValidator<GetStays>
{
    public IEnumerable<ValidationError> Validate(GetStays query) =>
        StayValidation.Dates(query.From, query.To, nameof(GetStays.From), nameof(GetStays.To), GetStays.MaxNights);
}
