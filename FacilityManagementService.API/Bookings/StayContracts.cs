using System.Text.Json.Serialization;
using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.API.Bookings;

// Value-carrying fields are [JsonRequired]: otherwise an omitted field binds its default
// (Tentative, false, 0001-01-01) and silently changes the stay. A missing one is
// malformed-request instead.
internal sealed record CreateStayRequest(
    [property: JsonRequired] DateOnly Arrival,
    [property: JsonRequired] DateOnly Departure,
    [property: JsonRequired] int PartySize,
    [property: JsonRequired] StayStatus Status,
    [property: JsonRequired] bool IsExclusive,
    string? Note = null)
{
    public CreateStay ToCommand(Guid facilityId) =>
        new(FacilityId.From(facilityId), Arrival, Departure, PartySize, Status, IsExclusive, Note);
}

internal sealed record RescheduleStayRequest(
    [property: JsonRequired] DateOnly Arrival,
    [property: JsonRequired] DateOnly Departure)
{
    public RescheduleStay ToCommand(Guid stayId) => new(StayId.From(stayId), Arrival, Departure);
}

internal sealed record SetStayPartySizeRequest([property: JsonRequired] int PartySize)
{
    public SetStayPartySize ToCommand(Guid stayId) => new(StayId.From(stayId), PartySize);
}

internal sealed record SetStayStatusRequest([property: JsonRequired] StayStatus Status)
{
    public SetStayStatus ToCommand(Guid stayId) => new(StayId.From(stayId), Status);
}

internal sealed record SetStayExclusiveRequest([property: JsonRequired] bool IsExclusive)
{
    public SetStayExclusive ToCommand(Guid stayId) => new(StayId.From(stayId), IsExclusive);
}

internal sealed record SetStayNoteRequest([property: JsonRequired] string? Note)
{
    public SetStayNote ToCommand(Guid stayId) => new(StayId.From(stayId), Note);
}

internal sealed record PostStayCommentRequest(string Body)
{
    public PostStayComment ToCommand(Guid stayId) => new(StayId.From(stayId), Body);
}

internal sealed record EditStayCommentRequest(string Body)
{
    public EditStayComment ToCommand(Guid stayId, Guid commentId) =>
        new(StayId.From(stayId), CommentId.From(commentId), Body);
}

internal sealed record StayCalendarResponse(
    Guid FacilityId,
    string FacilityName,
    int Capacity,
    IReadOnlyList<StaySummaryResponse> Stays,
    IReadOnlyList<NightOccupancyResponse> Nights)
{
    public static StayCalendarResponse From(StayCalendar calendar) => new(
        calendar.FacilityId.Value,
        calendar.FacilityName,
        calendar.Capacity,
        calendar.Stays.Select(StaySummaryResponse.From).ToArray(),
        calendar.Nights.Select(NightOccupancyResponse.From).ToArray());
}

internal sealed record StaySummaryResponse(
    Guid Id,
    Guid OwnerId,
    string OwnerDisplayName,
    DateOnly Arrival,
    DateOnly Departure,
    int PartySize,
    StayStatus Status,
    bool IsExclusive,
    string? Note)
{
    public static StaySummaryResponse From(StaySummary stay) => new(
        stay.Id.Value,
        stay.OwnerId.Value,
        stay.OwnerDisplayName,
        stay.Arrival,
        stay.Departure,
        stay.PartySize,
        stay.Status,
        stay.IsExclusive,
        stay.Note);
}

internal sealed record NightOccupancyResponse(DateOnly Night, int People)
{
    public static NightOccupancyResponse From(NightOccupancy night) => new(night.Night, night.People);
}

internal sealed record StayResponse(
    Guid Id,
    Guid FacilityId,
    Guid OwnerId,
    string OwnerDisplayName,
    DateOnly Arrival,
    DateOnly Departure,
    int PartySize,
    StayStatus Status,
    bool IsExclusive,
    string? Note,
    DateTime CreatedAt,
    DateTime? DeletedAt,
    Guid? DeletedByUserId)
{
    public static StayResponse From(StayDetails stay) => new(
        stay.Id.Value,
        stay.FacilityId.Value,
        stay.OwnerId.Value,
        stay.OwnerDisplayName,
        stay.Arrival,
        stay.Departure,
        stay.PartySize,
        stay.Status,
        stay.IsExclusive,
        stay.Note,
        stay.CreatedAt.UtcDateTime,
        stay.DeletedAt?.UtcDateTime,
        stay.DeletedByUserId?.Value);
}

internal sealed record DeletedStayResponse(
    Guid Id,
    Guid OwnerId,
    string OwnerDisplayName,
    DateOnly Arrival,
    DateOnly Departure,
    DateTime DeletedAt,
    Guid DeletedByUserId,
    string DeletedByDisplayName)
{
    public static DeletedStayResponse From(DeletedStaySummary stay) => new(
        stay.Id.Value,
        stay.OwnerId.Value,
        stay.OwnerDisplayName,
        stay.Arrival,
        stay.Departure,
        stay.DeletedAt.UtcDateTime,
        stay.DeletedByUserId.Value,
        stay.DeletedByDisplayName);
}
