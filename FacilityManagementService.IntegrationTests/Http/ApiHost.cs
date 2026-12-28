using System.Net.Http.Headers;
using FacilityManagementService.API.Tests.Http.Authentication;
using FacilityManagementService.Domain.Users;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace FacilityManagementService.IntegrationTests.Http;

/// <summary>
/// The real API, as <c>Program</c> composes it in Production, in memory and over its own
/// migrated database in the SQL Server container. Requests go through the whole pipeline:
/// JWT bearer authentication (tokens from <see cref="TestTokens"/>, validated in-process),
/// the identity lookup, idempotency keys, the command decorators and the unit of work.
/// Dispose it to stop the host and drop the database.
/// </summary>
internal sealed class ApiHost : IAsyncDisposable
{
    private readonly WebApplicationFactory<Program> _factory;

    private ApiHost(TestDatabase<AppDbContext> database, WebApplicationFactory<Program> factory)
    {
        Database = database;
        _factory = factory;
    }

    public IServiceProvider Services => _factory.Services;

    /// <summary>The API's database. Arrange and assert through it with separate contexts.</summary>
    public TestDatabase<AppDbContext> Database { get; }

    /// <summary>
    /// Creates a database and starts the API over it. Call it from a test class's
    /// <c>InitializeAsync</c>, so every test gets its own database and host.
    /// <paramref name="settings"/> are added to the API's configuration.
    /// </summary>
    public static async Task<ApiHost> StartAsync(
        SqlServerFixture sqlServer,
        CancellationToken cancellationToken = default,
        IReadOnlyDictionary<string, string?>? settings = null)
    {
        var database = await sqlServer.CreateDatabaseAsync<AppDbContext>(options => new(options), cancellationToken);
        WebApplicationFactory<Program>? factory = null;

        try
        {
            string connectionString;
            await using (var context = database.CreateContext())
            {
                connectionString = context.Database.GetConnectionString()!;
            }

            factory = new WebApplicationFactory<Program>()
                .WithWebHostBuilder(host => Configure(host, connectionString, settings));

            // Starts the host, so a failed start-up, such as invalid settings, fails here.
            _ = factory.Server;

            return new ApiHost(database, factory);
        }
        catch
        {
            // xUnit does not dispose a test class whose InitializeAsync throws.
            if (factory is not null)
            {
                await factory.DisposeAsync();
            }

            await database.DisposeAsync();
            throw;
        }
    }

    /// <summary>
    /// Registers a user linked to <see cref="TestTokens.RegisteredSubject"/>, the subject of
    /// the tokens <see cref="CreateClient"/> sends, and lets them create facilities.
    /// </summary>
    public async Task<User> SeedRegisteredUserAsync(CancellationToken cancellationToken = default)
    {
        var user = User.Register(TestTokens.DisplayName, TestTokens.Provider, TestTokens.RegisteredSubject);
        user.GrantFacilityCreation();

        await using var context = Database.CreateContext();
        context.Set<User>().Add(user);
        await context.SaveChangesAsync(cancellationToken);

        return user;
    }

    /// <summary>
    /// Creates a client that sends <paramref name="token"/>, by default a token for
    /// <see cref="TestTokens.RegisteredSubject"/> issued now, so it does not expire during a long
    /// test run as the process-wide <see cref="TestTokens.RegisteredUserToken"/> would.
    /// </summary>
    public HttpClient CreateClient(string? token = null)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", token ?? TestTokens.Issue());
        return client;
    }

    public async ValueTask DisposeAsync()
    {
        try
        {
            await _factory.DisposeAsync();
        }
        finally
        {
            await Database.DisposeAsync();
        }
    }

    private static void Configure(
        IWebHostBuilder host,
        string connectionString,
        IReadOnlyDictionary<string, string?>? settings)
    {
        host.UseEnvironment(Environments.Production);

        foreach (var (key, value) in TestServices.Settings(connectionString).Concat(settings ?? new Dictionary<string, string?>()))
        {
            host.UseSetting(key, value);
        }

        host.UseSetting("Authentication:Authority", TestTokens.Authority)
            .UseSetting("Authentication:Audience", TestTokens.Audience)
            .UseSetting("Authentication:Provider", TestTokens.Provider)
            .UseSetting("Authentication:SubjectClaim", TestTokens.SubjectClaim)
            .UseSetting("Frontend:BaseUrl", "https://app.example.test")
            .UseDefaultServiceProvider(options =>
            {
                options.ValidateOnBuild = true;
                options.ValidateScopes = true;
            })
            .ConfigureTestServices(services => services.PostConfigure<JwtBearerOptions>(
                JwtBearerDefaults.AuthenticationScheme,
                TestTokens.ConfigureJwtBearer));
    }
}
