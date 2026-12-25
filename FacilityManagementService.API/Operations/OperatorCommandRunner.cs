using FacilityManagementService.API.Frontend;
using FacilityManagementService.Application;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Application.Validation;
using FacilityManagementService.Infrastructure;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Operations;

/// <summary>
/// Runs an operator command in a host with the API's configuration, Application and
/// Infrastructure, but without the HTTP pipeline (ADR-0007, ADR-0009, ADR-0015).
/// </summary>
internal static class OperatorCommandRunner
{
    public const int Success = 0;
    public const int Failure = 1;
    public const int InvalidUsage = 2;

    /// <summary>
    /// Printed after the bootstrap link: standard output is collected by container and job log
    /// sinks such as Log Analytics, where the link stays readable for the retention period
    /// (#11, ADR-0015).
    /// </summary>
    internal const string LinkInLogsWarning =
        "Warning: this link is written to standard output, so any log collector (for example a " +
        "Container Apps job's Log Analytics workspace) keeps a copy. Accept the invitation straight away; " +
        "until it is accepted, anyone who can read those logs can claim the facility. If it may have " +
        "leaked, run bootstrap again to revoke it and print a new one.";

    /// <summary>
    /// Parses <paramref name="args"/>, builds the host and runs the command.
    /// </summary>
    /// <returns>The process exit code.</returns>
    public static async Task<int> RunAsync(
        string[] args,
        TextWriter output,
        TextWriter error,
        CancellationToken cancellationToken = default)
    {
        OperatorCommand command;

        try
        {
            command = OperatorCommandLine.Parse(args);
        }
        catch (OperatorUsageException exception)
        {
            await error.WriteLineAsync(exception.Message);
            await error.WriteLineAsync();
            await error.WriteLineAsync(OperatorCommandLine.Usage);
            return InvalidUsage;
        }

        if (command is OperatorCommand.Help)
        {
            await output.WriteLineAsync(OperatorCommandLine.Usage);
            return Success;
        }

        WebApplication app;

        try
        {
            // The same configuration sources and environment as the API, but none of the
            // command line, which holds the operator command rather than host settings.
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            builder.Services.AddApplication();
            builder.Services.AddInfrastructure();
            builder.Services.AddFrontendLinks();

            // EF Core logs every SQL statement at Information; the outcome is what matters here.
            builder.Logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);

            app = builder.Build();
        }
        catch (Exception exception)
        {
            await error.WriteLineAsync($"The host could not be built: {exception}");
            return Failure;
        }

        await using (app)
        {
            return await ExecuteAsync(command, app.Services, output, error, cancellationToken);
        }
    }

    /// <summary>
    /// Runs <paramref name="command"/> with services from <paramref name="services"/>.
    /// </summary>
    /// <returns>The process exit code.</returns>
    internal static async Task<int> ExecuteAsync(
        OperatorCommand command,
        IServiceProvider services,
        TextWriter output,
        TextWriter error,
        CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var provider = scope.ServiceProvider;

        try
        {
            switch (command)
            {
                case OperatorCommand.Migrate:
                    await MigrateAsync(provider, output, cancellationToken);
                    break;

                case OperatorCommand.Bootstrap bootstrap:
                    await BootstrapAsync(provider, bootstrap, output, cancellationToken);
                    break;

                case OperatorCommand.GrantFacilityCreation grant:
                    await provider.GetRequiredService<ICommandHandler<GrantFacilityCreation, Unit>>()
                        .HandleAsync(new GrantFacilityCreation(grant.UserId), cancellationToken);
                    await output.WriteLineAsync($"User {grant.UserId} may now create facilities.");
                    break;

                case OperatorCommand.RevokeFacilityCreation revoke:
                    await provider.GetRequiredService<ICommandHandler<RevokeFacilityCreation, Unit>>()
                        .HandleAsync(new RevokeFacilityCreation(revoke.UserId), cancellationToken);
                    await output.WriteLineAsync($"User {revoke.UserId} may no longer create facilities.");
                    break;

                default:
                    throw new InvalidOperationException($"Unhandled operator command {command.GetType().Name}.");
            }

            return Success;
        }
        catch (OptionsValidationException exception)
        {
            await error.WriteLineAsync($"The configuration is not valid: {string.Join(" ", exception.Failures)}");
            return Failure;
        }
        catch (ValidationException exception)
        {
            foreach (var validationError in exception.Errors)
            {
                await error.WriteLineAsync($"{OptionFor(command, validationError.PropertyName)}: {validationError.Message}");
            }

            return Failure;
        }
        catch (Exception exception) when (exception is AlreadyBootstrappedException or NotFoundException)
        {
            await error.WriteLineAsync(exception.Message);
            return Failure;
        }
        catch (ConflictException)
        {
            await error.WriteLineAsync(
                "The data changed while the command ran, for example because another command ran at the same time. " +
                "Nothing was saved; run the command again.");
            return Failure;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            await error.WriteLineAsync("Cancelled.");
            return Failure;
        }
        catch (Exception exception)
        {
            await error.WriteLineAsync($"{command.GetType().Name} failed: {exception}");
            return Failure;
        }
    }

    /// <summary>
    /// The command-line option the operator typed for an Application command's property, so a
    /// validation error names <c>--facility-name</c> rather than <c>Name</c>; otherwise the
    /// property name.
    /// </summary>
    private static string OptionFor(OperatorCommand command, string propertyName) =>
        (command, propertyName) switch
        {
            (OperatorCommand.Bootstrap, nameof(BootstrapFacility.Name)) => OperatorCommandLine.FacilityNameOption,
            (OperatorCommand.Bootstrap, nameof(BootstrapFacility.Capacity)) => OperatorCommandLine.CapacityOption,
            _ => propertyName,
        };

    private static async Task MigrateAsync(
        IServiceProvider provider,
        TextWriter output,
        CancellationToken cancellationToken)
    {
        var applied = await provider.GetRequiredService<IDatabaseMigrator>().MigrateAsync(cancellationToken);

        if (applied.Count == 0)
        {
            await output.WriteLineAsync("The database is up to date; no migrations were applied.");
            return;
        }

        await output.WriteLineAsync($"Applied {applied.Count} migration(s):");

        foreach (var migration in applied)
        {
            await output.WriteLineAsync($"  {migration}");
        }
    }

    private static async Task BootstrapAsync(
        IServiceProvider provider,
        OperatorCommand.Bootstrap bootstrap,
        TextWriter output,
        CancellationToken cancellationToken)
    {
        // Before the command, so an invalid Frontend section fails while nothing is saved: the
        // token in the link cannot be shown again.
        var links = provider.GetRequiredService<FrontendLinks>();

        var result = await provider.GetRequiredService<ICommandHandler<BootstrapFacility, BootstrappedFacility>>()
            .HandleAsync(new BootstrapFacility(bootstrap.FacilityName, bootstrap.Capacity), cancellationToken);

        await output.WriteLineAsync(result.Reissued
            ? $"The facility '{result.Name}' ({result.FacilityId}) from an earlier bootstrap is still unclaimed. " +
              "Its earlier invitations are revoked and it has a new one; the name and capacity given were not used."
            : $"Created the facility '{result.Name}' ({result.FacilityId}) with capacity {result.Capacity}.");
        await output.WriteLineAsync();
        await output.WriteLineAsync("Administrator invitation link (not stored, so it cannot be shown again):");
        await output.WriteLineAsync($"  {links.AcceptInvitation(result.InvitationToken)}");
        await output.WriteLineAsync();
        await output.WriteLineAsync($"It expires at {result.ExpiresAt:u}. Open the link and sign in to accept it.");
        await output.WriteLineAsync("Whoever accepts it becomes the administrator and may create facilities.");
        await output.WriteLineAsync();
        await output.WriteLineAsync(LinkInLogsWarning);
    }
}
