using FacilityManagementService.IntegrationTests;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Testcontainers.MsSql;

[assembly: AssemblyFixture(typeof(SqlServerFixture))]

namespace FacilityManagementService.IntegrationTests;

/// <summary>
/// One SQL Server container shared by every integration test in the assembly. Tests run
/// against the real engine rather than the in-memory provider or SQLite, so unique
/// indexes, foreign keys and transactions behave as they do in production (ADR-0008).
/// Requires a running Docker daemon.
/// </summary>
public sealed class SqlServerFixture : IAsyncLifetime
{
    // SQL Server 2022 is the closest local stand-in for Azure SQL Database (an evergreen
    // engine, not a fixed version) and the homelab's SQL Server Express (ADR-0008).
    // Pinned to a cumulative update so the engine only changes with a commit.
    private const string Image = "mcr.microsoft.com/mssql/server:2022-CU27-ubuntu-22.04";

    // Express, as on staging, so a migration that needs a higher edition (e.g. an ONLINE
    // index rebuild) fails here rather than on its way to staging. Azure SQL has most
    // higher-edition features, so Express is the stricter of the two targets.
    private readonly MsSqlContainer _container = new MsSqlBuilder(Image)
        .WithEnvironment("MSSQL_PID", "Express")
        .Build();

    public ValueTask InitializeAsync() => new(_container.StartAsync());

    public ValueTask DisposeAsync() => _container.DisposeAsync();

    /// <summary>
    /// A connection string, with the container's credentials, for a database with a unique name
    /// that does not exist yet.
    /// </summary>
    public string CreateConnectionString() =>
        new SqlConnectionStringBuilder(_container.GetConnectionString())
        {
            InitialCatalog = $"test_{Guid.NewGuid():N}",
        }.ConnectionString;

    /// <summary>
    /// Creates an empty database with a unique name and applies <typeparamref name="TContext"/>'s
    /// migrations to it. Call it from a test class's <c>InitializeAsync</c>, which xUnit
    /// runs once per test, so every test gets its own schema and data.
    /// </summary>
    /// <param name="createContext">Creates a context from the options the database is reached with.</param>
    public async Task<TestDatabase<TContext>> CreateDatabaseAsync<TContext>(
        Func<DbContextOptions<TContext>, TContext> createContext,
        CancellationToken cancellationToken = default)
        where TContext : DbContext
    {
        var connectionString = CreateConnectionString();

        var options = new DbContextOptionsBuilder<TContext>()
            .UseSqlServer(connectionString)
            .Options;

        var database = new TestDatabase<TContext>(options, createContext);

        try
        {
            await using var context = database.CreateContext();

            // The same call the migrate operator command makes (DatabaseMigrator): it creates
            // the database if it does not exist and applies every pending migration, never
            // EnsureCreated.
            await context.Database.MigrateAsync(cancellationToken);
        }
        catch
        {
            // xUnit does not dispose a test class whose InitializeAsync throws, so nothing
            // else would drop a database left half-migrated.
            await database.DisposeAsync();
            throw;
        }

        return database;
    }
}
