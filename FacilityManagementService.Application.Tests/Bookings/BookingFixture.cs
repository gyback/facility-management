using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Tests.Bookings;

/// <summary>
/// A facility with an administrator, a member and an outsider, the repositories the booking
/// handlers use, and a fixed clock.
/// </summary>
internal sealed class BookingFixture
{
    public static readonly DateTimeOffset Now = new(2027, 6, 1, 12, 0, 0, TimeSpan.Zero);
    public static readonly DateOnly July10 = new(2027, 7, 10);

    public BookingFixture(int capacity = 10)
    {
        Admin = User.Register("Alice", "entra", "sub-admin");
        Admin.GrantFacilityCreation();
        Facility = Facility.Create(Admin, "Lake Cabin", capacity);
        Facilities.Add(Facility);

        Member = User.Register("Bob", "entra", "sub-member");
        var (invitation, _) = Facility.CreateInvitation(Admin.Id, FacilityRole.Member, Now);
        invitation.Accept(Facility, Member, Now);

        Outsider = User.Register("Eve", "entra", "sub-outsider");
    }

    public User Admin { get; }

    public User Member { get; }

    public User Outsider { get; }

    public Facility Facility { get; }

    public FakeFacilityRepository Facilities { get; } = new();

    public FakeStayRepository Stays { get; } = new();

    public FakeCommentThreadRepository Threads { get; } = new();

    public TimeProvider Clock { get; } = new ManualTimeProvider(Now);

    public CreateStayHandler CreateStayHandler(User caller) =>
        new(new FakeCurrentUser(caller.Id), Facilities, Stays, Threads, Clock);

    /// <summary>Books a stay through the handler, as <paramref name="owner"/>.</summary>
    public async Task<Stay> BookAsync(
        User owner,
        int arrivalOffset = 0,
        int nights = 2,
        int partySize = 2,
        bool isExclusive = false)
    {
        var outcome = await CreateStayHandler(owner).HandleAsync(
            new CreateStay(
                Facility.Id,
                July10.AddDays(arrivalOffset),
                July10.AddDays(arrivalOffset + nights),
                partySize,
                StayStatus.Confirmed,
                isExclusive,
                Note: null),
            TestContext.Current.CancellationToken);

        return Stays.All.Single(stay => stay.Id == outcome.Value);
    }

    public static CapacityExceededWarning AssertCapacityWarning(Outcome<Unit> outcome) =>
        Assert.IsType<CapacityExceededWarning>(Assert.Single(outcome.Warnings));

    public FakeCurrentUser As(User user) => new(user.Id);
}
