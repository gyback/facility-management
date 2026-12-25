using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Tests.Bookings;

public sealed class StayValidatorTests
{
    private static readonly DateOnly July10 = new(2027, 7, 10);
    private static readonly FacilityId Facility = FacilityId.New();
    private static readonly StayId Stay = StayId.New();

    [Fact]
    public void CreateStay_accepts_a_valid_stay() =>
        Assert.Empty(new CreateStayValidator().Validate(
            new CreateStay(Facility, July10, July10.AddDays(1), 1, StayStatus.Confirmed, true, "Note")));

    [Fact]
    public void CreateStay_checks_every_field()
    {
        ValidationAssertions.Equal(
            [
                ValidationError.MustBeAfter(nameof(CreateStay.Departure), nameof(CreateStay.Arrival)),
                ValidationError.OutOfRange(nameof(CreateStay.PartySize), Domain.Bookings.Stay.MinPartySize, Domain.Bookings.Stay.MaxPartySize),
                ValidationError.OutOfRange(nameof(CreateStay.Status), nameof(StayStatus.Tentative), nameof(StayStatus.Confirmed)),
                ValidationError.TooLong(nameof(CreateStay.Note), Domain.Bookings.Stay.MaxNoteLength),
            ],
            new CreateStayValidator().Validate(new CreateStay(
                Facility,
                July10,
                July10,
                0,
                (StayStatus)42,
                false,
                new string('a', Domain.Bookings.Stay.MaxNoteLength + 1))));
    }

    [Fact]
    public void A_stay_longer_than_the_limit_is_out_of_range_with_dates_as_bounds()
    {
        var errors = new RescheduleStayValidator().Validate(
            new RescheduleStay(Stay, July10, July10.AddDays(Domain.Bookings.Stay.MaxNights + 1))).ToList();

        ValidationAssertions.Equal(
            [ValidationError.OutOfRange(nameof(RescheduleStay.Departure), July10.AddDays(1), July10.AddDays(Domain.Bookings.Stay.MaxNights))],
            errors);
        Assert.Empty(new RescheduleStayValidator().Validate(
            new RescheduleStay(Stay, July10, July10.AddDays(Domain.Bookings.Stay.MaxNights))));
    }

    [Fact]
    public void A_blank_or_missing_note_is_valid()
    {
        Assert.Empty(new SetStayNoteValidator().Validate(new SetStayNote(Stay, null)));
        Assert.Empty(new SetStayNoteValidator().Validate(new SetStayNote(Stay, "   ")));
    }

    [Fact]
    public void Party_size_and_status_are_checked_on_their_own_commands()
    {
        Assert.Single(new SetStayPartySizeValidator().Validate(new SetStayPartySize(Stay, Domain.Bookings.Stay.MaxPartySize + 1)));
        Assert.Single(new SetStayStatusValidator().Validate(new SetStayStatus(Stay, (StayStatus)(-1))));
    }

    [Fact]
    public void Comment_bodies_are_required_and_at_most_4000_characters_after_trimming()
    {
        ValidationAssertions.Equal(
            [ValidationError.Required(nameof(PostStayComment.Body))],
            new PostStayCommentValidator().Validate(new PostStayComment(Stay, "   ")));

        ValidationAssertions.Equal(
            [ValidationError.TooLong(nameof(EditStayComment.Body), Comment.MaxBodyLength)],
            new EditStayCommentValidator().Validate(
                new EditStayComment(Stay, CommentId.New(), new string('a', Comment.MaxBodyLength + 1))));

        Assert.Empty(new PostStayCommentValidator().Validate(
            new PostStayComment(Stay, $"  {new string('a', Comment.MaxBodyLength)}  ")));
    }

    [Fact]
    public void GetStays_needs_to_after_from_and_at_most_a_year_of_nights()
    {
        Assert.Single(new GetStaysValidator().Validate(new GetStays(Facility, July10, July10)));
        Assert.Single(new GetStaysValidator().Validate(new GetStays(Facility, July10, July10.AddDays(GetStays.MaxNights + 1))));
        Assert.Empty(new GetStaysValidator().Validate(new GetStays(Facility, July10, July10.AddDays(31))));
    }
}
