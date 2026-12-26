using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Infrastructure.Facilities;
using FacilityManagementService.Infrastructure.Identity;
using FacilityManagementService.Infrastructure.Persistence;
using FacilityManagementService.Infrastructure.Users;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.Infrastructure.Tests;

public sealed class DependencyInjectionTests
{
    private static readonly Dictionary<string, string?> ValidSettings = new()
    {
        ["Database:ConnectionString"] = "Server=localhost,1433;Database=FacilityManagement",
        ["Database:Authentication"] = "Password",
        ["Database:User"] = "sa",
        ["Database:Password"] = "secret",
        ["CommandResults:CurrentKeyId"] = "test",
        ["CommandResults:Keys:test"] = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=",
    };

    [Fact]
    public void AddInfrastructure_builds_a_valid_container()
    {
        using var provider = BuildProvider(ValidSettings);
        using var scope = provider.CreateScope();

        Assert.IsType<UnitOfWork>(scope.ServiceProvider.GetRequiredService<IUnitOfWork>());
        Assert.IsType<IdempotencyContext>(scope.ServiceProvider.GetRequiredService<IdempotencyContext>());
        Assert.IsType<IdempotencyKeyLookup>(scope.ServiceProvider.GetRequiredService<IIdempotencyKeyLookup>());
        Assert.IsType<ReadDbContext>(scope.ServiceProvider.GetRequiredService<IReadDbContext>());
        Assert.IsType<UserRepository>(scope.ServiceProvider.GetRequiredService<IUserRepository>());
        Assert.IsType<FacilityRepository>(scope.ServiceProvider.GetRequiredService<IFacilityRepository>());
        Assert.IsType<FacilityInvitationRepository>(
            scope.ServiceProvider.GetRequiredService<IFacilityInvitationRepository>());
        var currentUser = scope.ServiceProvider.GetRequiredService<CurrentUser>();
        Assert.Same(currentUser, scope.ServiceProvider.GetRequiredService<ICurrentUser>());
        Assert.IsType<UserIdentityLookup>(scope.ServiceProvider.GetRequiredService<IUserIdentityLookup>());
        Assert.Same(TimeProvider.System, provider.GetRequiredService<TimeProvider>());
    }

    [Fact]
    public void The_context_connects_with_the_configured_credentials()
    {
        using var provider = BuildProvider(ValidSettings);
        using var scope = provider.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var connection = new SqlConnectionStringBuilder(context.Database.GetConnectionString());
        Assert.Equal("localhost,1433", connection.DataSource);
        Assert.Equal("FacilityManagement", connection.InitialCatalog);
        Assert.Equal("sa", connection.UserID);
        Assert.Equal("secret", connection.Password);
    }

    [Fact]
    public void The_context_connects_with_the_configured_managed_identity()
    {
        const string clientId = "6f0c2a35-52f5-4a3e-9f0e-0d9b1a7c4e21";
        var settings = new Dictionary<string, string?>(ValidSettings)
        {
            ["Database:Authentication"] = "ManagedIdentity",
            ["Database:ClientId"] = clientId,
        };
        settings.Remove("Database:User");
        settings.Remove("Database:Password");
        using var provider = BuildProvider(settings);
        using var scope = provider.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var connection = new SqlConnectionStringBuilder(context.Database.GetConnectionString());
        Assert.Equal(SqlAuthenticationMethod.ActiveDirectoryManagedIdentity, connection.Authentication);
        Assert.Equal(clientId, connection.UserID);
    }

    [Fact]
    public void The_context_retries_transient_failures()
    {
        using var provider = BuildProvider(ValidSettings);
        using var scope = provider.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.IsType<SqlServerRetryingExecutionStrategy>(context.Database.CreateExecutionStrategy());
    }

    [Fact]
    public void Invalid_database_settings_fail_on_start()
    {
        using var provider = BuildProvider(new Dictionary<string, string?>
        {
            ["Database:ConnectionString"] = "Server=localhost;User ID=sa",
            ["CommandResults:CurrentKeyId"] = "test",
            ["CommandResults:Keys:test"] = ValidSettings["CommandResults:Keys:test"],
        });

        // What the host runs on start, because AddInfrastructure registers ValidateOnStart.
        var exception = Assert.Throws<OptionsValidationException>(() =>
            provider.GetRequiredService<IStartupValidator>().Validate());

        Assert.Equal(typeof(DatabaseOptions), exception.OptionsType);
        Assert.Collection(
            exception.Failures,
            failure => Assert.StartsWith("Database:ConnectionString must not set 'User ID'", failure),
            failure => Assert.StartsWith("Database:Authentication is required", failure));
    }

    [Fact]
    public void Missing_command_result_keys_fail_on_start()
    {
        var settings = new Dictionary<string, string?>(ValidSettings);
        settings.Remove("CommandResults:CurrentKeyId");
        settings.Remove("CommandResults:Keys:test");
        using var provider = BuildProvider(settings);

        var exception = Assert.Throws<OptionsValidationException>(() =>
            provider.GetRequiredService<IStartupValidator>().Validate());

        Assert.Equal(typeof(CommandResultProtectionOptions), exception.OptionsType);
        Assert.Equal(["CommandResults:CurrentKeyId is required."], exception.Failures);
    }

    [Fact]
    public void The_command_result_protector_is_a_singleton()
    {
        using var provider = BuildProvider(ValidSettings);

        Assert.Same(
            provider.GetRequiredService<CommandResultProtector>(),
            provider.GetRequiredService<CommandResultProtector>());
    }

    private static ServiceProvider BuildProvider(Dictionary<string, string?> settings)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();

        return new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddInfrastructure()
            .BuildServiceProvider(new ServiceProviderOptions
            {
                ValidateOnBuild = true,
                ValidateScopes = true,
            });
    }
}
