namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// Applies the schema migrations: the work of the <c>migrate</c> operator command, which runs
/// before each deployment and never when the API starts (ADR-0007, ADR-0009).
/// </summary>
public interface IDatabaseMigrator
{
    /// <summary>
    /// Creates the database if it does not exist and applies every pending migration, in order.
    /// Then gives the API's managed identity access to the data, if <c>Database:ApiUser</c> is set.
    /// Safe to repeat.
    /// </summary>
    /// <returns>The names of the migrations applied, oldest first.</returns>
    Task<IReadOnlyList<string>> MigrateAsync(CancellationToken cancellationToken = default);
}
