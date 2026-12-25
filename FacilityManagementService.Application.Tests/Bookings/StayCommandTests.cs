using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using static FacilityManagementService.Application.Tests.Bookings.BookingFixture;

namespace FacilityManagementService.Application.Tests.Bookings;

public sealed class StayCommandTests
{
    private readonly BookingFixture _fixture = new(capacity: 10);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task CreateStay_books_a_stay_for_the_caller_with_a_new_thread_and_no_warnings()
    {
        var outcome = await _fixture.CreateStayHandler(_fixture.Member).HandleAsync(
            new CreateStay(_fixture.Facility.Id, July10, July10.AddDays(3), 4, StayStatus.Tentative, false, " Hi "),
            Token);

        var stay = Assert.Single(_fixture.Stays.All);
        Assert.Equal(outcome.Value, stay.Id);
        Assert.Empty(outcome.Warnings);
        Assert.Equal(_fixture.Member.Id, stay.OwnerId);
        Assert.Equal(_fixture.Facility.Id, stay.FacilityId);
        Assert.Equal(StayStatus.Tentative, stay.Status);
        Assert.Equal("Hi", stay.Note);
        Assert.Equal(Now, stay.CreatedAt);

        var thread = Assert.Single(_fixture.Threads.All);
        Assert.Equal(thread.Id, stay.CommentThreadId);
    }

    [Fact]
    public async Task CreateStay_is_not_found_for_a_non_member_or_a_missing_facility()
    {
        await Assert.ThrowsAsync<NotFoundException>(() => _fixture.CreateStayHandler(_fixture.Outsider).HandleAsync(
            new CreateStay(_fixture.Facility.Id, July10, July10.AddDays(1), 1, StayStatus.Confirmed, false, null),
            Token));

        await Assert.ThrowsAsync<NotFoundException>(() => _fixture.CreateStayHandler(_fixture.Member).HandleAsync(
            new CreateStay(FacilityId.New(), July10, July10.AddDays(1), 1, StayStatus.Confirmed, false, null),
            Token));

        Assert.Empty(_fixture.Stays.All);
        Assert.Empty(_fixture.Threads.All);
    }

    [Fact]
    public async Task CreateStay_warns_about_nights_over_capacity_and_still_saves()
    {
        await _fixture.BookAsync(_fixture.Admin, arrivalOffset: 0, nights: 2, partySize: 8);

        var outcome = await _fixture.CreateStayHandler(_fixture.Member).HandleAsync(
            new CreateStay(_fixture.Facility.Id, July10.AddDays(1), July10.AddDays(3), 3, StayStatus.Confirmed, false, null),
            Token);

        var warning = Assert.IsType<CapacityExceededWarning>(Assert.Single(outcome.Warnings));
        Assert.Equal([July10.AddDays(1)], warning.Nights);
        Assert.Equal(10, warning.Capacity);
        Assert.Equal(2, _fixture.Stays.All.Count);
    }

    [Fact]
    public async Task CreateStay_refuses_an_exclusive_stay_over_another_stay()
    {
        await _fixture.BookAsync(_fixture.Admin, arrivalOffset: 1, nights: 1);

        var exception = await Assert.ThrowsAsync<ExclusiveStayOverlapsException>(() =>
            _fixture.BookAsync(_fixture.Member, arrivalOffset: 0, nights: 3, isExclusive: true));

        Assert.Equal([July10.AddDays(1)], exception.Nights);
        Assert.Equal([_fixture.Facility.Id, _fixture.Facility.Id], _fixture.Stays.SchedulingLocks);
        Assert.Single(_fixture.Stays.All);
        Assert.Single(_fixture.Threads.All);
    }

    [Fact]
    public async Task RescheduleStay_moves_the_owners_stay_and_warns_about_capacity()
    {
        await _fixture.BookAsync(_fixture.Admin, arrivalOffset: 5, nights: 2, partySize: 9);
        var stay = await _fixture.BookAsync(_fixture.Member, partySize: 2);
        var handler = new RescheduleStayHandler(_fixture.As(_fixture.Member), _fixture.Facilities, _fixture.Stays);

        var outcome = await handler.HandleAsync(new RescheduleStay(stay.Id, July10.AddDays(4), July10.AddDays(6)), Token);

        Assert.Equal(July10.AddDays(4), stay.Arrival);
        Assert.Equal([July10.AddDays(5)], AssertCapacityWarning(outcome).Nights);
    }

    [Fact]
    public async Task RescheduleStay_refuses_moving_onto_an_exclusive_stay()
    {
        await _fixture.BookAsync(_fixture.Admin, arrivalOffset: 5, nights: 2, isExclusive: true);
        var stay = await _fixture.BookAsync(_fixture.Member);
        var handler = new RescheduleStayHandler(_fixture.As(_fixture.Member), _fixture.Facilities, _fixture.Stays);

        var locks = _fixture.Stays.SchedulingLocks.Count;

        await Assert.ThrowsAsync<ExclusiveStayOverlapsException>(() =>
            handler.HandleAsync(new RescheduleStay(stay.Id, July10.AddDays(4), July10.AddDays(6)), Token));
        Assert.Equal(locks + 1, _fixture.Stays.SchedulingLocks.Count);
    }

    [Fact]
    public async Task Changing_someone_elses_stay_is_forbidden_and_an_outsider_does_not_find_it()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new SetStayStatusHandler(_fixture.As(_fixture.Admin), _fixture.Facilities, _fixture.Stays)
                .HandleAsync(new SetStayStatus(stay.Id, StayStatus.Tentative), Token));

        await Assert.ThrowsAsync<NotFoundException>(() =>
            new SetStayStatusHandler(_fixture.As(_fixture.Outsider), _fixture.Facilities, _fixture.Stays)
                .HandleAsync(new SetStayStatus(stay.Id, StayStatus.Tentative), Token));

        await Assert.ThrowsAsync<NotFoundException>(() =>
            new SetStayStatusHandler(_fixture.As(_fixture.Member), _fixture.Facilities, _fixture.Stays)
                .HandleAsync(new SetStayStatus(StayId.New(), StayStatus.Tentative), Token));
    }

    [Fact]
    public async Task SetStayPartySize_status_and_note_change_the_owners_stay()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);
        var caller = _fixture.As(_fixture.Member);

        var outcome = await new SetStayPartySizeHandler(caller, _fixture.Facilities, _fixture.Stays)
            .HandleAsync(new SetStayPartySize(stay.Id, 11), Token);
        await new SetStayStatusHandler(caller, _fixture.Facilities, _fixture.Stays)
            .HandleAsync(new SetStayStatus(stay.Id, StayStatus.Tentative), Token);
        await new SetStayNoteHandler(caller, _fixture.Facilities, _fixture.Stays)
            .HandleAsync(new SetStayNote(stay.Id, "Late"), Token);

        Assert.Equal(11, stay.PartySize);
        Assert.Equal([July10, July10.AddDays(1)], AssertCapacityWarning(outcome).Nights);
        Assert.Equal(StayStatus.Tentative, stay.Status);
        Assert.Equal("Late", stay.Note);
    }

    [Fact]
    public async Task SetStayExclusive_refuses_while_another_stay_shares_a_night()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);
        await _fixture.BookAsync(_fixture.Admin, arrivalOffset: 1);
        var handler = new SetStayExclusiveHandler(_fixture.As(_fixture.Member), _fixture.Facilities, _fixture.Stays);

        await Assert.ThrowsAsync<ExclusiveStayOverlapsException>(() =>
            handler.HandleAsync(new SetStayExclusive(stay.Id, true), Token));

        var alone = await _fixture.BookAsync(_fixture.Member, arrivalOffset: 10);
        await handler.HandleAsync(new SetStayExclusive(alone.Id, true), Token);
        Assert.Equal(2, alone.ExclusiveNights.Count);

        // Turning exclusivity off cannot overlap anything, so it takes no scheduling lock.
        var locks = _fixture.Stays.SchedulingLocks.Count;
        await handler.HandleAsync(new SetStayExclusive(alone.Id, false), Token);
        Assert.Equal(locks, _fixture.Stays.SchedulingLocks.Count);
    }

    [Fact]
    public async Task DeleteStay_by_the_owner_soft_deletes_the_stay_and_its_thread()
    {
        var stay = await _fixture.BookAsync(_fixture.Member, isExclusive: true);
        var handler = DeleteHandler(_fixture.Member);

        await handler.HandleAsync(new DeleteStay(stay.Id), Token);

        Assert.True(stay.IsDeleted);
        Assert.Empty(stay.ExclusiveNights);
        var thread = Assert.Single(_fixture.Threads.All);
        Assert.True(thread.IsDeleted);
        Assert.Equal(_fixture.Member.Id, thread.DeletedByUserId);

        // A repeated delete by the owner, who no longer sees the stay elsewhere, still succeeds.
        await handler.HandleAsync(new DeleteStay(stay.Id), Token);
    }

    [Fact]
    public async Task DeleteStay_is_allowed_to_an_administrator_and_forbidden_to_another_member()
    {
        var stay = await _fixture.BookAsync(_fixture.Admin);
        var membersStay = await _fixture.BookAsync(_fixture.Member, arrivalOffset: 10);

        await Assert.ThrowsAsync<ForbiddenException>(() => DeleteHandler(_fixture.Member).HandleAsync(new DeleteStay(stay.Id), Token));
        await Assert.ThrowsAsync<NotFoundException>(() => DeleteHandler(_fixture.Outsider).HandleAsync(new DeleteStay(stay.Id), Token));

        await DeleteHandler(_fixture.Admin).HandleAsync(new DeleteStay(membersStay.Id), Token);

        Assert.Equal(_fixture.Admin.Id, membersStay.DeletedByUserId);
        Assert.False(stay.IsDeleted);
    }

    [Fact]
    public async Task A_deleted_stay_is_not_found_by_members_and_refused_to_its_administrator_owner()
    {
        var membersStay = await _fixture.BookAsync(_fixture.Member);
        var adminsStay = await _fixture.BookAsync(_fixture.Admin, arrivalOffset: 10);
        await DeleteHandler(_fixture.Member).HandleAsync(new DeleteStay(membersStay.Id), Token);
        await DeleteHandler(_fixture.Admin).HandleAsync(new DeleteStay(adminsStay.Id), Token);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            new SetStayNoteHandler(_fixture.As(_fixture.Member), _fixture.Facilities, _fixture.Stays)
                .HandleAsync(new SetStayNote(membersStay.Id, "x"), Token));

        await Assert.ThrowsAsync<StayDeletedException>(() =>
            new SetStayNoteHandler(_fixture.As(_fixture.Admin), _fixture.Facilities, _fixture.Stays)
                .HandleAsync(new SetStayNote(adminsStay.Id, "x"), Token));

        // A deleted stay neither blocks nor counts towards capacity.
        var outcome = await _fixture.CreateStayHandler(_fixture.Member).HandleAsync(
            new CreateStay(_fixture.Facility.Id, July10, July10.AddDays(2), 10, StayStatus.Confirmed, true, null),
            Token);
        Assert.Empty(outcome.Warnings);
    }

    private DeleteStayHandler DeleteHandler(Domain.Users.User caller) =>
        new(_fixture.As(caller), _fixture.Facilities, _fixture.Stays, _fixture.Threads, _fixture.Clock);
}
