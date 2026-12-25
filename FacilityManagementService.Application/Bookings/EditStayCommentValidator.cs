using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class EditStayCommentValidator : IValidator<EditStayComment>
{
    public IEnumerable<ValidationError> Validate(EditStayComment command) =>
        StayValidation.CommentBody(command.Body, nameof(EditStayComment.Body));
}
