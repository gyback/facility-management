using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Posts a comment in a stay's thread (ADR-0013). Any member of the stay's facility may do so.
/// </summary>
public sealed record PostStayComment(StayId StayId, string Body) : ICommand<CommentId>;
