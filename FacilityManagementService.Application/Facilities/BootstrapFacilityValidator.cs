using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Facilities;

internal sealed class BootstrapFacilityValidator : IValidator<BootstrapFacility>
{
    public IEnumerable<ValidationError> Validate(BootstrapFacility command)
    {
        if (string.IsNullOrWhiteSpace(command.Name))
        {
            yield return ValidationError.Required(nameof(BootstrapFacility.Name));
        }
        else if (command.Name.Trim().Length > Facility.MaxNameLength)
        {
            yield return ValidationError.TooLong(nameof(BootstrapFacility.Name), Facility.MaxNameLength);
        }

        if (command.Capacity is < Facility.MinCapacity or > Facility.MaxCapacity)
        {
            yield return ValidationError.OutOfRange(
                nameof(BootstrapFacility.Capacity),
                Facility.MinCapacity,
                Facility.MaxCapacity);
        }
    }
}
