using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Replaces the body of a comment in a stay's thread, keeping every earlier version
/// (ADR-0016). Only its author may do so.
/// </summary>
public sealed record EditStayComment(StayId StayId, CommentId CommentId, string Body) : ICommand<Unit>;
