using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Infrastructure.Bookings;

internal sealed class StayRepository(AppDbContext context) : IStayRepository
{
    // Below the default 30-second command timeout, so a lock that is never granted fails with
    // its own error instead of a timeout.
    private const int SchedulingLockTimeoutMilliseconds = 15_000;

    public Task<Stay?> GetAsync(StayId id, CancellationToken cancellationToken = default) =>
        context.Set<Stay>()
            .Include(stay => stay.ExclusiveNights)
            .FirstOrDefaultAsync(stay => stay.Id == id, cancellationToken);

    /// <inheritdoc />
    /// <remarks>
    /// An exclusive application lock owned by the transaction (<c>sp_getapplock</c>), so it is
    /// released when the unit of work commits or rolls back. Reads at READ COMMITTED, with row
    /// versioning on Azure SQL, take no range locks, so without it two requests could both see
    /// no overlap and both commit.
    /// </remarks>
    public async Task LockSchedulingAsync(FacilityId facilityId, CancellationToken cancellationToken = default)
    {
        if (context.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException(
                "The scheduling lock is held until the transaction ends, so it needs a running unit of work.");
        }

        var resource = $"stays:{facilityId.Value}";

        await context.Database.ExecuteSqlAsync(
            $"""
            DECLARE @result int;
            EXEC @result = sp_getapplock
                @Resource = {resource},
                @LockMode = 'Exclusive',
                @LockOwner = 'Transaction',
                @LockTimeout = {SchedulingLockTimeoutMilliseconds};
            IF @result < 0
                THROW 50000, 'Could not lock the facility''s stays for scheduling.', 1;
            """,
            cancellationToken);
    }

    public async Task<IReadOnlyList<Stay>> ListOverlappingAsync(
        FacilityId facilityId,
        DateOnly arrival,
        DateOnly departure,
        CancellationToken cancellationToken = default) =>
        // Without ExclusiveNights: callers only read the other stays' dates, party size and
        // exclusive flag. The stay being changed is loaded with them through GetAsync.
        await context.Set<Stay>()
            .Where(stay =>
                stay.FacilityId == facilityId &&
                stay.DeletedAt == null &&
                stay.Arrival < departure &&
                arrival < stay.Departure)
            .ToListAsync(cancellationToken);

    public void Add(Stay stay) => context.Set<Stay>().Add(stay);
}
