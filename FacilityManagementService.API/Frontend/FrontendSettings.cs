namespace FacilityManagementService.API.Frontend;

/// <summary>
/// Where the web frontend is served, bound from the <c>Frontend</c> section (e.g.
/// <c>Frontend__BaseUrl</c> in the environment). Links given to people point there (ADR-0021).
/// </summary>
internal sealed class FrontendSettings
{
    public const string SectionName = "Frontend";

    /// <summary>
    /// The frontend's origin, such as <c>https://app.example.com</c>, without a path or trailing
    /// slash.
    /// </summary>
    public string? BaseUrl { get; set; }
}
