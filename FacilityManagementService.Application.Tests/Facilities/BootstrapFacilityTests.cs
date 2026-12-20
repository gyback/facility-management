using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Tests.Facilities;

public sealed class BootstrapFacilityTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);

    private readonly FakeUserRepository _users = new();
    private readonly FakeFacilityRepository _facilities = new();
    private readonly FakeFacilityInvitationRepository _invitations = new();

    [Fact]
    public async Task Creates_an_unclaimed_facility_and_its_administrator_invitation()
    {
        var result = await CreateHandler(Now).HandleAsync(
            new BootstrapFacility("  Lake Cabin  ", 12),
            TestContext.Current.CancellationToken);

        var facility = Assert.Single(_facilities.All);
        Assert.True(facility.IsUnclaimed);
        Assert.Equal("Lake Cabin", facility.Name);

        var invitation = Assert.Single(_invitations.All);
        Assert.Equal(facility.Id, invitation.FacilityId);
        Assert.Equal(FacilityRole.Administrator, invitation.Role);
        Assert.True(invitation.GrantsFacilityCreation);
        Assert.Equal(FacilityInvitation.HashToken(result.InvitationToken), invitation.TokenHash);

        Assert.Equal(
            new BootstrappedFacility(facility.Id, "Lake Cabin", 12, result.InvitationToken, Now + FacilityInvitation.Validity, Reissued: false),
            result);
    }

    [Fact]
    public async Task Is_refused_once_a_user_exists()
    {
        _users.Add(User.Register("Alice", "mock", "alice"));

        await Assert.ThrowsAsync<AlreadyBootstrappedException>(() => CreateHandler(Now).HandleAsync(
            new BootstrapFacility("Lake Cabin", 12),
            TestContext.Current.CancellationToken));

        Assert.Empty(_facilities.All);
        Assert.Empty(_invitations.All);
    }

    [Fact]
    public async Task Replaces_the_invitation_of_an_earlier_bootstrap_that_is_still_unclaimed()
    {
        var first = await CreateHandler(Now).HandleAsync(
            new BootstrapFacility("Lake Cabin", 12),
            TestContext.Current.CancellationToken);
        var later = Now.AddDays(20);

        var second = await CreateHandler(later).HandleAsync(
            new BootstrapFacility("Another Name", 3),
            TestContext.Current.CancellationToken);

        var facility = Assert.Single(_facilities.All);
        Assert.Equal("Lake Cabin", facility.Name);
        Assert.Equal(12, facility.Capacity);

        var invitation = Assert.Single(_invitations.All);
        Assert.Equal(FacilityInvitation.HashToken(second.InvitationToken), invitation.TokenHash);
        Assert.NotEqual(first.InvitationToken, second.InvitationToken);

        Assert.Equal(
            new BootstrappedFacility(facility.Id, "Lake Cabin", 12, second.InvitationToken, later + FacilityInvitation.Validity, Reissued: true),
            second);
    }

    [Fact]
    public async Task Accepting_the_invitation_registers_the_first_user_as_administrator_who_may_create_facilities()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var bootstrapped = await CreateHandler(Now).HandleAsync(new BootstrapFacility("Lake Cabin", 12), cancellationToken);
        var acceptHandler = new AcceptInvitationHandler(
            new FakeCurrentUser(provider: "mock", subject: "alice", displayName: "Alice"),
            _invitations,
            _facilities,
            _users,
            new ManualTimeProvider(Now.AddHours(1)));

        var accepted = await acceptHandler.HandleAsync(
            new AcceptInvitation(bootstrapped.InvitationToken),
            cancellationToken);

        var user = Assert.Single(_users.All);
        Assert.Equal(user.Id, accepted.UserId);
        Assert.True(user.CanCreateFacilities);
        Assert.Equal(FacilityRole.Administrator, accepted.Role);
        Assert.Equal(FacilityRole.Administrator, Assert.Single(_facilities.All).FindRole(user.Id));
    }

    [Fact]
    public void Validator_checks_the_name_and_capacity()
    {
        var validator = new BootstrapFacilityValidator();

        ValidationAssertions.Equal(
            [
                ValidationError.Required(nameof(BootstrapFacility.Name)),
                ValidationError.OutOfRange(nameof(BootstrapFacility.Capacity), Facility.MinCapacity, Facility.MaxCapacity),
            ],
            validator.Validate(new BootstrapFacility("   ", 0)));

        ValidationAssertions.Equal(
            [ValidationError.TooLong(nameof(BootstrapFacility.Name), Facility.MaxNameLength)],
            validator.Validate(new BootstrapFacility(new string('a', Facility.MaxNameLength + 1), 10)));

        Assert.Empty(validator.Validate(new BootstrapFacility("Lake Cabin", 10)));
    }

    private BootstrapFacilityHandler CreateHandler(DateTimeOffset now) =>
        new(_users, _facilities, _invitations, new ManualTimeProvider(now));
}
