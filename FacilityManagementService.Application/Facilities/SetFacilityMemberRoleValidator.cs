using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Facilities;

internal sealed class SetFacilityMemberRoleValidator : IValidator<SetFacilityMemberRole>
{
    public IEnumerable<ValidationError> Validate(SetFacilityMemberRole command)
    {
        if (!Enum.IsDefined(command.Role))
        {
            yield return ValidationError.UnknownValue(nameof(SetFacilityMemberRole.Role));
        }
    }
}
