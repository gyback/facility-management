using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using FacilityManagementService.API.Tests.Http.Authentication;
using FacilityManagementService.IntegrationTests.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

namespace FacilityManagementService.IntegrationTests.Telemetry;

/// <summary>
/// What the API sends to a real exporter's endpoint (ADR-0007). Telemetry providers listen to the
/// whole process, so a payload can also hold telemetry of tests that run at the same time.
/// Assertions therefore look for values that are unique to the test.
/// </summary>
public sealed class TelemetryTests(SqlServerFixture sqlServer)
{
    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("AzureMonitor")]
    [InlineData("Otlp")]
    public async Task Secrets_and_what_users_write_are_never_sent(string exporter)
    {
        await using var collector = await TelemetryCollector.StartAsync(CancellationToken);

        // SQL Server's truncation error, provoked below, quotes the start of the value.
        var note = $"note-{Guid.NewGuid():N}";
        var quotedNote = note[..20];
        var comment = $"comment-{Guid.NewGuid():N}";
        var editedComment = $"edited-{Guid.NewGuid():N}";
        var malformed = $"malformed-{Guid.NewGuid():N}";
        var accessToken = TestTokens.Issue();
        var rejectedAccessToken = TestTokens.Issue() + "tampered";
        string invitationToken;
        string received;

        await using (var api = await StartApiAsync(exporter, collector))
        {
            await api.SeedRegisteredUserAsync(CancellationToken);
            using var client = api.CreateClient(accessToken);
            using var rejectedClient = api.CreateClient(rejectedAccessToken);

            var facility = await SendAsync(client, HttpMethod.Post, "/facilities", new { name = "Lake Cabin", capacity = 4 });
            var facilityUrl = $"/facilities/{facility.GetProperty("id").GetGuid()}";

            var invitation = await SendAsync(client, HttpMethod.Post, $"{facilityUrl}/invitations", new { role = "member" });
            invitationToken = invitation.GetProperty("token").GetString()!;
            await SendAsync(
                client, HttpMethod.Post, "/invitations/accept", new { token = invitationToken }, HttpStatusCode.Conflict);

            var stay = await SendAsync(client, HttpMethod.Post, $"{facilityUrl}/stays", new
            {
                arrival = "2027-07-10",
                departure = "2027-07-12",
                partySize = 2,
                status = "confirmed",
                isExclusive = false,
                note,
            });
            var stayUrl = $"/stays/{stay.GetProperty("id").GetGuid()}";

            var posted = await SendAsync(client, HttpMethod.Post, $"{stayUrl}/comments", new { body = comment });
            await SendAsync(
                client,
                HttpMethod.Put,
                $"{stayUrl}/comments/{posted.GetProperty("id").GetGuid()}",
                new { body = editedComment });
            await SendAsync(client, HttpMethod.Put, $"{stayUrl}/note", malformed, HttpStatusCode.BadRequest);
            await SendAsync(rejectedClient, HttpMethod.Get, "/users/me", null, HttpStatusCode.Unauthorized);

            await using (var context = api.Database.CreateContext())
            {
                await context.Database.ExecuteSqlRawAsync(
                    "UPDATE Stays SET Note = NULL; ALTER TABLE Stays ALTER COLUMN Note nvarchar(20) NULL;",
                    CancellationToken);
            }

            var problem = await SendAsync(
                client, HttpMethod.Put, $"{stayUrl}/note", new { note }, HttpStatusCode.InternalServerError);
            var traceId = problem.GetProperty("traceId").GetString()!.Split('-')[1];

            // The failure that quotes the note must reach the telemetry, or its absence proves
            // nothing. These are the last log and the last trace; the trace id is binary in OTLP.
            received = await FlushAsync(
                api,
                collector,
                "Microsoft.Data.SqlClient.SqlException (SQL error 2628)",
                "The request failed with an unhandled exception",
                $"{stayUrl}/note",
                "http.server.request.duration",
                exporter == "AzureMonitor" ? traceId : "");
        }

        Assert.All(
            [invitationToken, accessToken, rejectedAccessToken, quotedNote, comment, editedComment, malformed],
            secret => Assert.DoesNotContain(secret, received));
    }

    [Theory]
    [InlineData("AzureMonitor")]
    [InlineData("Otlp")]
    public async Task Requests_and_database_calls_are_traced_and_measured_but_not_health_probes(string exporter)
    {
        await using var collector = await TelemetryCollector.StartAsync(CancellationToken);
        var facilityId = Guid.NewGuid();
        var last = Guid.NewGuid();
        var probe = $"/health/{Guid.NewGuid()}";

        await using (var api = await StartApiAsync(exporter, collector))
        {
            await api.SeedRegisteredUserAsync(CancellationToken);
            using var client = api.CreateClient();

            // A caller can't opt out of tracing.
            client.DefaultRequestHeaders.Add("traceparent", "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00");

            await SendAsync(client, HttpMethod.Get, $"/facilities/{facilityId}", null, HttpStatusCode.NotFound);
            using var probed = await client.GetAsync(probe, CancellationToken);

            await SendAsync(client, HttpMethod.Get, $"/facilities/{last}", null, HttpStatusCode.NotFound);

            // The requests' traces, a query's, both metrics, and the handler's log.
            await FlushAsync(
                api,
                collector,
                $"/facilities/{facilityId}",
                $"/facilities/{last}",
                "FROM [Facilities]",
                "http.server.request.duration",
                "db.client.operation.duration",
                "Refused {MessageName}");
        }

        // Read after the API has stopped: a flush leaves out the exporter's own metrics.
        var received = collector.Received();
        Assert.DoesNotContain(probe, received);
        Assert.DoesNotContain("http.server.active_requests", received);
        Assert.DoesNotContain("requests/duration", received);
        Assert.DoesNotContain("dependencies/duration", received);
    }

    private Task<ApiHost> StartApiAsync(string exporter, TelemetryCollector collector) =>
        ApiHost.StartAsync(sqlServer, CancellationToken, new Dictionary<string, string?>
        {
            ["Telemetry:Exporter"] = exporter,
            ["Telemetry:ApplicationInsightsConnectionString"] =
                // A fixed key, because the exporter keeps a folder on disk for each one.
                $"InstrumentationKey=6f1c9d0e-4b9a-4f57-9c1e-2a4b8f3d7e10;IngestionEndpoint={collector.Address}",
            ["OTEL_EXPORTER_OTLP_ENDPOINT"] = collector.Address,
            ["OTEL_EXPORTER_OTLP_PROTOCOL"] = "http/protobuf",
        });

    /// <summary>
    /// Sends everything collected so far and waits until <paramref name="expected"/> has arrived. A
    /// flush can return while its last batch is still on its way. Each signal is sent in order, so
    /// once its last item has arrived, everything before it has too.
    /// </summary>
    private static async Task<string> FlushAsync(ApiHost api, TelemetryCollector collector, params string[] expected)
    {
        api.Services.GetRequiredService<TracerProvider>().ForceFlush();
        api.Services.GetRequiredService<MeterProvider>().ForceFlush();
        api.Services.GetRequiredService<LoggerProvider>().ForceFlush();

        var deadline = DateTime.UtcNow.AddSeconds(30);

        while (DateTime.UtcNow < deadline && !expected.All(collector.Received().Contains))
        {
            await Task.Delay(50, CancellationToken);
        }

        var received = collector.Received();
        Assert.All(expected, text => Assert.Contains(text, received));

        return received;
    }

    /// <summary>Sends <paramref name="body"/> as JSON, or as it is when it is a string.</summary>
    private static async Task<JsonElement> SendAsync(
        HttpClient client,
        HttpMethod method,
        string url,
        object? body,
        HttpStatusCode? expectedStatus = null)
    {
        using var request = new HttpRequestMessage(method, url);
        request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        request.Content = body switch
        {
            null => null,
            string text => new StringContent(text, Encoding.UTF8, MediaTypeHeaderValue.Parse("application/json")),
            _ => JsonContent.Create(body),
        };

        using var response = await client.SendAsync(request, CancellationToken);
        var content = await response.Content.ReadAsStringAsync(CancellationToken);

        Assert.True(
            expectedStatus is null ? response.IsSuccessStatusCode : response.StatusCode == expectedStatus,
            $"{method} {url} answered {(int)response.StatusCode}: {content}");

        return JsonSerializer.Deserialize<JsonElement>(content);
    }
}
