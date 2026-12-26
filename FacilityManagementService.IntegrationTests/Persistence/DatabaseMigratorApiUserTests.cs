using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.IntegrationTests.Persistence;

/// <summary>
/// The access <see cref="DatabaseMigrator"/> gives the API's managed identity. SQL Server in a
/// container has no users of <c>TYPE = E</c>, so creating one only works on Azure SQL. A SQL login
/// whose SID is the client id stands in for the identity.
/// </summary>
public sealed class DatabaseMigratorApiUserTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    private const string Password = "Api_user_pw_1";

    private readonly Guid _clientId = Guid.NewGuid();

    // Has a bracket, so it only works if it is quoted.
    private readonly string _name = $"id]api-{Guid.NewGuid():N}";

    private TestDatabase<AppDbContext> _database = null!;

    private string QuotedName => $"[{_name.Replace("]", "]]")}]";

    public async ValueTask InitializeAsync()
    {
        _database = await sqlServer.CreateDatabaseAsync<AppDbContext>(options => new AppDbContext(options));
        await ExecuteAsync(
            $"CREATE LOGIN {QuotedName} WITH PASSWORD = '{Password}', SID = 0x{Convert.ToHexString(_clientId.ToByteArray())}; " +
            $"CREATE USER {QuotedName} FOR LOGIN {QuotedName};");
    }

    public async ValueTask DisposeAsync()
    {
        SqlConnection.ClearAllPools();
        await ExecuteAsync($"DROP LOGIN {QuotedName};");
        await _database.DisposeAsync();
    }

    [Fact]
    public async Task The_api_user_can_read_and_write_data_but_not_change_the_schema()
    {
        await MigrateAsync(_clientId);
        // As in every later deployment.
        await MigrateAsync(_clientId);

        await using var connection = await ConnectAsApiAsync();
        await ExecuteAsync(connection, "SELECT COUNT(*) FROM Users; DELETE FROM Users;");
        await Assert.ThrowsAsync<SqlException>(() => ExecuteAsync(connection, "CREATE TABLE Forbidden (Id int);"));
        await Assert.ThrowsAsync<SqlException>(() => ExecuteAsync(connection, "DROP TABLE Users;"));
    }

    [Fact]
    public async Task A_user_of_another_identity_is_replaced_and_kept_if_that_fails()
    {
        var exception = await Assert.ThrowsAsync<SqlException>(() => MigrateAsync(Guid.NewGuid()));

        // The container's answer to TYPE = E: the old user was dropped and the new one was tried.
        Assert.Contains("Incorrect syntax near 'type'", exception.Message, StringComparison.OrdinalIgnoreCase);
        await using var connection = await ConnectAsApiAsync();
    }

    private async Task MigrateAsync(Guid clientId)
    {
        await using var context = _database.CreateContext();
        var options = new DatabaseOptions { ApiUser = new DatabaseApiUserOptions { Name = _name, ClientId = clientId } };
        await new DatabaseMigrator(context, Options.Create(options)).MigrateAsync(TestContext.Current.CancellationToken);
    }

    private async Task<SqlConnection> ConnectAsApiAsync()
    {
        await using var context = _database.CreateContext();
        var connection = new SqlConnection(new SqlConnectionStringBuilder(context.Database.GetConnectionString())
        {
            UserID = _name,
            Password = Password,
        }.ConnectionString);
        await connection.OpenAsync(TestContext.Current.CancellationToken);
        return connection;
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var context = _database.CreateContext();
        await context.Database.ExecuteSqlRawAsync(sql);
    }

    private static async Task ExecuteAsync(SqlConnection connection, string sql)
    {
        await using var command = new SqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync(TestContext.Current.CancellationToken);
    }
}
