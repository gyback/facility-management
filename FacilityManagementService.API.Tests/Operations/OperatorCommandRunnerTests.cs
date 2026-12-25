using FacilityManagementService.API.Frontend;
using FacilityManagementService.API.Operations;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Tests.Operations;

/// <summary>
/// The runner's output and exit codes, with the migrator and handlers replaced. The commands
/// themselves run against SQL Server in the integration tests.
/// </summary>
public sealed class OperatorCommandRunnerTests
{
    private readonly StringWriter _output = new();
    private readonly StringWriter _error = new();

    [Fact]
    public async Task Help_prints_the_usage_without_building_a_host()
    {
        var exitCode = await OperatorCommandRunner.RunAsync(["help"], _output, _error, TestContext.Current.CancellationToken);

        Assert.Equal(OperatorCommandRunner.Success, exitCode);
        Assert.Contains("Usage:", _output.ToString());
        Assert.Empty(_error.ToString());
    }

    [Fact]
    public async Task An_invalid_command_line_prints_the_problem_and_the_usage()
    {
        var exitCode = await OperatorCommandRunner.RunAsync(["bootstrap"], _output, _error, TestContext.Current.CancellationToken);

        Assert.Equal(OperatorCommandRunner.InvalidUsage, exitCode);
        Assert.StartsWith("'bootstrap' needs --facility-name.", _error.ToString());
        Assert.Contains("Usage:", _error.ToString());
        Assert.Empty(_output.ToString());
    }

    [Fact]
    public async Task The_real_host_reports_missing_database_settings_without_connecting()
    {
        // Runs RunAsync's own composition root: the API's configuration, which in the test
        // run (Production, no environment variables) has no Database or Frontend section. Only
        // bootstrap needs Frontend, so only Database is reported.
        var exitCode = await OperatorCommandRunner.RunAsync(["migrate"], _output, _error, TestContext.Current.CancellationToken);

        Assert.Equal(OperatorCommandRunner.Failure, exitCode);
        Assert.StartsWith("The configuration is not valid: Database:", _error.ToString());
        Assert.Empty(_output.ToString());
    }

    [Fact]
    public async Task Migrate_lists_the_migrations_applied()
    {
        var services = Services(
            s => s.AddScoped<IDatabaseMigrator>(_ => new FakeMigrator(["20261012102502_InitialBaseline", "20261220122713_AddBootstrapInvitations"])),
            frontendBaseUrl: null);

        var exitCode = await ExecuteAsync(new OperatorCommand.Migrate(), services);

        Assert.Equal(OperatorCommandRunner.Success, exitCode);
        Assert.Equal(
            Lines("Applied 2 migration(s):", "  20261012102502_InitialBaseline", "  20261220122713_AddBootstrapInvitations"),
            _output.ToString());
    }

    [Fact]
    public async Task Migrate_says_when_the_database_is_up_to_date()
    {
        var services = Services(s => s.AddScoped<IDatabaseMigrator>(_ => new FakeMigrator([])));

        var exitCode = await ExecuteAsync(new OperatorCommand.Migrate(), services);

        Assert.Equal(OperatorCommandRunner.Success, exitCode);
        Assert.Equal(Lines("The database is up to date; no migrations were applied."), _output.ToString());
    }

    [Fact]
    public async Task Bootstrap_prints_the_invitation_link()
    {
        var facilityId = FacilityId.New();
        var expiresAt = new DateTimeOffset(2027, 1, 3, 12, 0, 0, TimeSpan.Zero);
        var handler = new FakeHandler<BootstrapFacility, BootstrappedFacility>(command =>
            new BootstrappedFacility(facilityId, command.Name, command.Capacity, "the-token", expiresAt, Reissued: false));
        var services = Services(s => s.AddSingleton<ICommandHandler<BootstrapFacility, BootstrappedFacility>>(handler));

        var exitCode = await ExecuteAsync(new OperatorCommand.Bootstrap("Lake Cabin", 12), services);

        Assert.Equal(OperatorCommandRunner.Success, exitCode);
        Assert.Equal(new BootstrapFacility("Lake Cabin", 12), handler.Received);
        var output = _output.ToString();
        Assert.Contains($"Created the facility 'Lake Cabin' ({facilityId}) with capacity 12.", output);
        Assert.Contains($"{Environment.NewLine}  https://app.example.test/invitations/accept#token=the-token{Environment.NewLine}", output);
        Assert.Contains("It expires at 2027-01-03 12:00:00Z.", output);
        Assert.EndsWith(OperatorCommandRunner.LinkInLogsWarning + Environment.NewLine, output);
    }

    [Fact]
    public async Task Bootstrap_without_a_frontend_base_url_fails_before_it_creates_anything()
    {
        var handler = new FakeHandler<BootstrapFacility, BootstrappedFacility>(_ =>
            throw new InvalidOperationException("The command ran."));
        var services = Services(
            s => s.AddSingleton<ICommandHandler<BootstrapFacility, BootstrappedFacility>>(handler),
            frontendBaseUrl: null);

        var exitCode = await ExecuteAsync(new OperatorCommand.Bootstrap("Lake Cabin", 12), services);

        Assert.Equal(OperatorCommandRunner.Failure, exitCode);
        Assert.Null(handler.Received);
        Assert.Equal(Lines("The configuration is not valid: Frontend:BaseUrl is required."), _error.ToString());
        Assert.Empty(_output.ToString());
    }

    [Fact]
    public async Task Bootstrap_says_when_it_replaced_an_unclaimed_facilitys_invitation()
    {
        var handler = new FakeHandler<BootstrapFacility, BootstrappedFacility>(_ =>
            new BootstrappedFacility(FacilityId.New(), "Lake Cabin", 12, "the-token", DateTimeOffset.UnixEpoch, Reissued: true));
        var services = Services(s => s.AddSingleton<ICommandHandler<BootstrapFacility, BootstrappedFacility>>(handler));

        var exitCode = await ExecuteAsync(new OperatorCommand.Bootstrap("Other", 3), services);

        Assert.Equal(OperatorCommandRunner.Success, exitCode);
        Assert.Contains("from an earlier bootstrap is still unclaimed", _output.ToString());
    }

    [Fact]
    public async Task Grant_and_revoke_run_their_commands()
    {
        var userId = UserId.New();
        var grant = new FakeHandler<GrantFacilityCreation, Unit>(_ => Unit.Value);
        var revoke = new FakeHandler<RevokeFacilityCreation, Unit>(_ => Unit.Value);
        var services = Services(
            s => s
                .AddSingleton<ICommandHandler<GrantFacilityCreation, Unit>>(grant)
                .AddSingleton<ICommandHandler<RevokeFacilityCreation, Unit>>(revoke),
            frontendBaseUrl: null);

        Assert.Equal(OperatorCommandRunner.Success, await ExecuteAsync(new OperatorCommand.GrantFacilityCreation(userId), services));
        Assert.Equal(OperatorCommandRunner.Success, await ExecuteAsync(new OperatorCommand.RevokeFacilityCreation(userId), services));

        Assert.Equal(new GrantFacilityCreation(userId), grant.Received);
        Assert.Equal(new RevokeFacilityCreation(userId), revoke.Received);
        Assert.Equal(
            Lines($"User {userId} may now create facilities.", $"User {userId} may no longer create facilities."),
            _output.ToString());
    }

    public static TheoryData<Exception, string> ExpectedFailures => new()
    {
        { new AlreadyBootstrappedException(), new AlreadyBootstrappedException().Message },
        { new NotFoundException("The user was not found."), "The user was not found." },
        { new ValidationException([ValidationError.Required("Name")]), $"Name: {ValidationError.Required("Name").Message}" },
        { new OptionsValidationException("Database", typeof(object), ["Database:ConnectionString is required."]), "The configuration is not valid: Database:ConnectionString is required." },
        { new ConflictException(null, "concurrency", new InvalidOperationException()), "The data changed while the command ran, for example because another command ran at the same time. Nothing was saved; run the command again." },
    };

    [Theory]
    [MemberData(nameof(ExpectedFailures))]
    public async Task An_expected_failure_prints_its_message_and_fails(Exception exception, string message)
    {
        var handler = new FakeHandler<GrantFacilityCreation, Unit>(_ => throw exception);
        var services = Services(s => s.AddSingleton<ICommandHandler<GrantFacilityCreation, Unit>>(handler));

        var exitCode = await ExecuteAsync(new OperatorCommand.GrantFacilityCreation(UserId.New()), services);

        Assert.Equal(OperatorCommandRunner.Failure, exitCode);
        Assert.Equal(Lines(message), _error.ToString());
        Assert.Empty(_output.ToString());
    }

    [Fact]
    public async Task Bootstrap_validation_errors_name_the_command_line_options()
    {
        var handler = new FakeHandler<BootstrapFacility, BootstrappedFacility>(_ => throw new ValidationException(
        [
            ValidationError.TooLong(nameof(BootstrapFacility.Name), Facility.MaxNameLength),
            ValidationError.OutOfRange(nameof(BootstrapFacility.Capacity), Facility.MinCapacity, Facility.MaxCapacity),
        ]));
        var services = Services(s => s.AddSingleton<ICommandHandler<BootstrapFacility, BootstrappedFacility>>(handler));

        var exitCode = await ExecuteAsync(new OperatorCommand.Bootstrap("Lake Cabin", 0), services);

        Assert.Equal(OperatorCommandRunner.Failure, exitCode);
        Assert.Equal(
            Lines(
                $"--facility-name: {ValidationError.TooLong("Name", Facility.MaxNameLength).Message}",
                $"--capacity: {ValidationError.OutOfRange("Capacity", Facility.MinCapacity, Facility.MaxCapacity).Message}"),
            _error.ToString());
    }

    [Fact]
    public async Task An_unexpected_failure_prints_the_exception_and_fails()
    {
        var services = Services(s => s.AddScoped<IDatabaseMigrator>(_ => new FakeMigrator(null)));

        var exitCode = await ExecuteAsync(new OperatorCommand.Migrate(), services);

        Assert.Equal(OperatorCommandRunner.Failure, exitCode);
        Assert.StartsWith("Migrate failed: System.InvalidOperationException: The server was not found.", _error.ToString());
    }

    private Task<int> ExecuteAsync(OperatorCommand command, IServiceProvider services) =>
        OperatorCommandRunner.ExecuteAsync(command, services, _output, _error, TestContext.Current.CancellationToken);

    private static ServiceProvider Services(
        Action<IServiceCollection> configure,
        string? frontendBaseUrl = "https://app.example.test")
    {
        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Frontend:BaseUrl"] = frontendBaseUrl })
            .Build());
        services.AddFrontendLinks();
        configure(services);
        return services.BuildServiceProvider();
    }

    private static string Lines(params string[] lines) =>
        string.Concat(lines.Select(line => line + Environment.NewLine));

    private sealed class FakeMigrator(IReadOnlyList<string>? applied) : IDatabaseMigrator
    {
        public Task<IReadOnlyList<string>> MigrateAsync(CancellationToken cancellationToken = default) =>
            applied is null
                ? throw new InvalidOperationException("The server was not found.")
                : Task.FromResult(applied);
    }

    private sealed class FakeHandler<TCommand, TResult>(Func<TCommand, TResult> handle) : ICommandHandler<TCommand, TResult>
        where TCommand : ICommand<TResult>
    {
        public TCommand? Received { get; private set; }

        public Task<TResult> HandleAsync(TCommand command, CancellationToken cancellationToken = default)
        {
            Received = command;
            return Task.FromResult(handle(command));
        }
    }
}
