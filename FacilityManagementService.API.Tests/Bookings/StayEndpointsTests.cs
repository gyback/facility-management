using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FacilityManagementService.API.Bookings;
using FacilityManagementService.API.Tests.Users;
using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;

namespace FacilityManagementService.API.Tests.Bookings;

public sealed class StayEndpointsTests : IAsyncLifetime
{
    private static readonly FacilityId SampleFacilityId =
        FacilityId.From(Guid.Parse("01933b4a-8c10-7000-8000-000000000010"));
    private static readonly StayId SampleStayId =
        StayId.From(Guid.Parse("01933b4a-8c10-7000-8000-000000000040"));
    private static readonly CommentId SampleCommentId =
        CommentId.From(Guid.Parse("01933b4a-8c10-7000-8000-000000000050"));
    private static readonly StayId ConflictingStayId =
        StayId.From(Guid.Parse("01933b4a-8c10-7000-8000-000000000041"));
    private static readonly UserId SampleUserId =
        UserId.From(Guid.Parse("01933b4a-8c10-7000-8000-000000000030"));
    private static readonly DateOnly July10 = new(2027, 7, 10);
    private static readonly DateTimeOffset PostedAt = new(2027, 6, 1, 14, 0, 0, TimeSpan.FromHours(2));

    private readonly List<object> _received = [];

    private WebApplication _app = null!;
    private HttpClient _client = null!;

    public async ValueTask InitializeAsync()
    {
        IReadOnlyList<Warning> capacityWarning = [new CapacityExceededWarning([July10, July10.AddDays(1)], 12)];

        _app = await TestHost.StartAsync(
            app => app.MapStayEndpoints(),
            configureServices: services =>
            {
                Command<CreateStay, Outcome<StayId>>(services, new Outcome<StayId>(SampleStayId, capacityWarning));
                Command<RescheduleStay, Outcome<Unit>>(services, new Outcome<Unit>(Unit.Value, capacityWarning));
                Command<SetStayPartySize, Outcome<Unit>>(services, new Outcome<Unit>(Unit.Value));
                Command<SetStayStatus, Unit>(services, Unit.Value);
                services.AddScoped<ICommandHandler<SetStayExclusive, Unit>>(_ =>
                    new DelegateCommandHandler<SetStayExclusive, Unit>((command, _) =>
                    {
                        _received.Add(command);
                        return command.StayId == ConflictingStayId
                            ? throw new ExclusiveStayOverlapsException([July10, July10.AddDays(1)])
                            : Task.FromResult(Unit.Value);
                    }));
                Command<SetStayNote, Unit>(services, Unit.Value);
                Command<DeleteStay, Unit>(services, Unit.Value);
                Command<PostStayComment, CommentId>(services, SampleCommentId);
                Command<EditStayComment, Unit>(services, Unit.Value);
                Command<DeleteStayComment, Unit>(services, Unit.Value);

                Query<GetStays, StayCalendar>(services, query => new StayCalendar(
                    query.FacilityId,
                    "Lake Cabin",
                    12,
                    [
                        new StaySummary(SampleStayId, SampleUserId, "Alice", July10, July10.AddDays(2), 4, StayStatus.Tentative, false, null),
                    ],
                    [new NightOccupancy(July10, 4), new NightOccupancy(July10.AddDays(1), 4)]));
                Query<GetStay, StayDetails>(services, query => new StayDetails(
                    query.StayId,
                    SampleFacilityId,
                    SampleUserId,
                    "Alice",
                    July10,
                    July10.AddDays(2),
                    4,
                    StayStatus.Confirmed,
                    true,
                    "Bringing the dog",
                    PostedAt,
                    null,
                    null));
                Query<GetDeletedStays, IReadOnlyList<DeletedStaySummary>>(services, _ =>
                [
                    new DeletedStaySummary(SampleStayId, SampleUserId, "Alice", July10, July10.AddDays(2), PostedAt, SampleUserId, "Alice"),
                ]);
                Query<GetStayComments, IReadOnlyList<CommentView>>(services, _ =>
                [
                    new CommentView(SampleCommentId, SampleUserId, "Alice", "Hello", PostedAt, PostedAt.AddHours(1), false, false),
                    new CommentView(CommentId.New(), SampleUserId, "Alice", null, PostedAt, null, true, true),
                ]);
                Query<GetStayCommentVersions, IReadOnlyList<CommentVersion>>(services, _ =>
                [
                    new CommentVersion("Hello", PostedAt.AddHours(1)),
                    new CommentVersion("Helo", PostedAt),
                ]);
                Query<GetStayCommentHistoryForModerator, ModeratedCommentThread>(services, _ => new ModeratedCommentThread(
                    null,
                    null,
                    null,
                    [
                        new ModeratedComment(
                            SampleCommentId,
                            SampleUserId,
                            "Alice",
                            PostedAt,
                            null,
                            PostedAt.AddHours(2),
                            SampleUserId,
                            "Alice",
                            [new CommentVersion("Deleted words", PostedAt)]),
                    ]));
            });
        _client = _app.CreateClient();
    }

    public async ValueTask DisposeAsync()
    {
        _client.Dispose();
        await _app.DisposeAsync();
    }

    [Fact]
    public async Task Create_stay_returns_201_with_location_and_the_capacity_warning()
    {
        using var request = Post(
            $"/facilities/{SampleFacilityId.Value}/stays",
            new { arrival = "2027-07-10", departure = "2027-07-12", partySize = 4, status = "tentative", isExclusive = true, note = "Hi" });
        using var response = await _client.SendAsync(request, Token);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal($"/stays/{SampleStayId.Value}", response.Headers.Location?.OriginalString);
        Assert.Equal(
            new CreateStay(SampleFacilityId, July10, July10.AddDays(2), 4, StayStatus.Tentative, true, "Hi"),
            Received<CreateStay>());

        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Token);
        Assert.Equal(SampleStayId.Value, body.GetProperty("id").GetGuid());
        AssertCapacityWarning(body);
    }

    [Fact]
    public async Task Get_stays_binds_the_range_from_the_query_string_and_writes_dates_as_plain_dates()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>(
            $"/facilities/{SampleFacilityId.Value}/stays?from=2027-07-01&to=2027-08-01",
            Token);

        Assert.Equal(new GetStays(SampleFacilityId, new DateOnly(2027, 7, 1), new DateOnly(2027, 8, 1)), Received<GetStays>());
        Assert.Equal("Lake Cabin", body.GetProperty("facilityName").GetString());
        Assert.Equal(12, body.GetProperty("capacity").GetInt32());

        var stay = Assert.Single(body.GetProperty("stays").EnumerateArray());
        Assert.Equal(SampleStayId.Value, stay.GetProperty("id").GetGuid());
        Assert.Equal("Alice", stay.GetProperty("ownerDisplayName").GetString());
        Assert.Equal("2027-07-10", stay.GetProperty("arrival").GetString());
        Assert.Equal("2027-07-12", stay.GetProperty("departure").GetString());
        Assert.Equal("tentative", stay.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, stay.GetProperty("note").ValueKind);

        var nights = body.GetProperty("nights").EnumerateArray().ToArray();
        Assert.Equal("2027-07-10", nights[0].GetProperty("night").GetString());
        Assert.Equal(4, nights[0].GetProperty("people").GetInt32());
    }

    [Theory]
    [InlineData("status")]
    [InlineData("exclusive")]
    [InlineData("party-size")]
    [InlineData("note")]
    public async Task Put_without_the_value_is_a_malformed_request(string field)
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, $"/stays/{SampleStayId.Value}/{field}")
        {
            Content = JsonContent.Create(new { }),
        };

        await Http.Problems.ProblemResponseTests.SendForProblemAsync(_client, request, HttpStatusCode.BadRequest, "malformed-request");
        Assert.Empty(_received);
    }

    [Fact]
    public async Task Create_stay_without_status_or_exclusive_flag_is_a_malformed_request()
    {
        using var request = Post(
            $"/facilities/{SampleFacilityId.Value}/stays",
            new { arrival = "2027-07-10", departure = "2027-07-13", partySize = 4 });

        await Http.Problems.ProblemResponseTests.SendForProblemAsync(_client, request, HttpStatusCode.BadRequest, "malformed-request");
        Assert.Empty(_received);
    }

    [Fact]
    public async Task Create_stay_with_a_number_sent_as_a_string_is_a_malformed_request()
    {
        using var request = Post(
            $"/facilities/{SampleFacilityId.Value}/stays",
            new { arrival = "2027-07-10", departure = "2027-07-13", partySize = "4", status = "tentative", isExclusive = false });

        await Http.Problems.ProblemResponseTests.SendForProblemAsync(_client, request, HttpStatusCode.BadRequest, "malformed-request");
        Assert.Empty(_received);
    }

    [Fact]
    public async Task Get_stays_without_a_range_is_a_malformed_request()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"/facilities/{SampleFacilityId.Value}/stays");

        await Http.Problems.ProblemResponseTests.SendForProblemAsync(_client, request, HttpStatusCode.BadRequest, "malformed-request");
    }

    [Fact]
    public async Task Get_stay_returns_details_with_utc_timestamps()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>($"/stays/{SampleStayId.Value}", Token);

        Assert.Equal(new GetStay(SampleStayId), Received<GetStay>());
        Assert.Equal(SampleFacilityId.Value, body.GetProperty("facilityId").GetGuid());
        Assert.True(body.GetProperty("isExclusive").GetBoolean());
        Assert.Equal("confirmed", body.GetProperty("status").GetString());
        Assert.Equal("2027-06-01T12:00:00Z", body.GetProperty("createdAt").GetString());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("deletedAt").ValueKind);
    }

    [Fact]
    public async Task Get_deleted_stays_returns_who_deleted_them()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>($"/facilities/{SampleFacilityId.Value}/stays/deleted", Token);

        Assert.Equal(new GetDeletedStays(SampleFacilityId), Received<GetDeletedStays>());
        var stay = Assert.Single(body.EnumerateArray());
        Assert.Equal("Alice", stay.GetProperty("deletedByDisplayName").GetString());
        Assert.Equal("2027-06-01T12:00:00Z", stay.GetProperty("deletedAt").GetString());
    }

    [Fact]
    public async Task Reschedule_maps_the_body_and_returns_the_warnings()
    {
        using var response = await _client.PutAsJsonAsync(
            $"/stays/{SampleStayId.Value}/nights",
            new { arrival = "2027-07-10", departure = "2027-07-12" },
            Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new RescheduleStay(SampleStayId, July10, July10.AddDays(2)), Received<RescheduleStay>());
        AssertCapacityWarning(await response.Content.ReadFromJsonAsync<JsonElement>(Token));
    }

    [Fact]
    public async Task The_setters_map_their_routes_and_bodies()
    {
        await PutOk($"/stays/{SampleStayId.Value}/party-size", new { partySize = 6 });
        await PutOk($"/stays/{SampleStayId.Value}/status", new { status = "confirmed" });
        await PutOk($"/stays/{SampleStayId.Value}/exclusive", new { isExclusive = true });
        await PutOk($"/stays/{SampleStayId.Value}/note", new { note = (string?)null });

        Assert.Equal(new SetStayPartySize(SampleStayId, 6), Received<SetStayPartySize>());
        Assert.Equal(new SetStayStatus(SampleStayId, StayStatus.Confirmed), Received<SetStayStatus>());
        Assert.Equal(new SetStayExclusive(SampleStayId, true), Received<SetStayExclusive>());
        Assert.Equal(new SetStayNote(SampleStayId, null), Received<SetStayNote>());
    }

    [Fact]
    public async Task Delete_stay_answers_200_with_empty_warnings_and_needs_no_idempotency_key()
    {
        using var response = await _client.DeleteAsync($"/stays/{SampleStayId.Value}", Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new DeleteStay(SampleStayId), Received<DeleteStay>());
        Assert.Equal("""{"warnings":[]}""", await response.Content.ReadAsStringAsync(Token));
    }

    [Fact]
    public async Task Post_comment_returns_201_with_the_comments_location()
    {
        using var request = Post($"/stays/{SampleStayId.Value}/comments", new { body = "Room for one more?" });
        using var response = await _client.SendAsync(request, Token);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(
            $"/stays/{SampleStayId.Value}/comments/{SampleCommentId.Value}",
            response.Headers.Location?.OriginalString);
        Assert.Equal(new PostStayComment(SampleStayId, "Room for one more?"), Received<PostStayComment>());
    }

    [Fact]
    public async Task Edit_and_delete_comment_map_their_routes()
    {
        await PutOk($"/stays/{SampleStayId.Value}/comments/{SampleCommentId.Value}", new { body = "Edited" });
        using var deleted = await _client.DeleteAsync($"/stays/{SampleStayId.Value}/comments/{SampleCommentId.Value}", Token);

        Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
        Assert.Equal(new EditStayComment(SampleStayId, SampleCommentId, "Edited"), Received<EditStayComment>());
        Assert.Equal(new DeleteStayComment(SampleStayId, SampleCommentId), Received<DeleteStayComment>());
    }

    [Fact]
    public async Task Get_comments_writes_placeholders_without_a_body()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>($"/stays/{SampleStayId.Value}/comments", Token);

        var comments = body.EnumerateArray().ToArray();
        Assert.Equal("Hello", comments[0].GetProperty("body").GetString());
        Assert.Equal("2027-06-01T13:00:00Z", comments[0].GetProperty("editedAt").GetString());
        Assert.False(comments[0].GetProperty("isDeleted").GetBoolean());
        Assert.Equal(JsonValueKind.Null, comments[1].GetProperty("body").ValueKind);
        Assert.True(comments[1].GetProperty("isDeleted").GetBoolean());
        Assert.True(comments[1].GetProperty("removedByModerator").GetBoolean());
    }

    [Fact]
    public async Task Get_comment_versions_returns_them_newest_first()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>(
            $"/stays/{SampleStayId.Value}/comments/{SampleCommentId.Value}/versions",
            Token);

        Assert.Equal(new GetStayCommentVersions(SampleStayId, SampleCommentId), Received<GetStayCommentVersions>());
        Assert.Equal(["Hello", "Helo"], body.EnumerateArray().Select(version => version.GetProperty("body").GetString()));
    }

    [Fact]
    public async Task Moderator_history_has_its_own_route_beside_the_comment_ids()
    {
        var body = await _client.GetFromJsonAsync<JsonElement>(
            $"/stays/{SampleStayId.Value}/comments/moderator-history",
            Token);

        Assert.Equal(new GetStayCommentHistoryForModerator(SampleStayId), Received<GetStayCommentHistoryForModerator>());
        var comment = Assert.Single(body.GetProperty("comments").EnumerateArray());
        Assert.Equal("Deleted words", Assert.Single(comment.GetProperty("versions").EnumerateArray()).GetProperty("body").GetString());
        Assert.Equal("Alice", comment.GetProperty("deletedByDisplayName").GetString());
    }

    [Fact]
    public async Task An_exclusive_overlap_is_a_409_problem_listing_the_shared_nights()
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, $"/stays/{ConflictingStayId.Value}/exclusive")
        {
            Content = JsonContent.Create(new { isExclusive = true }),
        };

        var problem = await Http.Problems.ProblemResponseTests.SendForProblemAsync(
            _client,
            request,
            HttpStatusCode.Conflict,
            "exclusive-stay-overlaps");

        Assert.Equal(["2027-07-10", "2027-07-11"], problem.GetProperty("nights").EnumerateArray().Select(night => night.GetString()));
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static void AssertCapacityWarning(JsonElement body)
    {
        var warning = Assert.Single(body.GetProperty("warnings").EnumerateArray());
        Assert.Equal("capacity-exceeded", warning.GetProperty("code").GetString());
        Assert.Equal("2 nights exceed the facility's capacity of 12.", warning.GetProperty("message").GetString());
        Assert.Equal(["2027-07-10", "2027-07-11"], warning.GetProperty("nights").EnumerateArray().Select(night => night.GetString()));
        Assert.Equal(12, warning.GetProperty("capacity").GetInt32());
    }

    private static HttpRequestMessage Post(string path, object body) => new(HttpMethod.Post, path)
    {
        Content = JsonContent.Create(body),
        Headers = { { "Idempotency-Key", TestHost.IdempotencyKey } },
    };

    private async Task PutOk(string path, object body)
    {
        using var response = await _client.PutAsJsonAsync(path, body, Token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private T Received<T>() => Assert.Single(_received.OfType<T>());

    private void Command<TCommand, TResult>(IServiceCollection services, TResult result)
        where TCommand : ICommand<TResult> =>
        services.AddScoped<ICommandHandler<TCommand, TResult>>(_ =>
            new DelegateCommandHandler<TCommand, TResult>((command, _) =>
            {
                _received.Add(command);
                return Task.FromResult(result);
            }));

    private void Query<TQuery, TResult>(IServiceCollection services, Func<TQuery, TResult> result)
        where TQuery : IQuery<TResult> =>
        services.AddScoped<IQueryHandler<TQuery, TResult>>(_ =>
            new DelegateQueryHandler<TQuery, TResult>((query, _) =>
            {
                _received.Add(query);
                return Task.FromResult(result(query));
            }));
}
