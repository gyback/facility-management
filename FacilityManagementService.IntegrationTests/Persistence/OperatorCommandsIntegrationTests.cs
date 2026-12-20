using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;
using FacilityManagementService.Infrastructure.Identity;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FacilityManagementService.IntegrationTests.Persistence;

/// <summary>
/// The work behind the operator commands (ADR-0009, ADR-0015) against a database that does not
/// exist until <see cref="IDatabaseMigrator"/> creates it, through the same services and
/// decorators the operator command line resolves.
/// </summary>
public sealed class OperatorCommandsIntegrationTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    private string _connectionString = null!;
    private ServiceProvider _services = null!;

    public ValueTask InitializeAsync()
    {
        _connectionString = sqlServer.CreateConnectionString();
        _services = TestServices.Build(_connectionString);
        return ValueTask.CompletedTask;
    }

    public async ValueTask DisposeAsync()
    {
        await using (var context = CreateContext())
        {
            await context.Database.EnsureDeletedAsync();
        }

        await _services.DisposeAsync();
    }

    [Fact]
    public async Task Migrate_creates_the_database_applies_every_migration_and_then_has_nothing_to_do()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        var applied = await MigrateAsync(cancellationToken);

        await using var context = CreateContext();
        var database = context.Database;
        Assert.Equal(database.GetMigrations(), applied);
        Assert.Equal(database.GetMigrations(), await database.GetAppliedMigrationsAsync(cancellationToken));
        Assert.Empty(await MigrateAsync(cancellationToken));
    }

    [Fact]
    public async Task The_bootstrapped_user_administers_the_first_facility_and_creates_facilities_until_revoked()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await MigrateAsync(cancellationToken);

        var bootstrapped = await SendAsync<BootstrapFacility, BootstrappedFacility>(
            new BootstrapFacility("Lake Cabin", 12), cancellationToken);

        var alice = new ExternalIdentity("mock", "alice", "Alice");
        var accepted = await SendAsync<AcceptInvitation, AcceptedInvitation>(
            new AcceptInvitation(bootstrapped.InvitationToken), cancellationToken, alice, userId: null);

        Assert.Equal(bootstrapped.FacilityId, accepted.FacilityId);
        Assert.Equal(FacilityRole.Administrator, accepted.Role);

        await using (var context = CreateContext())
        {
            var user = await context.Set<User>().SingleAsync(cancellationToken);
            Assert.Equal(accepted.UserId, user.Id);
            Assert.True(user.CanCreateFacilities);
        }

        await SendAsync<CreateFacility, FacilityId>(new CreateFacility("Forest Cabin", 4), cancellationToken, alice, accepted.UserId);

        await Assert.ThrowsAsync<AlreadyBootstrappedException>(() =>
            SendAsync<BootstrapFacility, BootstrappedFacility>(new BootstrapFacility("Lake Cabin", 12), cancellationToken));

        await SendAsync<RevokeFacilityCreation, Unit>(new RevokeFacilityCreation(accepted.UserId), cancellationToken);
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            SendAsync<CreateFacility, FacilityId>(new CreateFacility("Beach House", 6), cancellationToken, alice, accepted.UserId));

        await SendAsync<GrantFacilityCreation, Unit>(new GrantFacilityCreation(accepted.UserId), cancellationToken);
        await SendAsync<CreateFacility, FacilityId>(new CreateFacility("Beach House", 6), cancellationToken, alice, accepted.UserId);

        await using (var context = CreateContext())
        {
            Assert.Equal(3, await context.Set<Facility>().CountAsync(cancellationToken));
        }
    }

    [Fact]
    public async Task Bootstrapping_again_before_the_invitation_is_accepted_replaces_the_invitation()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await MigrateAsync(cancellationToken);

        var first = await SendAsync<BootstrapFacility, BootstrappedFacility>(
            new BootstrapFacility("Lake Cabin", 12), cancellationToken);
        var second = await SendAsync<BootstrapFacility, BootstrappedFacility>(
            new BootstrapFacility("Ignored", 3), cancellationToken);

        Assert.True(second.Reissued);
        Assert.Equal(first.FacilityId, second.FacilityId);

        await using (var context = CreateContext())
        {
            Assert.Equal(1, await context.Set<Facility>().CountAsync(cancellationToken));
            var invitation = await context.Set<FacilityInvitation>().SingleAsync(cancellationToken);
            Assert.Equal(FacilityInvitation.HashToken(second.InvitationToken), invitation.TokenHash);
        }

        var bob = new ExternalIdentity("mock", "bob", "Bob");
        await Assert.ThrowsAsync<NotFoundException>(() => SendAsync<AcceptInvitation, AcceptedInvitation>(
            new AcceptInvitation(first.InvitationToken), cancellationToken, bob, userId: null));
    }

    [Fact]
    public async Task Grant_and_revoke_throw_not_found_for_an_unknown_user()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await MigrateAsync(cancellationToken);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            SendAsync<GrantFacilityCreation, Unit>(new GrantFacilityCreation(UserId.New()), cancellationToken));
        await Assert.ThrowsAsync<NotFoundException>(() =>
            SendAsync<RevokeFacilityCreation, Unit>(new RevokeFacilityCreation(UserId.New()), cancellationToken));
    }

    private async Task<IReadOnlyList<string>> MigrateAsync(CancellationToken cancellationToken)
    {
        await using var scope = _services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IDatabaseMigrator>().MigrateAsync(cancellationToken);
    }

    /// <summary>
    /// Sends <paramref name="command"/> in its own scope, as one operator command or request
    /// would, signed in as <paramref name="identity"/> if given.
    /// </summary>
    private async Task<TResult> SendAsync<TCommand, TResult>(
        TCommand command,
        CancellationToken cancellationToken,
        ExternalIdentity? identity = null,
        UserId? userId = null)
        where TCommand : ICommand<TResult>
    {
        await using var scope = _services.CreateAsyncScope();

        if (identity is not null)
        {
            scope.ServiceProvider.GetRequiredService<CurrentUser>().Set(identity, userId);
        }

        return await scope.ServiceProvider.GetRequiredService<ICommandHandler<TCommand, TResult>>()
            .HandleAsync(command, cancellationToken);
    }

    /// <summary>A context of its own, outside the services, to arrange and assert with.</summary>
    private AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(_connectionString).Options);
}
