using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// The first step of every stay command (ADR-0015): load the stay and its facility, and refuse
/// with <see cref="NotFoundException"/> what the caller may not see.
/// </summary>
/// <remarks>
/// A caller sees a stay only if they are a member of its facility. A deleted stay disappears
/// from members' views, but its facility's administrators, its moderators, still see it
/// (ADR-0016). What the caller may then do is checked by the domain.
/// </remarks>
internal static class StayAccess
{
    public static async Task<(Stay Stay, Facility Facility)> GetVisibleAsync(
        IStayRepository stays,
        IFacilityRepository facilities,
        StayId stayId,
        UserId userId,
        CancellationToken cancellationToken)
    {
        var stay = await stays.GetAsync(stayId, cancellationToken) ?? throw new NotFoundException();
        var facility = await facilities.GetAsync(stay.FacilityId, cancellationToken);
        var role = facility?.FindRole(userId);

        if (facility is null || role is null || (stay.IsDeleted && role != FacilityRole.Administrator))
        {
            throw new NotFoundException();
        }

        return (stay, facility);
    }

    /// <summary>The stay's comment thread, which always exists (ADR-0013).</summary>
    public static async Task<CommentThread> GetThreadAsync(
        ICommentThreadRepository threads,
        Stay stay,
        CancellationToken cancellationToken) =>
        await threads.GetAsync(stay.CommentThreadId, cancellationToken)
        ?? throw new InvalidOperationException("The stay's comment thread does not exist.");

    /// <summary>Whether <paramref name="userId"/> moderates the stay's thread: an administrator of its facility (ADR-0016).</summary>
    public static bool IsModerator(Facility facility, UserId userId) =>
        facility.FindRole(userId) == FacilityRole.Administrator;
}
