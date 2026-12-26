using System.Buffers.Text;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Tests.Facilities;

public sealed class FacilityInvitationTests
{
    private static readonly DateTimeOffset Now = new(2026, 11, 8, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Creating_an_invitation_produces_a_256_bit_token_and_stores_only_its_sha256_hash()
    {
        var (creator, facility) = CreateFacility();

        var (invitation, token) = facility.CreateInvitation(creator.Id, FacilityRole.Owner, Now);

        Assert.Equal(FacilityInvitation.TokenByteLength, Base64Url.DecodeFromChars(token).Length);
        Assert.NotEqual(token, invitation.TokenHash);
        Assert.Equal(FacilityInvitation.TokenHashLength, invitation.TokenHash.Length);
        Assert.Equal(FacilityInvitation.HashToken(token), invitation.TokenHash);
        Assert.Equal(facility.Id, invitation.FacilityId);
        Assert.Equal(FacilityRole.Owner, invitation.Role);
        Assert.Equal(creator.Id, invitation.CreatedByUserId);
        Assert.Equal(Now, invitation.CreatedAt);
        Assert.Equal(Now.AddDays(14), invitation.ExpiresAt);
        Assert.Null(invitation.AcceptedAt);
        Assert.Null(invitation.AcceptedByUserId);
        Assert.True(invitation.IsPending(Now));
    }

    [Fact]
    public void Accepting_a_pending_invitation_adds_the_member_and_spends_the_invitation()
    {
        var (creator, facility) = CreateFacility();
        var (invitation, _) = facility.CreateInvitation(creator.Id, FacilityRole.Owner, Now);
        var invitee = RegisterInvitee();
        var inviteeId = invitee.Id;
        var acceptedAt = Now.AddDays(1);

        invitation.Accept(facility, invitee, acceptedAt);

        Assert.True(facility.IsMember(inviteeId));
        Assert.Equal(FacilityRole.Owner, facility.FindRole(inviteeId));
        Assert.Equal(acceptedAt, invitation.AcceptedAt);
        Assert.Equal(inviteeId, invitation.AcceptedByUserId);
        Assert.False(invitation.IsPending(acceptedAt));
    }

    [Fact]
    public void An_expired_invitation_cannot_be_accepted()
    {
        var (creator, facility) = CreateFacility();
        var (invitation, _) = facility.CreateInvitation(creator.Id, FacilityRole.Member, Now);
        var invitee = RegisterInvitee();
        var inviteeId = invitee.Id;

        var exception = Assert.Throws<InvitationExpiredException>(() =>
            invitation.Accept(facility, invitee, invitation.ExpiresAt));

        Assert.Equal(RuleCodes.InvitationExpired, exception.Code);
        Assert.False(facility.IsMember(inviteeId));
        Assert.Null(invitation.AcceptedAt);
    }

    [Fact]
    public void A_used_invitation_cannot_be_accepted_by_someone_else()
    {
        var (creator, facility) = CreateFacility();
        var (invitation, _) = facility.CreateInvitation(creator.Id, FacilityRole.Member, Now);
        invitation.Accept(facility, RegisterInvitee(), Now.AddMinutes(5));

        var secondInvitee = RegisterInvitee();
        var exception = Assert.Throws<InvitationUsedException>(() =>
            invitation.Accept(facility, secondInvitee, Now.AddMinutes(10)));

        Assert.Equal(RuleCodes.InvitationUsed, exception.Code);
        Assert.False(facility.IsMember(secondInvitee.Id));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(30)]
    public void Accepting_again_tells_whoever_used_the_invitation_that_they_are_a_member_even_after_it_expired(
        int daysLater)
    {
        var (creator, facility) = CreateFacility();
        var (invitation, _) = facility.CreateInvitation(creator.Id, FacilityRole.Member, Now);
        var invitee = RegisterInvitee();
        invitation.Accept(facility, invitee, Now);

        var exception = Assert.Throws<AlreadyFacilityMemberException>(() =>
            invitation.Accept(facility, invitee, Now.AddDays(daysLater)));

        Assert.Equal(facility.Id, exception.FacilityId);
        Assert.Equal(Now, invitation.AcceptedAt);
    }

    [Fact]
    public void A_removed_member_cannot_rejoin_with_the_invitation_they_used()
    {
        var (creator, facility) = CreateFacility();
        var (invitation, _) = facility.CreateInvitation(creator.Id, FacilityRole.Member, Now);
        var invitee = RegisterInvitee();
        invitation.Accept(facility, invitee, Now);
        facility.RemoveMember(creator.Id, invitee.Id);

        Assert.Throws<InvitationUsedException>(() =>
            invitation.Accept(facility, invitee, Now.AddDays(1)));

        Assert.False(facility.IsMember(invitee.Id));
    }

    [Fact]
    public void Accepting_an_invitation_for_an_existing_member_fails_without_spending_the_invitation_or_changing_their_role()
    {
        var (creator, facility) = CreateFacility();
        var (invitation, _) = facility.CreateInvitation(creator.Id, FacilityRole.Member, Now);

        var exception = Assert.Throws<AlreadyFacilityMemberException>(() =>
            invitation.Accept(facility, creator, Now.AddMinutes(5)));

        Assert.Equal(RuleCodes.AlreadyFacilityMember, exception.Code);
        Assert.Equal(facility.Id, exception.FacilityId);
        Assert.Equal(FacilityRole.Administrator, facility.FindRole(creator.Id));
        Assert.Null(invitation.AcceptedAt);
        Assert.True(invitation.IsPending(Now.AddMinutes(5)));
    }

    private static User RegisterInvitee() =>
        User.Register("Bob", "entra", $"subject-{Guid.NewGuid():N}");

    private static (User Creator, Facility Facility) CreateFacility()
    {
        var creator = User.Register("Alice", "entra", "subject-1");
        creator.GrantFacilityCreation();
        var facility = Facility.Create(creator, "Lake Cabin", 12);
        return (creator, facility);
    }
}
