using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Frontend;

/// <summary>
/// Builds links to pages of the web frontend.
/// </summary>
internal sealed class FrontendLinks(IOptions<FrontendSettings> settings)
{
    private readonly string _baseUrl = settings.Value.BaseUrl!;

    /// <summary>
    /// The link that accepts an invitation. The token is in the fragment, which browsers never
    /// send to a server (ADR-0021). The link is as secret as the token: never log it.
    /// </summary>
    public string AcceptInvitation(string token) =>
        $"{_baseUrl}/invitations/accept#token={Uri.EscapeDataString(token)}";
}
