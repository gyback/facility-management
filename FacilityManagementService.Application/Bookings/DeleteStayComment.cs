using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Soft-deletes a comment in a stay's thread, leaving a placeholder (ADR-0016). Its author may
/// do so, and so may an administrator of the stay's facility, the thread's moderators. Deleting
/// it again changes nothing.
/// </summary>
public sealed record DeleteStayComment(StayId StayId, CommentId CommentId) : ICommand<Unit>;
