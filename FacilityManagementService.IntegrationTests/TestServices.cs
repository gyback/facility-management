using FacilityManagementService.Application;
using FacilityManagementService.Infrastructure;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace FacilityManagementService.IntegrationTests;

/// <summary>
/// The Application and Infrastructure services, as the API registers them, configured for a
/// test database.
/// </summary>
public static class TestServices
{
    /// <summary>
    /// Builds the services for the database <paramref name="connectionString"/> names, from
    /// <see cref="Settings"/>.
    /// </summary>
    public static ServiceProvider Build(string connectionString)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(Settings(connectionString))
            .Build();

        return new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddLogging()
            .AddApplication()
            .AddInfrastructure()
            .BuildServiceProvider(new ServiceProviderOptions { ValidateOnBuild = true, ValidateScopes = true });
    }

    /// <summary>
    /// The <c>Database</c> and <c>CommandResults</c> settings for the database
    /// <paramref name="connectionString"/> names. The credentials are moved out of the connection
    /// string into the <c>Database</c> settings, as configuration supplies them outside tests.
    /// </summary>
    public static Dictionary<string, string?> Settings(string connectionString)
    {
        var connection = new SqlConnectionStringBuilder(connectionString);
        var user = connection.UserID;
        var password = connection.Password;
        connection.Remove("User ID");
        connection.Remove("Password");

        return new Dictionary<string, string?>
        {
            ["Database:ConnectionString"] = connection.ConnectionString,
            ["Database:Authentication"] = "Password",
            ["Database:User"] = user,
            ["Database:Password"] = password,
            ["CommandResults:CurrentKeyId"] = "test",
            ["CommandResults:Keys:test"] = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=",
        };
    }
}
