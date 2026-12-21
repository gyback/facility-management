using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Entities;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// A declaration that a member will be at a facility for a run of nights with a given party
/// size (ADR-0005). Stays do not block each other unless one of them is exclusive.
/// </summary>
/// <remarks>
/// The nights run from <see cref="Arrival"/> up to, but not including, <see cref="Departure"/>:
/// arriving on the 10th and leaving on the 12th is the nights of the 10th and the 11th. Only the
/// owner may change a stay. A stay has a comment thread and is soft-deleted together with it
/// (ADR-0013, ADR-0016).
/// </remarks>
public sealed class Stay : AggregateRoot<StayId>
{
    public const int MinPartySize = 1;
    public const int MaxPartySize = Facility.MaxCapacity;

    /// <summary>The most nights one stay may cover, which also bounds its exclusive-night rows.</summary>
    public const int MaxNights = 366;

    public const int MaxNoteLength = 1000;

    private readonly List<ExclusiveNight> _exclusiveNights = [];

    private Stay(StayId id)
        : base(id)
    {
    }

    public FacilityId FacilityId { get; private init; }

    /// <summary>The member whose stay it is, and the only one who may change it.</summary>
    public UserId OwnerId { get; private init; }

    /// <summary>The day of arrival, which is also the first night.</summary>
    public DateOnly Arrival { get; private set; }

    /// <summary>The day of departure, the day after the last night.</summary>
    public DateOnly Departure { get; private set; }

    /// <summary>How many people the stay brings, which counts towards each night's occupancy.</summary>
    public int PartySize { get; private set; }

    public StayStatus Status { get; private set; }

    /// <summary>Whether no other stay may share any of this stay's nights (ADR-0005).</summary>
    public bool IsExclusive { get; private set; }

    /// <summary>Optional plain text, trimmed; <see langword="null"/> when empty.</summary>
    public string? Note { get; private set; }

    public CommentThreadId CommentThreadId { get; private init; }

    public DateTimeOffset CreatedAt { get; private init; }

    public DateTimeOffset? DeletedAt { get; private set; }

    public UserId? DeletedByUserId { get; private set; }

    public bool IsDeleted => DeletedAt is not null;

    /// <summary>
    /// One row per night while the stay is exclusive and not deleted, whose unique key keeps two
    /// exclusive stays apart (ADR-0005); see <see cref="ExclusiveNight"/>.
    /// </summary>
    public IReadOnlyCollection<ExclusiveNight> ExclusiveNights => _exclusiveNights;

    public DateOnly LastNight => Departure.AddDays(-1);

    /// <summary>Every night of the stay, in order.</summary>
    public IEnumerable<DateOnly> Nights => NightsBetween(Arrival, Departure);

    /// <summary>
    /// Books a stay for <paramref name="owner"/> with its comment thread, created first by the
    /// handler (ADR-0018). The handler has checked that the owner is a member of the facility,
    /// and checks exclusivity and capacity against the other stays with
    /// <see cref="StayScheduling"/>.
    /// </summary>
    public static Stay Book(
        FacilityId facilityId,
        UserId owner,
        DateOnly arrival,
        DateOnly departure,
        int partySize,
        StayStatus status,
        bool isExclusive,
        string? note,
        CommentThreadId commentThreadId,
        DateTimeOffset now)
    {
        ValidateDates(arrival, departure);

        var stay = new Stay(StayId.New())
        {
            FacilityId = facilityId,
            OwnerId = owner,
            Arrival = arrival,
            Departure = departure,
            PartySize = ValidatePartySize(partySize),
            Status = ValidateStatus(status),
            IsExclusive = isExclusive,
            Note = NormalizeNote(note),
            CommentThreadId = commentThreadId,
            CreatedAt = now,
        };

        stay.SyncExclusiveNights();

        return stay;
    }

    /// <summary>Whether the stay has a night between <paramref name="arrival"/> and the night before <paramref name="departure"/>.</summary>
    public bool Overlaps(DateOnly arrival, DateOnly departure) =>
        Arrival < departure && arrival < Departure;

    /// <summary>Whether <paramref name="night"/> is one of the stay's nights.</summary>
    public bool Covers(DateOnly night) => Arrival <= night && night < Departure;

    /// <summary>Moves the stay to new dates. Only the owner may do so.</summary>
    public void Reschedule(UserId by, DateOnly arrival, DateOnly departure)
    {
        EnsureOwnerMayChange(by);
        ValidateDates(arrival, departure);

        Arrival = arrival;
        Departure = departure;
        SyncExclusiveNights();
    }

    /// <summary>Changes how many people the stay brings. Only the owner may do so.</summary>
    public void SetPartySize(UserId by, int partySize)
    {
        EnsureOwnerMayChange(by);
        PartySize = ValidatePartySize(partySize);
    }

    /// <summary>Marks the stay tentative or confirmed. Only the owner may do so.</summary>
    public void SetStatus(UserId by, StayStatus status)
    {
        EnsureOwnerMayChange(by);
        Status = ValidateStatus(status);
    }

    /// <summary>Makes the stay exclusive or not. Only the owner may do so.</summary>
    public void SetExclusive(UserId by, bool isExclusive)
    {
        EnsureOwnerMayChange(by);
        IsExclusive = isExclusive;
        SyncExclusiveNights();
    }

    /// <summary>Replaces or clears the note. Only the owner may do so.</summary>
    public void SetNote(UserId by, string? note)
    {
        EnsureOwnerMayChange(by);
        Note = NormalizeNote(note);
    }

    /// <summary>
    /// Soft-deletes the stay and frees its exclusive nights (ADR-0016). Its owner may delete it,
    /// and so may an administrator of its facility. Deleting it again changes nothing. The
    /// handler soft-deletes the stay's comment thread in the same unit of work.
    /// </summary>
    /// <exception cref="ForbiddenException">
    /// <paramref name="by"/> is neither the owner nor an administrator.
    /// </exception>
    public void Delete(UserId by, bool asAdministrator, DateTimeOffset now)
    {
        if (by != OwnerId && !asAdministrator)
        {
            throw new ForbiddenException("Only the owner or a facility administrator may delete a stay.");
        }

        if (IsDeleted)
        {
            return;
        }

        DeletedAt = now;
        DeletedByUserId = by;
        SyncExclusiveNights();
    }

    /// <summary>Every night from <paramref name="arrival"/> up to, but not including, <paramref name="departure"/>.</summary>
    public static IEnumerable<DateOnly> NightsBetween(DateOnly arrival, DateOnly departure)
    {
        for (var night = arrival; night < departure; night = night.AddDays(1))
        {
            yield return night;
        }
    }

    private void EnsureOwnerMayChange(UserId by)
    {
        if (by != OwnerId)
        {
            throw new ForbiddenException("Only the owner may change a stay.");
        }

        if (IsDeleted)
        {
            throw new StayDeletedException();
        }
    }

    /// <summary>
    /// Keeps one row per night while the stay is exclusive and not deleted. Rows for nights that
    /// remain are kept, so a reschedule never removes and re-adds the same key.
    /// </summary>
    private void SyncExclusiveNights()
    {
        var wanted = IsExclusive && !IsDeleted ? Nights.ToHashSet() : [];

        _exclusiveNights.RemoveAll(row => !wanted.Contains(row.Night));

        foreach (var night in wanted.Except(_exclusiveNights.Select(row => row.Night)).Order())
        {
            _exclusiveNights.Add(new ExclusiveNight(Id, FacilityId, night));
        }
    }

    private static void ValidateDates(DateOnly arrival, DateOnly departure)
    {
        if (departure <= arrival)
        {
            throw new ArgumentOutOfRangeException(nameof(departure), "A stay must depart after it arrives.");
        }

        if (departure.DayNumber - arrival.DayNumber > MaxNights)
        {
            throw new ArgumentOutOfRangeException(
                nameof(departure),
                $"A stay must be at most {MaxNights} nights.");
        }
    }

    private static int ValidatePartySize(int partySize)
    {
        if (partySize is < MinPartySize or > MaxPartySize)
        {
            throw new ArgumentOutOfRangeException(
                nameof(partySize),
                $"A stay's party size must be between {MinPartySize} and {MaxPartySize}.");
        }

        return partySize;
    }

    private static StayStatus ValidateStatus(StayStatus status)
    {
        if (!Enum.IsDefined(status))
        {
            throw new ArgumentOutOfRangeException(nameof(status), "The stay status is not defined.");
        }

        return status;
    }

    private static string? NormalizeNote(string? note)
    {
        if (string.IsNullOrWhiteSpace(note))
        {
            return null;
        }

        var trimmed = note.Trim();

        if (trimmed.Length > MaxNoteLength)
        {
            throw new ArgumentOutOfRangeException(
                nameof(note),
                $"A stay's note must be at most {MaxNoteLength} characters.");
        }

        return trimmed;
    }
}
