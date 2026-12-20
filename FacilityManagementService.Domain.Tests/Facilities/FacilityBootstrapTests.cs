using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Tests.Facilities;

public sealed class FacilityBootstrapTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Bootstrap_creates_an_unclaimed_facility_and_an_administrator_invitation_that_grants_facility_creation()
    {
        var (facility, invitation, token) = Facility.Bootstrap("  Lake Cabin  ", 12, Now);

        Assert.Equal("Lake Cabin", facility.Name);
        Assert.Equal(12, facility.Capacity);
        Assert.Empty(facility.Members);
        Assert.True(facility.IsUnclaimed);

        Assert.Equal(facility.Id, invitation.FacilityId);
        Assert.Equal(FacilityRole.Administrator, invitation.Role);
        Assert.Null(invitation.CreatedByUserId);
        Assert.True(invitation.GrantsFacilityCreation);
        Assert.Equal(FacilityInvitation.HashToken(token), invitation.TokenHash);
        Assert.Equal(Now + FacilityInvitation.Validity, invitation.ExpiresAt);
        Assert.True(invitation.IsPending(Now));
    }

    [Fact]
    public void Bootstrap_validates_the_name_and_capacity_like_any_facility()
    {
        Assert.Throws<ArgumentException>(() => Facility.Bootstrap("  ", 12, Now));
        Assert.Throws<ArgumentOutOfRangeException>(() => Facility.Bootstrap("Lake Cabin", 0, Now));
    }

    [Fact]
    public void Accepting_the_bootstrap_invitation_makes_the_user_administrator_and_grants_facility_creation()
    {
        var (facility, invitation, _) = Facility.Bootstrap("Lake Cabin", 12, Now);
        var user = User.Register("Alice", "mock", "alice");

        invitation.Accept(facility, user, Now.AddMinutes(1));

        Assert.Equal(FacilityRole.Administrator, facility.FindRole(user.Id));
        Assert.False(facility.IsUnclaimed);
        Assert.True(user.CanCreateFacilities);
        Assert.Equal(user.Id, invitation.AcceptedByUserId);
    }

    [Fact]
    public void Accepting_an_administrators_invitation_does_not_grant_facility_creation()
    {
        var (facility, bootstrapInvitation, _) = Facility.Bootstrap("Lake Cabin", 12, Now);
        var admin = User.Register("Alice", "mock", "alice");
        bootstrapInvitation.Accept(facility, admin, Now);

        var (invitation, _) = facility.CreateInvitation(admin.Id, FacilityRole.Administrator, Now);
        var invitee = User.Register("Bob", "mock", "bob");
        invitation.Accept(facility, invitee, Now.AddMinutes(1));

        Assert.False(invitation.GrantsFacilityCreation);
        Assert.Equal(admin.Id, invitation.CreatedByUserId);
        Assert.Equal(FacilityRole.Administrator, facility.FindRole(invitee.Id));
        Assert.False(invitee.CanCreateFacilities);
    }

    [Fact]
    public void An_unclaimed_facility_can_get_a_new_bootstrap_invitation()
    {
        var (facility, first, _) = Facility.Bootstrap("Lake Cabin", 12, Now);
        var later = Now.AddDays(20);

        var (reissued, token) = facility.ReissueBootstrapInvitation(later);

        Assert.NotEqual(first.Id, reissued.Id);
        Assert.Equal(facility.Id, reissued.FacilityId);
        Assert.Equal(FacilityRole.Administrator, reissued.Role);
        Assert.Null(reissued.CreatedByUserId);
        Assert.True(reissued.GrantsFacilityCreation);
        Assert.Equal(FacilityInvitation.HashToken(token), reissued.TokenHash);
        Assert.True(reissued.IsPending(later));
    }

    [Fact]
    public void A_claimed_facility_cannot_get_a_bootstrap_invitation()
    {
        var (facility, invitation, _) = Facility.Bootstrap("Lake Cabin", 12, Now);
        invitation.Accept(facility, User.Register("Alice", "mock", "alice"), Now);

        Assert.Throws<InvalidOperationException>(() => facility.ReissueBootstrapInvitation(Now));
    }

    [Fact]
    public void A_facility_created_by_a_user_is_not_unclaimed()
    {
        var creator = User.Register("Alice", "mock", "alice");
        creator.GrantFacilityCreation();

        var facility = Facility.Create(creator, "Lake Cabin", 12);

        Assert.False(facility.IsUnclaimed);
        Assert.Throws<InvalidOperationException>(() => facility.ReissueBootstrapInvitation(Now));
    }
}
