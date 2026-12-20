using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Tests.Bookings;

public sealed class StayTests
{
    private static readonly DateTimeOffset Now = new(2027, 6, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly July10 = new(2027, 7, 10);

    private readonly FacilityId _facilityId = FacilityId.New();
    private readonly UserId _owner = UserId.New();
    private readonly UserId _other = UserId.New();

    [Fact]
    public void Book_sets_every_field_and_trims_the_note()
    {
        var threadId = CommentThreadId.New();

        var stay = Stay.Book(
            _facilityId,
            _owner,
            July10,
            July10.AddDays(3),
            4,
            StayStatus.Tentative,
            isExclusive: false,
            "  Bringing the dog  ",
            threadId,
            Now);

        Assert.Equal(_facilityId, stay.FacilityId);
        Assert.Equal(_owner, stay.OwnerId);
        Assert.Equal(July10, stay.Arrival);
        Assert.Equal(July10.AddDays(3), stay.Departure);
        Assert.Equal(July10.AddDays(2), stay.LastNight);
        Assert.Equal([July10, July10.AddDays(1), July10.AddDays(2)], stay.Nights);
        Assert.Equal(4, stay.PartySize);
        Assert.Equal(StayStatus.Tentative, stay.Status);
        Assert.Equal("Bringing the dog", stay.Note);
        Assert.Equal(threadId, stay.CommentThreadId);
        Assert.Equal(Now, stay.CreatedAt);
        Assert.False(stay.IsDeleted);
        Assert.Empty(stay.ExclusiveNights);
    }

    [Fact]
    public void A_blank_note_is_stored_as_null() =>
        Assert.Null(Book(note: "   ").Note);

    [Fact]
    public void An_exclusive_stay_materialises_one_row_per_night()
    {
        var stay = Book(nights: 2, isExclusive: true);

        Assert.Equal(
            [(stay.Id, _facilityId, July10), (stay.Id, _facilityId, July10.AddDays(1))],
            stay.ExclusiveNights.Select(night => (night.StayId, night.FacilityId, night.Night)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(Stay.MaxNights + 1)]
    public void Book_refuses_dates_that_are_not_one_to_366_nights(int nights) =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Book(nights: nights));

    [Fact]
    public void A_stay_may_be_366_nights() =>
        Assert.Equal(Stay.MaxNights, Book(nights: Stay.MaxNights).Nights.Count());

    [Theory]
    [InlineData(0)]
    [InlineData(Stay.MaxPartySize + 1)]
    public void Book_refuses_a_party_size_out_of_range(int partySize) =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Book(partySize: partySize));

    [Fact]
    public void Book_refuses_a_note_longer_than_the_limit() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Book(note: new string('a', Stay.MaxNoteLength + 1)));

    [Fact]
    public void Book_refuses_an_undefined_status() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Book(status: (StayStatus)42));

    [Fact]
    public void Overlaps_and_covers_treat_departure_as_exclusive()
    {
        var stay = Book(nights: 2);

        Assert.True(stay.Covers(July10.AddDays(1)));
        Assert.False(stay.Covers(July10.AddDays(2)));
        Assert.False(stay.Overlaps(July10.AddDays(2), July10.AddDays(4)));
        Assert.True(stay.Overlaps(July10.AddDays(1), July10.AddDays(4)));
        Assert.False(stay.Overlaps(July10.AddDays(-2), July10));
    }

    [Fact]
    public void Reschedule_keeps_rows_for_nights_that_remain_and_adjusts_the_rest()
    {
        var stay = Book(nights: 3, isExclusive: true);
        var kept = stay.ExclusiveNights.Single(night => night.Night == July10.AddDays(2));

        stay.Reschedule(_owner, July10.AddDays(2), July10.AddDays(4));

        Assert.Equal([July10.AddDays(2), July10.AddDays(3)], stay.ExclusiveNights.Select(night => night.Night).Order());
        Assert.Contains(kept, stay.ExclusiveNights);
    }

    [Fact]
    public void Setting_exclusive_adds_and_removes_the_rows()
    {
        var stay = Book(nights: 2);

        stay.SetExclusive(_owner, true);
        Assert.Equal(2, stay.ExclusiveNights.Count);

        stay.SetExclusive(_owner, false);
        Assert.Empty(stay.ExclusiveNights);
    }

    [Fact]
    public void Only_the_owner_may_change_a_stay()
    {
        var stay = Book();

        Assert.Throws<ForbiddenException>(() => stay.Reschedule(_other, July10, July10.AddDays(1)));
        Assert.Throws<ForbiddenException>(() => stay.SetPartySize(_other, 3));
        Assert.Throws<ForbiddenException>(() => stay.SetStatus(_other, StayStatus.Confirmed));
        Assert.Throws<ForbiddenException>(() => stay.SetExclusive(_other, true));
        Assert.Throws<ForbiddenException>(() => stay.SetNote(_other, "Hi"));
    }

    [Fact]
    public void The_owner_changes_party_size_status_and_note()
    {
        var stay = Book();

        stay.SetPartySize(_owner, 6);
        stay.SetStatus(_owner, StayStatus.Confirmed);
        stay.SetNote(_owner, " Late arrival ");

        Assert.Equal(6, stay.PartySize);
        Assert.Equal(StayStatus.Confirmed, stay.Status);
        Assert.Equal("Late arrival", stay.Note);

        stay.SetNote(_owner, null);
        Assert.Null(stay.Note);
    }

    [Fact]
    public void Delete_by_the_owner_soft_deletes_and_frees_the_exclusive_nights()
    {
        var stay = Book(isExclusive: true);

        stay.Delete(_owner, asAdministrator: false, Now);

        Assert.True(stay.IsDeleted);
        Assert.Equal(Now, stay.DeletedAt);
        Assert.Equal(_owner, stay.DeletedByUserId);
        Assert.Empty(stay.ExclusiveNights);
        Assert.True(stay.IsExclusive);
    }

    [Fact]
    public void An_administrator_may_delete_someone_elses_stay_but_another_member_may_not()
    {
        var stay = Book();

        Assert.Throws<ForbiddenException>(() => stay.Delete(_other, asAdministrator: false, Now));

        stay.Delete(_other, asAdministrator: true, Now);

        Assert.Equal(_other, stay.DeletedByUserId);
    }

    [Fact]
    public void Deleting_again_changes_nothing()
    {
        var stay = Book();
        stay.Delete(_owner, asAdministrator: false, Now);

        stay.Delete(_other, asAdministrator: true, Now.AddDays(1));

        Assert.Equal(Now, stay.DeletedAt);
        Assert.Equal(_owner, stay.DeletedByUserId);
    }

    [Fact]
    public void A_deleted_stay_cannot_be_changed()
    {
        var stay = Book();
        stay.Delete(_owner, asAdministrator: false, Now);

        var exception = Assert.Throws<StayDeletedException>(() => stay.SetPartySize(_owner, 3));
        Assert.Equal(RuleCodes.StayDeleted, exception.Code);

        Assert.Throws<StayDeletedException>(() => stay.SetExclusive(_owner, true));
        Assert.Empty(stay.ExclusiveNights);
    }

    private Stay Book(
        int nights = 2,
        int partySize = 2,
        StayStatus status = StayStatus.Confirmed,
        bool isExclusive = false,
        string? note = null) =>
        Stay.Book(
            _facilityId,
            _owner,
            July10,
            July10.AddDays(nights),
            partySize,
            status,
            isExclusive,
            note,
            CommentThreadId.New(),
            Now);
}
