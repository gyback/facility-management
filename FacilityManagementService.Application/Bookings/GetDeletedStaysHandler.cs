using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetDeletedStaysHandler(
    ICurrentUser currentUser,
    IReadDbContext dbContext) : IQueryHandler<GetDeletedStays, IReadOnlyList<DeletedStaySummary>>
{
    public async Task<IReadOnlyList<DeletedStaySummary>> HandleAsync(
        GetDeletedStays query,
        CancellationToken cancellationToken = default)
    {
        var role = await StayReadAccess.FindRoleAsync(dbContext, query.FacilityId, currentUser.Id, cancellationToken)
            ?? throw new NotFoundException();

        if (role != FacilityRole.Administrator)
        {
            throw new ForbiddenException("Only a facility administrator may list deleted stays.");
        }

        var stays = await dbContext.Stays
            .Where(stay => stay.FacilityId == query.FacilityId && stay.DeletedAt != null)
            .Join(
                dbContext.Users,
                stay => stay.OwnerId,
                user => user.Id,
                (stay, owner) => new
                {
                    stay.Id,
                    stay.OwnerId,
                    OwnerDisplayName = owner.DisplayName,
                    stay.Arrival,
                    stay.Departure,
                    stay.DeletedAt,
                    stay.DeletedByUserId,
                })
            .ToListAsync(cancellationToken);

        var deleterIds = stays.Select(stay => stay.DeletedByUserId!.Value).Distinct().ToList();
        var deleterNames = await dbContext.Users
            .Where(user => deleterIds.Contains(user.Id))
            .ToDictionaryAsync(user => user.Id, user => user.DisplayName, cancellationToken);

        return stays
            .Select(stay => new DeletedStaySummary(
                stay.Id,
                stay.OwnerId,
                stay.OwnerDisplayName,
                stay.Arrival,
                stay.Departure,
                stay.DeletedAt!.Value,
                stay.DeletedByUserId!.Value,
                deleterNames[stay.DeletedByUserId!.Value]))
            .OrderByDescending(stay => stay.DeletedAt)
            .ThenBy(stay => stay.Id.Value)
            .ToArray();
    }
}
