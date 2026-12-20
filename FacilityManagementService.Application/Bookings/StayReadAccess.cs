using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// Scopes the booking queries to what the caller may see (ADR-0015, ADR-0016), with the same
/// rule as <see cref="StayAccess"/> on the command side.
/// </summary>
internal static class StayReadAccess
{
    /// <summary>The caller's role in the facility, or <see langword="null"/> if they are not a member.</summary>
    public static Task<FacilityRole?> FindRoleAsync(
        IReadDbContext dbContext,
        FacilityId facilityId,
        UserId userId,
        CancellationToken cancellationToken) =>
        dbContext.Facilities
            .Where(facility => facility.Id == facilityId)
            .SelectMany(facility => facility.Members)
            .Where(member => member.UserId == userId)
            .Select(member => (FacilityRole?)member.Role)
            .FirstOrDefaultAsync(cancellationToken);

    /// <summary>
    /// The stay's thread and whether the caller moderates it, if the caller may see the stay: a
    /// member of its facility, and an administrator if it is deleted.
    /// </summary>
    /// <exception cref="NotFoundException">The caller may not see the stay.</exception>
    public static async Task<VisibleStay> GetVisibleAsync(
        IReadDbContext dbContext,
        StayId stayId,
        UserId userId,
        CancellationToken cancellationToken)
    {
        var stay = await dbContext.Stays
            .Where(existing => existing.Id == stayId)
            .Select(existing => new { existing.FacilityId, existing.CommentThreadId, existing.DeletedAt })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException();

        var role = await FindRoleAsync(dbContext, stay.FacilityId, userId, cancellationToken);
        var isAdministrator = role == FacilityRole.Administrator;

        if (role is null || (stay.DeletedAt is not null && !isAdministrator))
        {
            throw new NotFoundException();
        }

        return new VisibleStay(stay.FacilityId, stay.CommentThreadId, isAdministrator);
    }

    /// <summary>Like <see cref="GetVisibleAsync"/>, and refuses a caller who does not moderate the stay's thread.</summary>
    /// <exception cref="ForbiddenException">The caller is not an administrator of the stay's facility.</exception>
    public static async Task<VisibleStay> GetModeratedAsync(
        IReadDbContext dbContext,
        StayId stayId,
        UserId userId,
        CancellationToken cancellationToken)
    {
        var stay = await GetVisibleAsync(dbContext, stayId, userId, cancellationToken);

        if (!stay.IsModerator)
        {
            throw new ForbiddenException("Only a facility administrator may moderate a stay's comments.");
        }

        return stay;
    }

    public sealed record VisibleStay(FacilityId FacilityId, CommentThreadId CommentThreadId, bool IsModerator);
}
