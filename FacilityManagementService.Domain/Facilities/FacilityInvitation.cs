using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using FacilityManagementService.Domain.Entities;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Facilities;

/// <summary>
/// A single-use invitation to join a <see cref="Facility"/> with a given
/// <see cref="FacilityRole"/>, valid for 14 days (ADR-0015). Only the SHA-256 hash of the
/// secret token is stored.
/// </summary>
/// <remarks>
/// An administrator issues an invitation through <see cref="Facility.CreateInvitation"/>. The
/// operator's bootstrap issues the first one through <see cref="Facility.Bootstrap"/>; it has no
/// creator and also grants <see cref="User.CanCreateFacilities"/> to whoever accepts it.
/// </remarks>
public sealed class FacilityInvitation : AggregateRoot<FacilityInvitationId>
{
    /// <summary>How long a newly issued invitation stays valid (ADR-0015).</summary>
    public static readonly TimeSpan Validity = TimeSpan.FromDays(14);

    /// <summary>32 bytes (256 bits) of cryptographic randomness for the bearer token (#45).</summary>
    public const int TokenByteLength = 32;

    /// <summary>Hex-encoded SHA-256 digest length.</summary>
    public const int TokenHashLength = 64;

    private FacilityInvitation(FacilityInvitationId id)
        : base(id)
    {
    }

    public FacilityId FacilityId { get; private init; }

    public FacilityRole Role { get; private init; }

    public string TokenHash { get; private init; } = null!;

    /// <summary>
    /// The administrator who issued the invitation, or <see langword="null"/> for the bootstrap
    /// invitation, which the operator issues (ADR-0015).
    /// </summary>
    public UserId? CreatedByUserId { get; private init; }

    /// <summary>
    /// Whether accepting the invitation also grants <see cref="User.CanCreateFacilities"/>. Only
    /// the bootstrap invitation does (ADR-0015).
    /// </summary>
    public bool GrantsFacilityCreation { get; private init; }

    public DateTimeOffset CreatedAt { get; private init; }

    public DateTimeOffset ExpiresAt { get; private init; }

    public DateTimeOffset? AcceptedAt { get; private set; }

    public UserId? AcceptedByUserId { get; private set; }

    internal static (FacilityInvitation Invitation, string Token) Issue(
        FacilityId facilityId,
        FacilityRole role,
        UserId createdByUserId,
        DateTimeOffset now) =>
        Issue(facilityId, role, createdByUserId, grantsFacilityCreation: false, now);

    /// <summary>
    /// Issues the operator's bootstrap invitation: <see cref="FacilityRole.Administrator"/>, no
    /// creator, and granting <see cref="User.CanCreateFacilities"/> (ADR-0015).
    /// </summary>
    internal static (FacilityInvitation Invitation, string Token) IssueBootstrap(
        FacilityId facilityId,
        DateTimeOffset now) =>
        Issue(facilityId, FacilityRole.Administrator, createdByUserId: null, grantsFacilityCreation: true, now);

    private static (FacilityInvitation Invitation, string Token) Issue(
        FacilityId facilityId,
        FacilityRole role,
        UserId? createdByUserId,
        bool grantsFacilityCreation,
        DateTimeOffset now)
    {
        if (!Enum.IsDefined(role))
        {
            throw new ArgumentOutOfRangeException(nameof(role), "The facility role is not defined.");
        }

        Span<byte> randomBytes = stackalloc byte[TokenByteLength];
        RandomNumberGenerator.Fill(randomBytes);
        var token = Base64Url.EncodeToString(randomBytes);

        var invitation = new FacilityInvitation(FacilityInvitationId.New())
        {
            FacilityId = facilityId,
            Role = role,
            TokenHash = HashToken(token),
            CreatedByUserId = createdByUserId,
            GrantsFacilityCreation = grantsFacilityCreation,
            CreatedAt = now,
            ExpiresAt = now.Add(Validity),
        };

        return (invitation, token);
    }

    /// <summary>
    /// Computes the lowercase hex-encoded SHA-256 hash of a raw invitation <paramref name="token"/>.
    /// </summary>
    public static string HashToken(string token)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(token);
        var bytes = Encoding.UTF8.GetBytes(token.Trim());
        return Convert.ToHexStringLower(SHA256.HashData(bytes));
    }

    /// <summary>
    /// Whether this invitation has not yet been accepted and has not expired as of <paramref name="now"/>.
    /// </summary>
    public bool IsPending(DateTimeOffset now) =>
        AcceptedAt is null && now < ExpiresAt;

    /// <summary>
    /// Accepts the invitation for <paramref name="user"/>, adding them to
    /// <paramref name="facility"/> with <see cref="Role"/> and marking the invitation spent. If
    /// <see cref="GrantsFacilityCreation"/>, also grants <paramref name="user"/>
    /// <see cref="User.CanCreateFacilities"/>.
    /// </summary>
    /// <exception cref="AlreadyFacilityMemberException">
    /// <paramref name="user"/> is already a member of <paramref name="facility"/>, whether the
    /// invitation is pending or was accepted, by them or by someone else.
    /// </exception>
    /// <exception cref="InvitationUsedException">
    /// The invitation has already been accepted, and <paramref name="user"/> is not a member.
    /// </exception>
    /// <exception cref="InvitationExpiredException">
    /// Nobody accepted the invitation before it expired, as of <paramref name="now"/>.
    /// </exception>
    public void Accept(Facility facility, User user, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(facility);
        ArgumentNullException.ThrowIfNull(user);

        if (facility.Id != FacilityId)
        {
            throw new ArgumentException("The facility does not match the invitation.", nameof(facility));
        }

        if (AcceptedAt is not null)
        {
            // Whoever used the link may open it again, e.g. because the first answer was lost.
            throw facility.IsMember(user.Id)
                ? new AlreadyFacilityMemberException(facility.Id)
                : new InvitationUsedException();
        }

        if (!IsPending(now))
        {
            throw new InvitationExpiredException();
        }

        facility.AddInvitedMember(user.Id, Role);

        if (GrantsFacilityCreation)
        {
            user.GrantFacilityCreation();
        }

        AcceptedAt = now;
        AcceptedByUserId = user.Id;
    }
}
