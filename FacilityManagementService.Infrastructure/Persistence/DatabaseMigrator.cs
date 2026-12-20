using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// Applies <see cref="AppDbContext"/>'s migrations with EF Core's <c>MigrateAsync</c>, which
/// takes a lock in the database so two migrators running at once apply each migration once,
/// and refuses to run if the model has changes missing a migration.
/// </summary>
internal sealed class DatabaseMigrator(AppDbContext context) : IDatabaseMigrator
{
    public async Task<IReadOnlyList<string>> MigrateAsync(CancellationToken cancellationToken = default)
    {
        // Listed before migrating, for the report only; MigrateAsync decides what it applies.
        var pending = (await context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();

        await context.Database.MigrateAsync(cancellationToken);

        return pending;
    }
}
