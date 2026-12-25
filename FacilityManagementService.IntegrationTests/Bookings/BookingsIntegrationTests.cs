using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;
using FacilityManagementService.Infrastructure.Identity;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FacilityManagementService.IntegrationTests.Bookings;

/// <summary>
/// The booking feature through the real handlers, decorators and unit of work against SQL
/// Server: stays, exclusive nights and their unique key (ADR-0005), and stay comment threads
/// with their version history and soft deletes (ADR-0013, ADR-0016).
/// </summary>
public sealed class BookingsIntegrationTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    private static readonly DateOnly July10 = new(2027, 7, 10);

    private TestDatabase<AppDbContext> _database = null!;
    private ServiceProvider _services = null!;

    private User _admin = null!;
    private User _member = null!;
    private FacilityId _facilityId;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _database = await sqlServer.CreateDatabaseAsync<AppDbContext>(options => new(options), Token);

        try
        {
            await using var context = _database.CreateContext();
            _services = TestServices.Build(context.Database.GetConnectionString()!);
            await SeedFacilityAsync(context);
        }
        catch
        {
            await _database.DisposeAsync();
            throw;
        }
    }

    public async ValueTask DisposeAsync()
    {
        await _services.DisposeAsync();
        await _database.DisposeAsync();
    }

    [Fact]
    public async Task Stays_are_booked_checked_and_listed_on_the_calendar()
    {
        var adminsStay = await Command<CreateStay, Outcome<StayId>>(_admin, new CreateStay(
            _facilityId, July10, July10.AddDays(3), 6, StayStatus.Confirmed, false, "Bringing the boat"));
        Assert.Empty(adminsStay.Warnings);

        // 6 + 5 > 10 on the 11th and 12th: saved, with a warning.
        var membersStay = await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10.AddDays(1), July10.AddDays(5), 5, StayStatus.Tentative, false, null));
        var warning = Assert.IsType<CapacityExceededWarning>(Assert.Single(membersStay.Warnings));
        Assert.Equal([July10.AddDays(1), July10.AddDays(2)], warning.Nights);

        // An exclusive stay over either of them is refused.
        var refused = await Assert.ThrowsAsync<ExclusiveStayOverlapsException>(() =>
            Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
                _facilityId, July10.AddDays(4), July10.AddDays(7), 2, StayStatus.Confirmed, true, null)));
        Assert.Equal([July10.AddDays(4)], refused.Nights);

        var calendar = await Query<GetStays, StayCalendar>(_member, new GetStays(_facilityId, July10, July10.AddDays(31)));

        Assert.Equal("Lake Cabin", calendar.FacilityName);
        Assert.Equal(10, calendar.Capacity);
        Assert.Equal([adminsStay.Value, membersStay.Value], calendar.Stays.Select(stay => stay.Id));
        Assert.Equal("Alice", calendar.Stays[0].OwnerDisplayName);
        Assert.Equal("Bringing the boat", calendar.Stays[0].Note);
        Assert.Equal(StayStatus.Tentative, calendar.Stays[1].Status);
        Assert.Equal(
            [(July10, 6), (July10.AddDays(1), 11), (July10.AddDays(2), 11), (July10.AddDays(3), 5), (July10.AddDays(4), 5)],
            calendar.Nights.Select(night => (night.Night, night.People)));

        var outsideRange = await Query<GetStays, StayCalendar>(_member, new GetStays(_facilityId, July10.AddDays(5), July10.AddDays(10)));
        Assert.Empty(outsideRange.Stays);

        var details = await Query<GetStay, StayDetails>(_member, new GetStay(membersStay.Value));
        Assert.Equal("Bob", details.OwnerDisplayName);
        Assert.Equal(July10.AddDays(5), details.Departure);
        Assert.Null(details.DeletedAt);
    }

    [Fact]
    public async Task Exclusive_nights_follow_reschedules_and_are_freed_by_a_delete()
    {
        var stay = (await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10, July10.AddDays(3), 2, StayStatus.Confirmed, true, null))).Value;

        await Command<RescheduleStay, Outcome<Unit>>(_member, new RescheduleStay(stay, July10.AddDays(2), July10.AddDays(4)));
        Assert.Equal([July10.AddDays(2), July10.AddDays(3)], await ExclusiveNightsAsync(stay));

        await Command<SetStayExclusive, Unit>(_member, new SetStayExclusive(stay, false));
        Assert.Empty(await ExclusiveNightsAsync(stay));

        await Command<SetStayExclusive, Unit>(_member, new SetStayExclusive(stay, true));
        await Command<DeleteStay, Unit>(_member, new DeleteStay(stay));
        Assert.Empty(await ExclusiveNightsAsync(stay));

        // The nights are free again, even for another exclusive stay.
        await Command<CreateStay, Outcome<StayId>>(_admin, new CreateStay(
            _facilityId, July10.AddDays(2), July10.AddDays(4), 2, StayStatus.Confirmed, true, null));
    }

    [Fact]
    public async Task The_exclusive_nights_key_refuses_a_race_with_the_rules_code()
    {
        await Command<CreateStay, Outcome<StayId>>(_admin, new CreateStay(
            _facilityId, July10, July10.AddDays(2), 2, StayStatus.Confirmed, true, null));

        // Book a second exclusive stay on the same nights without the handler's check, as a
        // concurrent request that checked before the first one committed would.
        await using var scope = CreateScope(_member);
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var stays = scope.ServiceProvider.GetRequiredService<IStayRepository>();
        var threads = scope.ServiceProvider.GetRequiredService<ICommentThreadRepository>();

        var conflict = await Assert.ThrowsAsync<ConflictException>(() => unitOfWork.ExecuteAsync(
            _ =>
            {
                var thread = CommentThread.Start(DateTimeOffset.UtcNow);
                threads.Add(thread);
                stays.Add(Stay.Book(
                    _facilityId, _member.Id, July10.AddDays(1), July10.AddDays(3), 2, StayStatus.Confirmed, true, null, thread.Id, DateTimeOffset.UtcNow));
                return Task.FromResult(Unit.Value);
            },
            Token));

        Assert.Equal(RuleCodes.ExclusiveStayOverlaps, conflict.RuleCode);
    }

    [Fact]
    public async Task A_stay_over_an_exclusive_stay_being_booked_waits_for_it_and_is_refused()
    {
        var refused = await RaceAgainstHeldSchedulingLockAsync(
            holderIsExclusive: true,
            () => Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
                _facilityId, July10.AddDays(1), July10.AddDays(3), 2, StayStatus.Confirmed, false, null)));

        Assert.Equal(RuleCodes.ExclusiveStayOverlaps, refused.Code);
    }

    [Fact]
    public async Task An_exclusive_stay_over_a_stay_being_booked_waits_for_it_and_is_refused()
    {
        var refused = await RaceAgainstHeldSchedulingLockAsync(
            holderIsExclusive: false,
            () => Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
                _facilityId, July10.AddDays(1), July10.AddDays(3), 2, StayStatus.Confirmed, true, null)));

        Assert.Equal(RuleCodes.ExclusiveStayOverlaps, refused.Code);
    }

    [Fact]
    public async Task Making_a_stay_exclusive_over_a_stay_being_booked_waits_for_it_and_is_refused()
    {
        var stay = (await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10.AddDays(1), July10.AddDays(3), 2, StayStatus.Confirmed, false, null))).Value;

        var refused = await RaceAgainstHeldSchedulingLockAsync(
            holderIsExclusive: false,
            () => Command<SetStayExclusive, Unit>(_member, new SetStayExclusive(stay, true)));

        Assert.Equal(RuleCodes.ExclusiveStayOverlaps, refused.Code);
        Assert.Empty(await ExclusiveNightsAsync(stay));
    }

    [Fact]
    public async Task Making_a_stay_exclusive_while_an_administrator_deletes_it_is_a_conflict()
    {
        var stayId = (await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10, July10.AddDays(3), 2, StayStatus.Confirmed, false, null))).Value;

        await using var adminScope = CreateScope(_admin);
        await using var ownerScope = CreateScope(_member);
        var adminUnitOfWork = adminScope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var ownerUnitOfWork = ownerScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        // Both load the stay before either commits.
        var adminsStay = await adminScope.ServiceProvider.GetRequiredService<IStayRepository>().GetAsync(stayId, Token);
        var ownersStay = await ownerScope.ServiceProvider.GetRequiredService<IStayRepository>().GetAsync(stayId, Token);

        await adminUnitOfWork.ExecuteAsync(
            _ =>
            {
                adminsStay!.Delete(_admin.Id, asAdministrator: true, DateTimeOffset.UtcNow);
                return Task.FromResult(Unit.Value);
            },
            Token);

        var conflict = await Assert.ThrowsAsync<ConflictException>(() => ownerUnitOfWork.ExecuteAsync(
            _ =>
            {
                ownersStay!.SetExclusive(_member.Id, true);
                return Task.FromResult(Unit.Value);
            },
            Token));

        Assert.Null(conflict.RuleCode);
        Assert.Empty(await ExclusiveNightsAsync(stayId));
    }

    [Fact]
    public async Task Two_concurrent_first_edits_of_a_comment_are_a_conflict()
    {
        var stayId = (await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10, July10.AddDays(2), 2, StayStatus.Confirmed, false, null))).Value;
        var commentId = await Command<PostStayComment, CommentId>(_member, new PostStayComment(stayId, "Arriving Friday"));

        CommentThreadId threadId;
        await using (var context = _database.CreateContext())
        {
            threadId = await context.Set<Stay>()
                .Where(stay => stay.Id == stayId)
                .Select(stay => stay.CommentThreadId)
                .SingleAsync(Token);
        }

        await using var firstScope = CreateScope(_member);
        await using var secondScope = CreateScope(_member);
        var firstUnitOfWork = firstScope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var secondUnitOfWork = secondScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        // Both load the thread before either commits.
        var firstThread = await firstScope.ServiceProvider.GetRequiredService<ICommentThreadRepository>().GetAsync(threadId, Token);
        var secondThread = await secondScope.ServiceProvider.GetRequiredService<ICommentThreadRepository>().GetAsync(threadId, Token);

        await firstUnitOfWork.ExecuteAsync(
            _ =>
            {
                firstThread!.Edit(commentId, _member.Id, "Arriving Saturday", DateTimeOffset.UtcNow);
                return Task.FromResult(Unit.Value);
            },
            Token);

        var conflict = await Assert.ThrowsAsync<ConflictException>(() => secondUnitOfWork.ExecuteAsync(
            _ =>
            {
                secondThread!.Edit(commentId, _member.Id, "Arriving Sunday", DateTimeOffset.UtcNow);
                return Task.FromResult(Unit.Value);
            },
            Token));

        Assert.Null(conflict.RuleCode);

        // The current row and the one version it replaced, chained; no orphan.
        await using var check = _database.CreateContext();
        var rows = await check.Set<Comment>().Where(comment => comment.ThreadId == threadId).ToListAsync(Token);
        Assert.Equal(2, rows.Count);
        var current = Assert.Single(rows, comment => !comment.IsSuperseded);
        var replaced = Assert.Single(rows, comment => comment.IsSuperseded);
        Assert.Equal(commentId, current.Id);
        Assert.Equal("Arriving Saturday", current.Body);
        Assert.Equal(replaced.Id, current.PreviousVersionId);
        Assert.Equal("Arriving Friday", replaced.Body);
        Assert.Null(replaced.PreviousVersionId);
    }

    [Fact]
    public async Task Comment_threads_keep_every_version_and_hide_deleted_bodies_from_members()
    {
        var stay = (await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10, July10.AddDays(2), 2, StayStatus.Confirmed, false, null))).Value;

        var question = await Command<PostStayComment, CommentId>(_member, new PostStayComment(stay, "Arriving Friday"));
        var reply = await Command<PostStayComment, CommentId>(_admin, new PostStayComment(stay, "Great, see you"));
        var regret = await Command<PostStayComment, CommentId>(_member, new PostStayComment(stay, "Something unkind"));

        await Command<EditStayComment, Unit>(_member, new EditStayComment(stay, question, "Arriving Saturday"));
        await Command<EditStayComment, Unit>(_member, new EditStayComment(stay, question, "Arriving Sunday"));
        await Command<EditStayComment, Unit>(_member, new EditStayComment(stay, question, "Arriving Sunday "));
        await Command<DeleteStayComment, Unit>(_admin, new DeleteStayComment(stay, regret));
        await Command<DeleteStayComment, Unit>(_admin, new DeleteStayComment(stay, reply));

        var comments = await Query<GetStayComments, IReadOnlyList<CommentView>>(_member, new GetStayComments(stay));

        Assert.Equal([question, reply, regret], comments.Select(comment => comment.Id));
        Assert.Equal("Arriving Sunday", comments[0].Body);
        Assert.NotNull(comments[0].EditedAt);
        Assert.Equal(("Alice", (string?)null, true, false), (comments[1].AuthorDisplayName, comments[1].Body, comments[1].IsDeleted, comments[1].RemovedByModerator));
        Assert.Equal(("Bob", (string?)null, true, true), (comments[2].AuthorDisplayName, comments[2].Body, comments[2].IsDeleted, comments[2].RemovedByModerator));

        var versions = await Query<GetStayCommentVersions, IReadOnlyList<CommentVersion>>(
            _member, new GetStayCommentVersions(stay, question));
        Assert.Equal(["Arriving Sunday", "Arriving Saturday", "Arriving Friday"], versions.Select(version => version.Body));
        Assert.True(versions[0].WrittenAt > versions[1].WrittenAt);

        await Assert.ThrowsAsync<CommentDeletedException>(() =>
            Query<GetStayCommentVersions, IReadOnlyList<CommentVersion>>(_member, new GetStayCommentVersions(stay, regret)));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Query<GetStayCommentHistoryForModerator, ModeratedCommentThread>(_member, new GetStayCommentHistoryForModerator(stay)));

        var history = await Query<GetStayCommentHistoryForModerator, ModeratedCommentThread>(
            _admin, new GetStayCommentHistoryForModerator(stay));
        var moderated = history.Comments.Single(comment => comment.Id == regret);
        Assert.Equal("Something unkind", Assert.Single(moderated.Versions).Body);
        Assert.Equal("Alice", moderated.DeletedByDisplayName);
        Assert.Equal(3, history.Comments.Single(comment => comment.Id == question).Versions.Count);

        // Superseded versions are rows of their own, chained from the current one.
        await using var context = _database.CreateContext();
        Assert.Equal(5, await context.Set<Comment>().CountAsync(Token));
    }

    [Fact]
    public async Task A_deleted_stay_and_its_thread_remain_readable_by_administrators_only()
    {
        var stay = (await Command<CreateStay, Outcome<StayId>>(_member, new CreateStay(
            _facilityId, July10, July10.AddDays(2), 2, StayStatus.Confirmed, false, null))).Value;
        await Command<PostStayComment, CommentId>(_member, new PostStayComment(stay, "Cancelled, sorry"));

        await Command<DeleteStay, Unit>(_member, new DeleteStay(stay));
        await Command<DeleteStay, Unit>(_member, new DeleteStay(stay));

        await Assert.ThrowsAsync<NotFoundException>(() => Query<GetStay, StayDetails>(_member, new GetStay(stay)));
        await Assert.ThrowsAsync<NotFoundException>(() =>
            Query<GetStayComments, IReadOnlyList<CommentView>>(_member, new GetStayComments(stay)));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Query<GetDeletedStays, IReadOnlyList<DeletedStaySummary>>(_member, new GetDeletedStays(_facilityId)));
        Assert.Empty((await Query<GetStays, StayCalendar>(_admin, new GetStays(_facilityId, July10, July10.AddDays(5)))).Stays);

        var deleted = Assert.Single(await Query<GetDeletedStays, IReadOnlyList<DeletedStaySummary>>(_admin, new GetDeletedStays(_facilityId)));
        Assert.Equal((stay, "Bob", "Bob"), (deleted.Id, deleted.OwnerDisplayName, deleted.DeletedByDisplayName));

        var details = await Query<GetStay, StayDetails>(_admin, new GetStay(stay));
        Assert.NotNull(details.DeletedAt);
        Assert.Equal(_member.Id, details.DeletedByUserId);

        var history = await Query<GetStayCommentHistoryForModerator, ModeratedCommentThread>(_admin, new GetStayCommentHistoryForModerator(stay));
        Assert.NotNull(history.DeletedAt);
        Assert.Equal("Bob", history.DeletedByDisplayName);
        Assert.Equal("Cancelled, sorry", Assert.Single(Assert.Single(history.Comments).Versions).Body);

        await Assert.ThrowsAsync<CommentThreadDeletedException>(() =>
            Command<PostStayComment, CommentId>(_admin, new PostStayComment(stay, "Noted")));
    }

    /// <summary>
    /// Books a stay from <see cref="July10"/> for two nights in a unit of work that takes the
    /// scheduling lock and holds it, uncommitted, while <paramref name="contender"/> runs; checks
    /// that the contender waits for the lock rather than reading past the uncommitted stay; then
    /// commits and returns the contender's refusal.
    /// </summary>
    private async Task<ExclusiveStayOverlapsException> RaceAgainstHeldSchedulingLockAsync(
        bool holderIsExclusive,
        Func<Task> contender)
    {
        var locked = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        await using var scope = CreateScope(_admin);
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var stays = scope.ServiceProvider.GetRequiredService<IStayRepository>();
        var threads = scope.ServiceProvider.GetRequiredService<ICommentThreadRepository>();

        var holder = unitOfWork.ExecuteAsync(
            async token =>
            {
                await stays.LockSchedulingAsync(_facilityId, token);
                var thread = CommentThread.Start(DateTimeOffset.UtcNow);
                threads.Add(thread);
                stays.Add(Stay.Book(
                    _facilityId, _admin.Id, July10, July10.AddDays(2), 2, StayStatus.Confirmed, holderIsExclusive, null, thread.Id, DateTimeOffset.UtcNow));
                locked.SetResult();
                await release.Task.WaitAsync(token);
                return Unit.Value;
            },
            Token);

        await locked.Task.WaitAsync(Token);
        var contending = contender();

        try
        {
            await WaitForSchedulingLockWaiterAsync();
            Assert.False(contending.IsCompleted);
        }
        finally
        {
            release.SetResult();
        }

        await holder;
        return await Assert.ThrowsAsync<ExclusiveStayOverlapsException>(() => contending);
    }

    /// <summary>Waits until a session is blocked on an application lock in this database.</summary>
    private async Task WaitForSchedulingLockWaiterAsync()
    {
        await using var context = _database.CreateContext();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Token);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));

        while (await context.Database
                   .SqlQuery<int>($"""
                       SELECT COUNT(*) AS Value
                       FROM sys.dm_tran_locks
                       WHERE resource_type = 'APPLICATION'
                           AND request_status = 'WAIT'
                           AND resource_database_id = DB_ID()
                       """)
                   .SingleAsync(timeout.Token) == 0)
        {
            await Task.Delay(TimeSpan.FromMilliseconds(50), timeout.Token);
        }
    }

    private async Task SeedFacilityAsync(AppDbContext context)
    {
        var now = DateTimeOffset.UtcNow;
        _admin = User.Register("Alice", "entra", "oid-alice");
        _admin.GrantFacilityCreation();
        _member = User.Register("Bob", "entra", "oid-bob");

        var facility = Facility.Create(_admin, "Lake Cabin", 10);
        var (invitation, _) = facility.CreateInvitation(_admin.Id, FacilityRole.Member, now);
        invitation.Accept(facility, _member, now);
        _facilityId = facility.Id;

        context.Set<User>().AddRange(_admin, _member);
        context.Set<Facility>().Add(facility);
        context.Set<FacilityInvitation>().Add(invitation);
        await context.SaveChangesAsync(Token);
    }

    private async Task<List<DateOnly>> ExclusiveNightsAsync(StayId stayId)
    {
        await using var context = _database.CreateContext();
        return await context.Set<ExclusiveNight>()
            .Where(night => night.StayId == stayId)
            .OrderBy(night => night.Night)
            .Select(night => night.Night)
            .ToListAsync(Token);
    }

    private async Task<TResult> Command<TCommand, TResult>(User caller, TCommand command)
        where TCommand : ICommand<TResult>
    {
        await using var scope = CreateScope(caller);
        return await scope.ServiceProvider.GetRequiredService<ICommandHandler<TCommand, TResult>>().HandleAsync(command, Token);
    }

    private async Task<TResult> Query<TQuery, TResult>(User caller, TQuery query)
        where TQuery : IQuery<TResult>
    {
        await using var scope = CreateScope(caller);
        return await scope.ServiceProvider.GetRequiredService<IQueryHandler<TQuery, TResult>>().HandleAsync(query, Token);
    }

    private AsyncServiceScope CreateScope(User caller)
    {
        var scope = _services.CreateAsyncScope();
        var identity = caller.ExternalIdentities.Single();
        scope.ServiceProvider.GetRequiredService<CurrentUser>()
            .Set(new ExternalIdentity(identity.Provider, identity.Subject, caller.DisplayName), caller.Id);
        return scope;
    }
}
