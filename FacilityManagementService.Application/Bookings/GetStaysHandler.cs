using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Bookings;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Application.Bookings;

internal sealed class GetStaysHandler(
    ICurrentUser currentUser,
    IReadDbContext dbContext) : IQueryHandler<GetStays, StayCalendar>
{
    public async Task<StayCalendar> HandleAsync(
        GetStays query,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;

        var facility = await dbContext.Facilities
            .Where(facility =>
                facility.Id == query.FacilityId &&
                facility.Members.Any(member => member.UserId == userId))
            .Select(facility => new { facility.Name, facility.Capacity })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException();

        var stays = await dbContext.Stays
            .Where(stay =>
                stay.FacilityId == query.FacilityId &&
                stay.DeletedAt == null &&
                stay.Arrival < query.To &&
                query.From < stay.Departure)
            .Join(
                dbContext.Users,
                stay => stay.OwnerId,
                user => user.Id,
                (stay, user) => new StaySummary(
                    stay.Id,
                    stay.OwnerId,
                    user.DisplayName,
                    stay.Arrival,
                    stay.Departure,
                    stay.PartySize,
                    stay.Status,
                    stay.IsExclusive,
                    stay.Note))
            .ToListAsync(cancellationToken);

        var ordered = stays
            .OrderBy(stay => stay.Arrival)
            .ThenBy(stay => stay.Departure)
            .ThenBy(stay => stay.Id.Value)
            .ToArray();

        var nights = Stay.NightsBetween(query.From, query.To)
            .Select(night => new NightOccupancy(
                night,
                ordered.Where(stay => stay.Arrival <= night && night < stay.Departure).Sum(stay => stay.PartySize)))
            .Where(night => night.People > 0)
            .ToArray();

        return new StayCalendar(query.FacilityId, facility.Name, facility.Capacity, ordered, nights);
    }
}
