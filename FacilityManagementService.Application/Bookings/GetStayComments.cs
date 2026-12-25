using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// The comments in a stay's thread as members see them: posted order, deleted ones as
/// placeholders (ADR-0016).
/// </summary>
public sealed record GetStayComments(StayId StayId) : IQuery<IReadOnlyList<CommentView>>;
