using System.Collections.Concurrent;
using System.IO.Compression;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace FacilityManagementService.IntegrationTests.Telemetry;

/// <summary>
/// A local HTTP server that stands in for Application Insights or an OpenTelemetry collector and
/// keeps every payload, so a test sees exactly what would leave the API.
/// </summary>
internal sealed class TelemetryCollector : IAsyncDisposable
{
    private readonly WebApplication _app;
    private readonly ConcurrentQueue<string> _payloads = new();

    private TelemetryCollector(WebApplication app) => _app = app;

    public string Address => _app.Urls.Single();

    public static async Task<TelemetryCollector> StartAsync(CancellationToken cancellationToken)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.UseUrls("http://127.0.0.1:0");

        var collector = new TelemetryCollector(builder.Build());
        collector._app.Run(collector.ReceiveAsync);
        await collector._app.StartAsync(cancellationToken);

        return collector;
    }

    /// <summary>
    /// Everything received. Text in the binary OTLP format is plain UTF-8, so it can be searched
    /// like the JSON of Application Insights.
    /// </summary>
    public string Received() => string.Join('\n', _payloads);

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    private async Task ReceiveAsync(HttpContext context)
    {
        using var body = new MemoryStream();
        await context.Request.Body.CopyToAsync(body);
        body.Position = 0;

        Stream content = context.Request.Headers.ContentEncoding == "gzip"
            ? new GZipStream(body, CompressionMode.Decompress)
            : body;
        using var reader = new StreamReader(content, Encoding.UTF8);
        _payloads.Enqueue(await reader.ReadToEndAsync());

        // What Application Insights answers; the OTLP exporter only looks at the status.
        await context.Response.WriteAsJsonAsync(new { itemsReceived = 1, itemsAccepted = 1, errors = Array.Empty<object>() });
    }
}
