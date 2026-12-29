using Azure.Monitor.OpenTelemetry.Exporter;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Extensions.Options;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace FacilityManagementService.API.Telemetry;

internal static class TelemetryExtensions
{
    public const string ServiceName = "facility-management-api";

    /// <summary>
    /// Sends traces, metrics and logs through OpenTelemetry to the exporter chosen in the
    /// <c>Telemetry</c> section (ADR-0007). Without an exporter, nothing is registered.
    /// </summary>
    /// <remarks>
    /// The section is read here rather than when the host starts, because it decides what to
    /// register. An invalid one therefore fails here.
    /// </remarks>
    public static WebApplicationBuilder AddTelemetry(this WebApplicationBuilder builder)
    {
        var settings = builder.Configuration.GetSection(TelemetrySettings.SectionName).Get<TelemetrySettings>() ?? new();
        var validation = new TelemetrySettingsValidator().Validate(name: null, settings);

        if (validation.Failed)
        {
            throw new OptionsValidationException(
                TelemetrySettings.SectionName, typeof(TelemetrySettings), validation.Failures);
        }

        if (settings.Exporter == TelemetryExporter.None)
        {
            return builder;
        }

        builder.Services.AddOpenTelemetry()
            .ConfigureResource(resource => resource.AddService(ServiceName))
            .WithTracing(tracing =>
            {
                tracing
                    .AddAspNetCoreInstrumentation(options =>
                        options.Filter = context => !IsHealthProbe(context.Request))
                    .AddSqlClientInstrumentation();
                AddExporter(tracing, settings);
            })
            .WithMetrics(metrics =>
            {
                // Only the two durations: every other series would take a share of the daily cap.
                metrics
                    .AddMeter("Microsoft.AspNetCore.Hosting")
                    .AddView("http.server.active_requests", MetricStreamConfiguration.Drop)
                    .AddSqlClientInstrumentation();
                AddExporter(metrics, settings);
            })
            .WithLogging(logging =>
            {
                logging.AddProcessor(new ExceptionRedactionProcessor());
                AddExporter(logging, settings);
            });

        return builder;
    }

    /// <summary>Leaves the health probes out of the request metrics, as the filter does for traces.</summary>
    public static IApplicationBuilder UseHealthProbeMetricsFilter(this IApplicationBuilder app) =>
        app.Use((context, next) =>
        {
            if (IsHealthProbe(context.Request) && context.Features.Get<IHttpMetricsTagsFeature>() is { } metrics)
            {
                metrics.MetricsDisabled = true;
            }

            return next(context);
        });

    private static bool IsHealthProbe(HttpRequest request) => request.Path.StartsWithSegments("/health");

    private static void AddExporter(TracerProviderBuilder tracing, TelemetrySettings settings)
    {
        if (settings.Exporter == TelemetryExporter.AzureMonitor)
        {
            // Sets its own sampler, which also ignores the caller's decision.
            tracing.AddAzureMonitorTraceExporter(options => Configure(options, settings));
            return;
        }

        // The API is public, so a caller's traceparent header must not switch tracing off.
        tracing
            .SetSampler(new ParentBasedSampler(
                new AlwaysOnSampler(), remoteParentNotSampled: new AlwaysOnSampler()))
            .AddOtlpExporter();
    }

    private static void AddExporter(MeterProviderBuilder metrics, TelemetrySettings settings)
    {
        if (settings.Exporter == TelemetryExporter.AzureMonitor)
        {
            metrics.AddAzureMonitorMetricExporter(options => Configure(options, settings));
            return;
        }

        metrics.AddOtlpExporter();
    }

    private static void AddExporter(LoggerProviderBuilder logging, TelemetrySettings settings)
    {
        if (settings.Exporter == TelemetryExporter.AzureMonitor)
        {
            logging.AddAzureMonitorLogExporter(options => Configure(options, settings));
            return;
        }

        logging.AddOtlpExporter();
    }

    private static void Configure(AzureMonitorExporterOptions options, TelemetrySettings settings)
    {
        options.ConnectionString = settings.ApplicationInsightsConnectionString;

        // Keeps every trace, so a failed request can always be found. The default limits traces per
        // second, which drops most of the requests a screen sends at once.
        options.TracesPerSecond = null;
        options.SamplingRatio = 1;

        // Would drop every log written during a request: version 1.10.0 doesn't recognise a sampled
        // trace whose flags also say that its id is random, which .NET sets.
        options.EnableTraceBasedLogsSampler = false;

        // A second copy of the request and database call durations, taken from the traces.
        options.EnableStandardMetrics = false;

        // Sent every minute, even when nothing happens.
        options.EnablePerformanceCounters = false;
        options.EnableLiveMetrics = false;
    }
}
