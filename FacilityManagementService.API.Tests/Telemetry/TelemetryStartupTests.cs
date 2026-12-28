using FacilityManagementService.API.Telemetry;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

namespace FacilityManagementService.API.Tests.Telemetry;

public sealed class TelemetryStartupTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("None")]
    public async Task Without_an_exporter_nothing_is_collected(string? exporter)
    {
        await using var app = Build(exporter);

        Assert.Null(app.Services.GetService<TracerProvider>());
        Assert.Null(app.Services.GetService<MeterProvider>());
        Assert.Null(app.Services.GetService<LoggerProvider>());
    }

    [Theory]
    [InlineData("AzureMonitor", "InstrumentationKey=6f1c9d0e-4b9a-4f57-9c1e-2a4b8f3d7e10")]
    [InlineData("Otlp", null)]
    public async Task With_an_exporter_traces_metrics_and_logs_are_collected(string exporter, string? connectionString)
    {
        await using var app = Build(exporter, connectionString);

        Assert.NotNull(app.Services.GetService<TracerProvider>());
        Assert.NotNull(app.Services.GetService<MeterProvider>());
        Assert.NotNull(app.Services.GetService<LoggerProvider>());
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    public void Azure_monitor_needs_a_connection_string(string? connectionString)
    {
        var exception = Assert.Throws<OptionsValidationException>(() => Build("AzureMonitor", connectionString));

        Assert.Equal(
            ["Telemetry:ApplicationInsightsConnectionString is required for the AzureMonitor exporter."],
            exception.Failures);
    }

    [Fact]
    public void An_undefined_exporter_is_rejected()
    {
        var exception = Assert.Throws<OptionsValidationException>(() => Build("7"));

        Assert.Equal(
            ["Telemetry:Exporter '7' is not supported; one of: None, AzureMonitor, Otlp."],
            exception.Failures);
    }

    private static WebApplication Build(string? exporter, string? connectionString = null)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Telemetry:Exporter"] = exporter,
            ["Telemetry:ApplicationInsightsConnectionString"] = connectionString,
        });

        return builder.AddTelemetry().Build();
    }
}
