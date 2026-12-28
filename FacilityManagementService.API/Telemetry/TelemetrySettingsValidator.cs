using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Telemetry;

/// <summary>
/// Checks <see cref="TelemetrySettings"/>, so an environment that should send telemetry but
/// can't fails to start instead of running unobserved.
/// </summary>
internal sealed class TelemetrySettingsValidator : IValidateOptions<TelemetrySettings>
{
    public ValidateOptionsResult Validate(string? name, TelemetrySettings settings)
    {
        const string section = TelemetrySettings.SectionName;

        if (!Enum.IsDefined(settings.Exporter))
        {
            // A number the binder accepts but no member is defined for, e.g. "7".
            return ValidateOptionsResult.Fail(
                $"{section}:Exporter '{settings.Exporter}' is not supported; " +
                $"one of: {string.Join(", ", Enum.GetNames<TelemetryExporter>())}.");
        }

        if (settings.Exporter == TelemetryExporter.AzureMonitor &&
            string.IsNullOrWhiteSpace(settings.ApplicationInsightsConnectionString))
        {
            return ValidateOptionsResult.Fail(
                $"{section}:{nameof(TelemetrySettings.ApplicationInsightsConnectionString)} is required " +
                "for the AzureMonitor exporter.");
        }

        return ValidateOptionsResult.Success;
    }
}
