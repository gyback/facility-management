using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.IntegrationTests.Http;

/// <summary>
/// Idempotent <c>POST</c>s through the real API and SQL Server (ADR-0017, ADR-0019): the
/// middleware, <c>IdempotencyContext</c>, the command decorators, the unit of work's marker and
/// encrypted result, the lookup and the replayed endpoint response, together.
/// </summary>
public sealed class IdempotentReplayTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    private ApiHost _api = null!;
    private HttpClient _client = null!;
    private User _user = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await ApiHost.StartAsync(sqlServer, TestContext.Current.CancellationToken);

        try
        {
            _user = await _api.SeedRegisteredUserAsync(TestContext.Current.CancellationToken);
            _client = _api.CreateClient();
        }
        catch
        {
            // xUnit does not dispose a test class whose InitializeAsync throws.
            await _api.DisposeAsync();
            throw;
        }
    }

    public async ValueTask DisposeAsync()
    {
        _client.Dispose();
        await _api.DisposeAsync();
    }

    [Fact]
    public async Task An_authenticated_request_reaches_the_api_as_the_seeded_user()
    {
        var profile = await _client.GetFromJsonAsync<JsonElement>("/users/me", TestContext.Current.CancellationToken);

        Assert.True(profile.GetProperty("isRegistered").GetBoolean());
        Assert.Equal(_user.Id.Value, profile.GetProperty("userId").GetGuid());
        Assert.True(profile.GetProperty("canCreateFacilities").GetBoolean());
    }

    [Fact]
    public async Task A_replayed_create_facility_returns_the_first_response_and_creates_one_facility()
    {
        var key = NewKey();
        const string body = """{"name":"Summer House","capacity":10}""";

        using var first = await PostAsync("/facilities", key, body);
        using var replay = await PostAsync("/facilities", key, body);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, replay.StatusCode);
        Assert.NotNull(first.Headers.Location);
        Assert.Equal(first.Headers.Location, replay.Headers.Location);

        var firstBody = await ReadBodyAsync(first);
        Assert.Equal(firstBody, await ReadBodyAsync(replay));

        var id = JsonDocument.Parse(firstBody).RootElement.GetProperty("id").GetGuid();
        Assert.Equal($"/facilities/{id}", first.Headers.Location.OriginalString);

        await using var context = _api.Database.CreateContext();
        var facility = Assert.Single(await context.Set<Facility>().ToListAsync(TestContext.Current.CancellationToken));
        Assert.Equal(id, facility.Id.Value);
    }

    [Fact]
    public async Task The_same_key_with_a_different_body_is_rejected_as_reused()
    {
        var key = NewKey();

        using var first = await PostAsync("/facilities", key, """{"name":"Summer House","capacity":10}""");
        using var reused = await PostAsync("/facilities", key, """{"name":"Winter Cabin","capacity":4}""");

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, reused.StatusCode);
        Assert.Equal("application/problem+json", reused.Content.Headers.ContentType?.MediaType);

        var problem = JsonDocument.Parse(await ReadBodyAsync(reused)).RootElement;
        Assert.Equal("idempotency-key-reused", problem.GetProperty("code").GetString());

        await using var context = _api.Database.CreateContext();
        var facility = Assert.Single(await context.Set<Facility>().ToListAsync(TestContext.Current.CancellationToken));
        Assert.Equal("Summer House", facility.Name);
    }

    [Fact]
    public async Task A_replayed_invitation_returns_the_same_token_which_is_not_stored_in_plain_text()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        using var created = await PostAsync("/facilities", NewKey(), """{"name":"Summer House","capacity":10}""");
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var invitationsUrl = $"{created.Headers.Location}/invitations";

        var key = NewKey();
        const string body = """{"role":"member"}""";

        using var first = await PostAsync(invitationsUrl, key, body);
        using var replay = await PostAsync(invitationsUrl, key, body);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, replay.StatusCode);
        Assert.NotNull(first.Headers.Location);
        Assert.Equal(first.Headers.Location, replay.Headers.Location);

        var firstBody = await ReadBodyAsync(first);
        Assert.Equal(firstBody, await ReadBodyAsync(replay));

        var token = JsonDocument.Parse(firstBody).RootElement.GetProperty("token").GetString();
        Assert.False(string.IsNullOrEmpty(token));

        await using var context = _api.Database.CreateContext();
        Assert.Single(await context.Set<FacilityInvitation>().ToListAsync(cancellationToken));

        // One stored result for the facility and one for the invitation; neither holds the token.
        var storedResults = await context.Set<CommandMarker>()
            .Where(marker => marker.ProtectedResult != null)
            .Select(marker => marker.ProtectedResult!)
            .ToListAsync(cancellationToken);
        Assert.Equal(2, storedResults.Count);
        Assert.All(storedResults, result => Assert.DoesNotContain(token, result));
    }

    private static string NewKey() => Guid.NewGuid().ToString();

    /// <summary>Sends <paramref name="json"/> as the exact bytes of the body, as a retry would.</summary>
    private Task<HttpResponseMessage> PostAsync(string url, string key, string json)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json"),
        };
        request.Headers.Add("Idempotency-Key", key);

        return _client.SendAsync(request, TestContext.Current.CancellationToken);
    }

    private static Task<string> ReadBodyAsync(HttpResponseMessage response) =>
        response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
}
