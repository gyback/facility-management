using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

/// <summary>
/// The input rules shared by the booking validators. The domain checks the same rules again as
/// invariants, but a client should never reach those checks (ADR-0017).
/// </summary>
internal static class StayValidation
{
    /// <summary>The departure is after the arrival, and at most <see cref="Stay.MaxNights"/> nights later.</summary>
    public static IEnumerable<ValidationError> Dates(
        DateOnly arrival,
        DateOnly departure,
        string arrivalProperty,
        string departureProperty,
        int maxNights = Stay.MaxNights)
    {
        if (departure <= arrival)
        {
            yield return ValidationError.MustBeAfter(departureProperty, arrivalProperty);
        }
        else if (departure.DayNumber - arrival.DayNumber > maxNights)
        {
            yield return ValidationError.OutOfRange(departureProperty, arrival.AddDays(1), arrival.AddDays(maxNights));
        }
    }

    public static IEnumerable<ValidationError> PartySize(int partySize, string property)
    {
        if (partySize is < Stay.MinPartySize or > Stay.MaxPartySize)
        {
            yield return ValidationError.OutOfRange(property, Stay.MinPartySize, Stay.MaxPartySize);
        }
    }

    public static IEnumerable<ValidationError> Status(StayStatus status, string property)
    {
        if (!Enum.IsDefined(status))
        {
            yield return ValidationError.OutOfRange(property, nameof(StayStatus.Tentative), nameof(StayStatus.Confirmed));
        }
    }

    public static IEnumerable<ValidationError> Note(string? note, string property)
    {
        if (note is not null && note.Trim().Length > Stay.MaxNoteLength)
        {
            yield return ValidationError.TooLong(property, Stay.MaxNoteLength);
        }
    }

    /// <summary>A comment body is not empty after trimming and at most <see cref="Comment.MaxBodyLength"/> characters (ADR-0016).</summary>
    public static IEnumerable<ValidationError> CommentBody(string? body, string property)
    {
        if (string.IsNullOrWhiteSpace(body))
        {
            yield return ValidationError.Required(property);
        }
        else if (body.Trim().Length > Comment.MaxBodyLength)
        {
            yield return ValidationError.TooLong(property, Comment.MaxBodyLength);
        }
    }
}
