using System.Diagnostics.Metrics;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.Metrics.Testing;

namespace FacilityManagementService.API.Tests.Telemetry;

public sealed class HealthProbeMetricsTests
{
    [Fact]
    public async Task Health_probes_are_not_measured()
    {
        await using var app = await TestHost.StartAsync(endpoints =>
        {
            endpoints.MapGet("/health/live", () => Results.Ok()).AllowAnonymous();
            endpoints.MapGet("/other", () => Results.Ok()).AllowAnonymous();
        });
        using var durations = new MetricCollector<double>(
            app.Services.GetRequiredService<IMeterFactory>(),
            "Microsoft.AspNetCore.Hosting",
            "http.server.request.duration");
        using var client = app.CreateClient();

        using var probe = await client.GetAsync("/health/live", TestContext.Current.CancellationToken);
        using var other = await client.GetAsync("/other", TestContext.Current.CancellationToken);
        await durations.WaitForMeasurementsAsync(1, TestContext.Current.CancellationToken);

        var measurement = Assert.Single(durations.GetMeasurementSnapshot());
        Assert.Equal("/other", measurement.Tags["http.route"]);
    }
}
