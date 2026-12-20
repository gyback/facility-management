using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class SetStayNoteValidator : IValidator<SetStayNote>
{
    public IEnumerable<ValidationError> Validate(SetStayNote command) =>
        StayValidation.Note(command.Note, nameof(SetStayNote.Note));
}
