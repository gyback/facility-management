using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Infrastructure.Bookings;

internal sealed class StayRepository(AppDbContext context) : IStayRepository
{
    public Task<Stay?> GetAsync(StayId id, CancellationToken cancellationToken = default) =>
        context.Set<Stay>()
            .Include(stay => stay.ExclusiveNights)
            .FirstOrDefaultAsync(stay => stay.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Stay>> ListOverlappingAsync(
        FacilityId facilityId,
        DateOnly arrival,
        DateOnly departure,
        CancellationToken cancellationToken = default) =>
        await context.Set<Stay>()
            .Include(stay => stay.ExclusiveNights)
            .Where(stay =>
                stay.FacilityId == facilityId &&
                stay.DeletedAt == null &&
                stay.Arrival < departure &&
                arrival < stay.Departure)
            .ToListAsync(cancellationToken);

    public void Add(Stay stay) => context.Set<Stay>().Add(stay);
}
