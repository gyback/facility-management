using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Every version of a comment in a stay's thread, newest first (ADR-0016). Any member may read
/// the history of a comment that is not deleted; a deleted one is refused with
/// <c>comment-deleted</c>.
/// </summary>
public sealed record GetStayCommentVersions(StayId StayId, CommentId CommentId)
    : IQuery<IReadOnlyList<CommentVersion>>;
