using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetStayHandler(
    ICurrentUser currentUser,
    IReadDbContext dbContext) : IQueryHandler<GetStay, StayDetails>
{
    public async Task<StayDetails> HandleAsync(
        GetStay query,
        CancellationToken cancellationToken = default)
    {
        await StayReadAccess.GetVisibleAsync(dbContext, query.StayId, currentUser.Id, cancellationToken);

        return await dbContext.Stays
            .Where(stay => stay.Id == query.StayId)
            .Join(
                dbContext.Users,
                stay => stay.OwnerId,
                user => user.Id,
                (stay, user) => new StayDetails(
                    stay.Id,
                    stay.FacilityId,
                    stay.OwnerId,
                    user.DisplayName,
                    stay.Arrival,
                    stay.Departure,
                    stay.PartySize,
                    stay.Status,
                    stay.IsExclusive,
                    stay.Note,
                    stay.CreatedAt,
                    stay.DeletedAt,
                    stay.DeletedByUserId))
            .FirstAsync(cancellationToken);
    }
}
