namespace FacilityManagementService.API.Telemetry;

/// <summary>
/// Where the API sends its telemetry, bound from the <c>Telemetry</c> section (e.g.
/// <c>Telemetry__Exporter</c> in the environment). The instrumentation is the same whichever
/// exporter is chosen (ADR-0007, constraint 7).
/// </summary>
internal sealed class TelemetrySettings
{
    public const string SectionName = "Telemetry";

    public TelemetryExporter Exporter { get; set; } = TelemetryExporter.None;

    /// <summary>
    /// The connection string of the Application Insights resource, for
    /// <see cref="TelemetryExporter.AzureMonitor"/>.
    /// </summary>
    public string? ApplicationInsightsConnectionString { get; set; }
}

internal enum TelemetryExporter
{
    /// <summary>No telemetry is collected.</summary>
    None,

    /// <summary>Application Insights, used on Azure (ADR-0006).</summary>
    AzureMonitor,

    /// <summary>
    /// An OpenTelemetry collector, configured by the standard <c>OTEL_EXPORTER_OTLP_*</c> settings.
    /// </summary>
    Otlp,
}
