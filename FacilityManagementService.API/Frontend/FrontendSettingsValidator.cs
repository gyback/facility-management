using FacilityManagementService.API.Http.Cors;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Frontend;

/// <summary>
/// Checks <see cref="FrontendSettings"/>, so a missing or malformed base URL fails before a
/// single-use invitation is issued with a link that does not work.
/// </summary>
internal sealed class FrontendSettingsValidator : IValidateOptions<FrontendSettings>
{
    public ValidateOptionsResult Validate(string? name, FrontendSettings settings)
    {
        const string key = $"{FrontendSettings.SectionName}:{nameof(FrontendSettings.BaseUrl)}";

        if (string.IsNullOrWhiteSpace(settings.BaseUrl))
        {
            return ValidateOptionsResult.Fail($"{key} is required.");
        }

        return CorsSettingsValidator.IsOrigin(settings.BaseUrl)
            ? ValidateOptionsResult.Success
            : ValidateOptionsResult.Fail(
                $"{key} '{settings.BaseUrl}' is not an origin; " +
                "use the form https://app.example.com, in lower case, without a path or trailing slash.");
    }
}
