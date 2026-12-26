using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// Applies <see cref="AppDbContext"/>'s migrations with EF Core's <c>MigrateAsync</c>, which
/// takes a lock in the database so two migrators running at once apply each migration once,
/// and refuses to run if the model has changes missing a migration. Then gives the API's
/// managed identity access, if <see cref="DatabaseOptions.ApiUser"/> is set.
/// </summary>
internal sealed class DatabaseMigrator(AppDbContext context, IOptions<DatabaseOptions> options) : IDatabaseMigrator
{
    public async Task<IReadOnlyList<string>> MigrateAsync(CancellationToken cancellationToken = default)
    {
        // Listed before migrating, for the report only; MigrateAsync decides what it applies.
        var pending = (await context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();

        await context.Database.MigrateAsync(cancellationToken);

        if (options.Value.ApiUser is { Name: { } name, ClientId: { } clientId })
        {
            await GrantAccessAsync(name, clientId, cancellationToken);
        }

        return pending;
    }

    /// <summary>
    /// Makes sure the identity has a database user that can read and write data but not change the
    /// schema. This is not a migration, because only Azure SQL has such users (ADR-0007).
    /// </summary>
    /// <remarks>
    /// The user is created from the client id, which is its SID, because <c>FROM EXTERNAL
    /// PROVIDER</c> would need permission to read the Entra directory. A user with another SID
    /// belongs to a deleted identity of the same name, and is replaced.
    /// </remarks>
    private Task GrantAccessAsync(string name, Guid clientId, CancellationToken cancellationToken) =>
        context.Database.ExecuteSqlAsync(
            $"""
            SET XACT_ABORT ON;
            BEGIN TRANSACTION;

            DECLARE @name sysname = {name};
            DECLARE @sid varbinary(16) = CONVERT(varbinary(16), {clientId});
            DECLARE @user nvarchar(258) = QUOTENAME(@name);
            DECLARE @sql nvarchar(max);

            IF EXISTS (SELECT 1 FROM sys.database_principals WHERE name = @name AND sid <> @sid)
            BEGIN
                SET @sql = N'DROP USER ' + @user;
                EXEC sp_executesql @sql;
            END;

            IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = @name)
            BEGIN
                SET @sql = N'CREATE USER ' + @user + N' WITH SID = ' + CONVERT(nvarchar(34), @sid, 1) + N', TYPE = E';
                EXEC sp_executesql @sql;
            END;

            SET @sql = N'ALTER ROLE db_datareader ADD MEMBER ' + @user + N'; ALTER ROLE db_datawriter ADD MEMBER ' + @user;
            EXEC sp_executesql @sql;

            COMMIT;
            """,
            cancellationToken);
}
