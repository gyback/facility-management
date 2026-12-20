namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// The keys that encrypt stored command results in <c>CommandMarkers.ProtectedResult</c>
/// (ADR-0019), bound from the <c>CommandResults</c> configuration section, e.g.
/// <c>CommandResults__CurrentKeyId</c> and <c>CommandResults__Keys__{id}</c> in the environment
/// (ADR-0007, constraint 1).
/// </summary>
internal sealed class CommandResultProtectionOptions
{
    public const string SectionName = "CommandResults";

    /// <summary>The id, in <see cref="Keys"/>, of the key that encrypts new results.</summary>
    public string? CurrentKeyId { get; set; }

    /// <summary>
    /// Base64-encoded 256-bit AES keys by id. Results stored under a key stay readable only while
    /// its id is listed here, so a replaced key is kept for one idempotency key lifetime (24 hours).
    /// </summary>
    public Dictionary<string, string> Keys { get; set; } = [];
}
