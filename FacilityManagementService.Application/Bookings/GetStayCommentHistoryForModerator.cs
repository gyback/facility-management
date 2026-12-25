using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Everything in a stay's thread, deleted comments and every version included, and who deleted
/// what (ADR-0016). Only an administrator of the stay's facility may read it, also for a deleted
/// stay.
/// </summary>
public sealed record GetStayCommentHistoryForModerator(StayId StayId) : IQuery<ModeratedCommentThread>;
