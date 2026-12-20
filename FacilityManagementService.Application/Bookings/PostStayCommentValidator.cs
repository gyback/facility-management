using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Bookings;

internal sealed class PostStayCommentValidator : IValidator<PostStayComment>
{
    public IEnumerable<ValidationError> Validate(PostStayComment command) =>
        StayValidation.CommentBody(command.Body, nameof(PostStayComment.Body));
}
