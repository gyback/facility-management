using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Tests.Bookings;

public sealed class StaySchedulingTests
{
    private static readonly DateTimeOffset Now = new(2027, 6, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly July10 = new(2027, 7, 10);

    private readonly FacilityId _facilityId = FacilityId.New();

    [Fact]
    public void Overlapping_stays_that_are_not_exclusive_coexist()
    {
        var stay = Book(0, 3);

        StayScheduling.EnsureNoExclusiveOverlap(stay, [Book(1, 4), Book(2, 3)]);
    }

    [Fact]
    public void An_exclusive_stay_refuses_an_overlap_and_names_the_shared_nights()
    {
        var stay = Book(0, 4, isExclusive: true);

        var exception = Assert.Throws<ExclusiveStayOverlapsException>(() =>
            StayScheduling.EnsureNoExclusiveOverlap(stay, [Book(2, 3), Book(3, 5)]));

        Assert.Equal(RuleCodes.ExclusiveStayOverlaps, exception.Code);
        Assert.Equal([July10.AddDays(2), July10.AddDays(3)], exception.Nights);
        Assert.Equal(exception.Nights, exception.Parameters["nights"]);
    }

    [Theory]
    [InlineData(1, "The stay would share 1 night with another stay, and one of them is exclusive.")]
    [InlineData(2, "The stay would share 2 nights with another stay, and one of them is exclusive.")]
    public void The_overlap_message_counts_the_shared_nights(int sharedNights, string message)
    {
        var exception = Assert.Throws<ExclusiveStayOverlapsException>(() =>
            StayScheduling.EnsureNoExclusiveOverlap(Book(0, 2, isExclusive: true), [Book(2 - sharedNights, 4)]));

        Assert.Equal(message, exception.Message);
    }

    [Fact]
    public void A_stay_cannot_join_the_nights_of_an_existing_exclusive_stay() =>
        Assert.Throws<ExclusiveStayOverlapsException>(() =>
            StayScheduling.EnsureNoExclusiveOverlap(Book(0, 2), [Book(1, 3, isExclusive: true)]));

    [Fact]
    public void Back_to_back_stays_do_not_overlap_even_when_exclusive() =>
        StayScheduling.EnsureNoExclusiveOverlap(Book(0, 2, isExclusive: true), [Book(2, 4, isExclusive: true)]);

    [Fact]
    public void The_stay_itself_deleted_stays_and_other_facilities_are_ignored()
    {
        var stay = Book(0, 2, isExclusive: true);
        var deleted = Book(0, 2);
        deleted.Delete(deleted.OwnerId, asAdministrator: false, Now);
        var elsewhere = Stay.Book(
            FacilityId.New(), UserId.New(), July10, July10.AddDays(2), 2, StayStatus.Confirmed, false, null, CommentThreadId.New(), Now);

        StayScheduling.EnsureNoExclusiveOverlap(stay, [stay, deleted, elsewhere]);
    }

    [Fact]
    public void Nights_over_capacity_counts_every_overlapping_stay_tentative_or_confirmed()
    {
        var stay = Book(0, 3, partySize: 4);
        Stay[] others =
        [
            Book(0, 1, partySize: 6, status: StayStatus.Tentative),
            Book(1, 3, partySize: 5),
        ];

        // Night 0: 4 + 6 = 10; nights 1 and 2: 4 + 5 = 9.
        Assert.Equal([July10], StayScheduling.NightsOverCapacity(stay, others, capacity: 9));
        Assert.Equal([July10, July10.AddDays(1), July10.AddDays(2)], StayScheduling.NightsOverCapacity(stay, others, capacity: 8));
        Assert.Empty(StayScheduling.NightsOverCapacity(stay, others, capacity: 10));
    }

    [Fact]
    public void A_stay_alone_over_capacity_is_reported() =>
        Assert.Equal([July10], StayScheduling.NightsOverCapacity(Book(0, 1, partySize: 5), [], capacity: 4));

    private Stay Book(
        int arrivalOffset,
        int departureOffset,
        int partySize = 2,
        StayStatus status = StayStatus.Confirmed,
        bool isExclusive = false) =>
        Stay.Book(
            _facilityId,
            UserId.New(),
            July10.AddDays(arrivalOffset),
            July10.AddDays(departureOffset),
            partySize,
            status,
            isExclusive,
            null,
            CommentThreadId.New(),
            Now);
}
