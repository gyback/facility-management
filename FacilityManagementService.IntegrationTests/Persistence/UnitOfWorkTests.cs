using System.Data.Common;
using FacilityManagementService.Application.Persistence;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Infrastructure;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace FacilityManagementService.IntegrationTests.Persistence;

/// <summary>
/// <see cref="UnitOfWork"/> as <c>AddInfrastructure</c> registers it, against the migrated
/// application database. A <see cref="Note"/> table, added to the model for these tests only,
/// stands in for an aggregate.
/// </summary>
public sealed class UnitOfWorkTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    // User-defined error numbers the tests raise with THROW; only the first one is treated as
    // transient, standing in for errors such as a deadlock (1205).
    private const int SimulatedTransientError = 50001;
    private const int SimulatedPermanentError = 50002;

    private readonly CommitFailureInterceptor _commitInterceptor = new();
    private readonly AdjustableTimeProvider _clock = new(new DateTimeOffset(2026, 11, 10, 12, 0, 0, TimeSpan.Zero));

    private TestDatabase<AppDbContext> _database = null!;
    private ServiceProvider _services = null!;

    public async ValueTask InitializeAsync()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        _database = await sqlServer.CreateDatabaseAsync<AppDbContext>(options => new(options), cancellationToken);

        try
        {
            await using var context = _database.CreateContext();
            await context.Database.ExecuteSqlRawAsync(
                "CREATE TABLE Notes (Id uniqueidentifier NOT NULL CONSTRAINT PK_Notes PRIMARY KEY, Text nvarchar(100) NOT NULL); " +
                "CREATE UNIQUE INDEX IX_Notes_Text ON Notes (Text);",
                cancellationToken);

            _services = AddInfrastructure(context.Database.GetConnectionString()!, _commitInterceptor, _clock);
        }
        catch
        {
            // xUnit does not dispose a test class whose InitializeAsync throws, so nothing
            // else would drop the database.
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
    public async Task The_operations_changes_are_committed_and_its_result_returned()
    {
        var result = await ExecuteAsync((context, _) =>
        {
            context.Add(new Note { Text = "Sauna" });
            return Task.FromResult(42);
        });

        Assert.Equal(42, result);
        Assert.Equal(["Sauna"], await ReadNotesAsync());
    }

    [Fact]
    public async Task The_operation_runs_in_a_transaction()
    {
        var transactionCount = await ExecuteAsync((context, cancellationToken) =>
            context.Database.SqlQuery<int>($"SELECT @@TRANCOUNT AS Value").SingleAsync(cancellationToken));

        Assert.Equal(1, transactionCount);
    }

    [Fact]
    public async Task Nothing_is_saved_when_the_operation_throws()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() => ExecuteAsync<int>(async (context, cancellationToken) =>
        {
            context.Add(new Note { Text = "tracked" });
            await InsertNoteWithSqlAsync(context, "sql", cancellationToken);
            throw new InvalidOperationException("Boom.");
        }));

        Assert.Empty(await ReadNotesAsync());
    }

    [Fact]
    public async Task A_transient_failure_reruns_the_operation_without_the_failed_attempts_changes()
    {
        var attempts = 0;

        var result = await ExecuteAsync(async (context, cancellationToken) =>
        {
            attempts++;
            context.Add(new Note { Text = $"tracked {attempts}" });
            await InsertNoteWithSqlAsync(context, $"sql {attempts}", cancellationToken);

            if (attempts == 1)
            {
                await ThrowAsync(context, SimulatedTransientError, cancellationToken);
            }

            return attempts;
        });

        // The first attempt's SQL write was rolled back with its transaction, and its tracked
        // note was cleared from the change tracker rather than saved by the second attempt.
        Assert.Equal(2, result);
        Assert.Equal(["sql 2", "tracked 2"], await ReadNotesAsync());
    }

    [Fact]
    public async Task A_lost_commit_acknowledgement_verifies_the_marker_and_returns_the_result_without_rerunning_the_operation()
    {
        _commitInterceptor.ThrowAfterNextCommit = true;
        var attempts = 0;
        var expectedId = FacilityId.New();

        var result = await ExecuteAsync((context, _) =>
        {
            attempts++;
            context.Add(new Note { Id = Guid.NewGuid(), Text = "Sauna" });
            return Task.FromResult(expectedId);
        });

        Assert.Equal(1, attempts);
        Assert.Equal(expectedId, result);
        Assert.Equal(["Sauna"], await ReadNotesAsync());
    }

    [Fact]
    public async Task A_commit_that_failed_before_committing_finds_no_marker_and_reruns_the_operation()
    {
        _commitInterceptor.ThrowBeforeNextCommit = true;
        var attempts = 0;

        var result = await ExecuteAsync((context, _) =>
        {
            attempts++;
            context.Add(new Note { Id = Guid.NewGuid(), Text = "Sauna" });
            return Task.FromResult(attempts);
        });

        // verifySucceeded found no marker for the first attempt, so the operation ran again
        // with a fresh commit key, and only the second attempt's changes were committed.
        Assert.Equal(2, result);
        Assert.Equal(["Sauna"], await ReadNotesAsync());

        await using var scope = _services.CreateAsyncScope();
        var markers = await scope.ServiceProvider.GetRequiredService<AppDbContext>()
            .Set<CommandMarker>()
            .ToListAsync(TestContext.Current.CancellationToken);
        Assert.Equal(CommandMarker.CommitScope, Assert.Single(markers).Scope);
    }

    [Fact]
    public async Task A_lost_commit_acknowledgement_with_an_idempotency_key_verifies_the_marker_and_returns_the_result()
    {
        _commitInterceptor.ThrowAfterNextCommit = true;
        var attempts = 0;
        var expectedId = FacilityId.New();

        await using var scope = _services.CreateAsyncScope();
        var idempotency = scope.ServiceProvider.GetRequiredService<IdempotencyContext>();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        idempotency.SetRequest("user:1", "idem-lost-ack", "fp-1");

        var result = await unitOfWork.ExecuteAsync(
            _ =>
            {
                attempts++;
                context.Add(new Note { Id = Guid.NewGuid(), Text = "Sauna" });
                return Task.FromResult(expectedId);
            },
            TestContext.Current.CancellationToken);

        Assert.Equal(1, attempts);
        Assert.Equal(expectedId, result);
        Assert.Equal(["Sauna"], await ReadNotesAsync());
    }

    [Fact]
    public async Task An_idempotency_key_marker_is_stored_on_commit_and_replayed_without_rerunning_the_operation()
    {
        var ct = TestContext.Current.CancellationToken;
        var expectedId = FacilityId.New();
        var attempts = 0;

        await using (var firstScope = _services.CreateAsyncScope())
        {
            var idempotency = firstScope.ServiceProvider.GetRequiredService<IdempotencyContext>();
            var context = firstScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var unitOfWork = firstScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

            idempotency.SetRequest("user:42", "key-replay", "fingerprint-abc");

            var firstResult = await unitOfWork.ExecuteAsync(
                _ =>
                {
                    attempts++;
                    context.Add(new Note { Id = Guid.NewGuid(), Text = "Sauna" });
                    return Task.FromResult(expectedId);
                },
                ct);

            Assert.Equal(expectedId, firstResult);
        }

        await using (var secondScope = _services.CreateAsyncScope())
        {
            var lookup = secondScope.ServiceProvider.GetRequiredService<IIdempotencyKeyLookup>();
            var idempotency = secondScope.ServiceProvider.GetRequiredService<IdempotencyContext>();
            var unitOfWork = secondScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

            var stored = await lookup.FindAsync("user:42", "key-replay", ct);
            Assert.NotNull(stored);
            Assert.Equal("fingerprint-abc", stored.Fingerprint);

            idempotency.SetReplay("user:42", "key-replay", stored.Fingerprint, stored.ResultJson);

            var replayedResult = await unitOfWork.ExecuteAsync(
                _ =>
                {
                    attempts++;
                    return Task.FromResult(FacilityId.New());
                },
                ct);

            Assert.Equal(expectedId, replayedResult);
            Assert.Equal(1, attempts);
        }
    }

    [Fact]
    public async Task A_stored_result_is_encrypted_at_rest_and_decrypted_by_the_lookup()
    {
        var ct = TestContext.Current.CancellationToken;
        const string secret = "raw-invitation-token";

        await using (var firstScope = _services.CreateAsyncScope())
        {
            var idempotency = firstScope.ServiceProvider.GetRequiredService<IdempotencyContext>();
            var unitOfWork = firstScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

            idempotency.SetRequest("user:42", "key-secret", "fingerprint-secret");
            await unitOfWork.ExecuteAsync(_ => Task.FromResult(secret), ct);
        }

        await using var secondScope = _services.CreateAsyncScope();
        var context = secondScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var marker = await context.Set<CommandMarker>()
            .AsNoTracking()
            .SingleAsync(m => m.Scope == "user:42" && m.Key == "key-secret", ct);

        Assert.NotNull(marker.ProtectedResult);
        Assert.DoesNotContain(secret, marker.ProtectedResult);

        var stored = await secondScope.ServiceProvider.GetRequiredService<IIdempotencyKeyLookup>()
            .FindAsync("user:42", "key-secret", ct);

        Assert.NotNull(stored);
        Assert.Equal(secret, CommandResultSerializer.Deserialize<string>(stored.ResultJson));
    }

    [Fact]
    public async Task Expired_markers_are_deleted_when_a_command_runs_so_expired_keys_can_be_reused()
    {
        var ct = TestContext.Current.CancellationToken;

        await using (var firstScope = _services.CreateAsyncScope())
        {
            var idempotency = firstScope.ServiceProvider.GetRequiredService<IdempotencyContext>();
            var context = firstScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var unitOfWork = firstScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

            idempotency.SetRequest("user:42", "expiring-key", "fingerprint-1");

            await unitOfWork.ExecuteAsync(
                _ =>
                {
                    context.Add(new Note { Id = Guid.NewGuid(), Text = "First" });
                    return Task.FromResult(1);
                },
                ct);
        }

        // Advance past the 24-hour idempotency key lifetime.
        _clock.Advance(TimeSpan.FromHours(24).Add(TimeSpan.FromSeconds(1)));

        await using (var secondScope = _services.CreateAsyncScope())
        {
            var lookup = secondScope.ServiceProvider.GetRequiredService<IIdempotencyKeyLookup>();
            var idempotency = secondScope.ServiceProvider.GetRequiredService<IdempotencyContext>();
            var context = secondScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var unitOfWork = secondScope.ServiceProvider.GetRequiredService<IUnitOfWork>();

            Assert.Null(await lookup.FindAsync("user:42", "expiring-key", ct));

            // Reusing the same (Scope, Key) with a new fingerprint succeeds because UnitOfWork
            // deletes expired markers before saving the new one.
            idempotency.SetRequest("user:42", "expiring-key", "fingerprint-2");

            var secondResult = await unitOfWork.ExecuteAsync(
                _ =>
                {
                    context.Add(new Note { Id = Guid.NewGuid(), Text = "Second" });
                    return Task.FromResult(2);
                },
                ct);

            Assert.Equal(2, secondResult);

            var remainingMarkers = await context.Set<CommandMarker>().CountAsync(ct);
            Assert.Equal(1, remainingMarkers);
        }
    }

    [Fact]
    public async Task A_permanent_failure_is_not_retried()
    {
        var attempts = 0;

        var exception = await Assert.ThrowsAsync<SqlException>(() => ExecuteAsync(async (context, cancellationToken) =>
        {
            attempts++;
            context.Add(new Note { Text = "tracked" });
            await ThrowAsync(context, SimulatedPermanentError, cancellationToken);
            return attempts;
        }));

        Assert.Equal(SimulatedPermanentError, exception.Number);
        Assert.Equal(1, attempts);
        Assert.Empty(await ReadNotesAsync());
    }

    [Fact]
    public async Task A_duplicate_in_a_unique_index_is_a_conflict_and_not_retried()
    {
        await ExecuteAsync((context, _) =>
        {
            context.Add(new Note { Text = "Sauna" });
            return Task.FromResult(0);
        });
        var attempts = 0;

        var exception = await Assert.ThrowsAsync<ConflictException>(() => ExecuteAsync((context, _) =>
        {
            attempts++;
            context.Add(new Note { Text = "Sauna" });
            return Task.FromResult(0);
        }));

        Assert.Equal("IX_Notes_Text", exception.IndexName);
        Assert.Null(exception.RuleCode);
        Assert.DoesNotContain("Sauna", exception.Message);
        Assert.Equal(1, attempts);
        Assert.Equal(["Sauna"], await ReadNotesAsync());
    }

    [Fact]
    public async Task A_duplicate_primary_key_is_a_conflict()
    {
        var id = Guid.NewGuid();
        await ExecuteAsync((context, _) =>
        {
            context.Add(new Note { Id = id, Text = "first" });
            return Task.FromResult(0);
        });

        var exception = await Assert.ThrowsAsync<ConflictException>(() => ExecuteAsync((context, _) =>
        {
            context.Add(new Note { Id = id, Text = "second" });
            return Task.FromResult(0);
        }));

        Assert.Equal("PK_Notes", exception.IndexName);
        Assert.Null(exception.RuleCode);
        Assert.Equal(["first"], await ReadNotesAsync());
    }

    [Fact]
    public async Task A_unit_of_work_cannot_run_inside_another()
    {
        await using var scope = _services.CreateAsyncScope();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var exception = await Assert.ThrowsAsync<InvalidOperationException>(() => unitOfWork.ExecuteAsync(
            async cancellationToken =>
            {
                context.Add(new Note { Text = "outer" });
                return await unitOfWork.ExecuteAsync(_ => Task.FromResult(1), cancellationToken);
            },
            TestContext.Current.CancellationToken));

        Assert.StartsWith("A unit of work is already running in this scope", exception.Message);
        Assert.Empty(await ReadNotesAsync());
    }

    /// <summary>
    /// Runs <paramref name="operation"/> through the scope's unit of work, giving it the
    /// scope's <see cref="AppDbContext"/> as a command handler's repositories would use it.
    /// </summary>
    private async Task<TResult> ExecuteAsync<TResult>(Func<AppDbContext, CancellationToken, Task<TResult>> operation)
    {
        await using var scope = _services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        return await unitOfWork.ExecuteAsync(
            cancellationToken => operation(context, cancellationToken),
            TestContext.Current.CancellationToken);
    }

    private async Task<List<string>> ReadNotesAsync()
    {
        await using var scope = _services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        return await context.Set<Note>()
            .Select(note => note.Text)
            .OrderBy(text => text)
            .ToListAsync(TestContext.Current.CancellationToken);
    }

    private static Task InsertNoteWithSqlAsync(AppDbContext context, string text, CancellationToken cancellationToken) =>
        context.Database.ExecuteSqlAsync(
            $"INSERT INTO Notes (Id, Text) VALUES ({Guid.NewGuid()}, {text})",
            cancellationToken);

    private static Task ThrowAsync(AppDbContext context, int errorNumber, CancellationToken cancellationToken) =>
        context.Database.ExecuteSqlAsync($"THROW {errorNumber}, 'Simulated failure.', 1;", cancellationToken);

    /// <summary>
    /// Registers Infrastructure as the API does, from a <c>Database</c> section built from the
    /// container's connection string. Adds <see cref="Note"/> to the model and treats
    /// <see cref="SimulatedTransientError"/> as transient, without delays between retries.
    /// </summary>
    private static ServiceProvider AddInfrastructure(
        string connectionString,
        CommitFailureInterceptor commitInterceptor,
        TimeProvider timeProvider)
    {
        var connection = new SqlConnectionStringBuilder(connectionString);
        var user = connection.UserID;
        var password = connection.Password;
        connection.Remove("User ID");
        connection.Remove("Password");

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Database:ConnectionString"] = connection.ConnectionString,
                ["Database:Authentication"] = "Password",
                ["Database:User"] = user,
                ["Database:Password"] = password,
                ["CommandResults:CurrentKeyId"] = "test",
                ["CommandResults:Keys:test"] = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=",
            })
            .Build();

        return new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddInfrastructure()
            .Replace(ServiceDescriptor.Singleton(timeProvider))
            .ConfigureDbContext<AppDbContext>(options => options
                .ReplaceService<IModelCustomizer, NoteModelCustomizer>()
                .AddInterceptors(commitInterceptor)
                .UseSqlServer(sqlServer => sqlServer.EnableRetryOnFailure(
                    maxRetryCount: 3,
                    maxRetryDelay: TimeSpan.Zero,
                    errorNumbersToAdd: [SimulatedTransientError])))
            .BuildServiceProvider(new ServiceProviderOptions { ValidateOnBuild = true, ValidateScopes = true });
    }

    /// <summary>
    /// Simulates a lost commit acknowledgement by raising <see cref="SimulatedTransientError"/>
    /// immediately after the database transaction has committed, or a failed commit by raising
    /// it just before the commit, so the transaction rolls back.
    /// </summary>
    private sealed class CommitFailureInterceptor : DbTransactionInterceptor
    {
        public bool ThrowAfterNextCommit { get; set; }

        public bool ThrowBeforeNextCommit { get; set; }

        public override async ValueTask<InterceptionResult> TransactionCommittingAsync(
            DbTransaction transaction,
            TransactionEventData eventData,
            InterceptionResult result,
            CancellationToken cancellationToken = default)
        {
            if (ThrowBeforeNextCommit && eventData.Context is not null)
            {
                ThrowBeforeNextCommit = false;

                await using var command = eventData.Context.Database.GetDbConnection().CreateCommand();
                command.Transaction = transaction;
                command.CommandText = $"THROW {SimulatedTransientError}, 'Simulated commit failure.', 1;";
                await command.ExecuteNonQueryAsync(cancellationToken);
            }

            return await base.TransactionCommittingAsync(transaction, eventData, result, cancellationToken);
        }

        public override async Task TransactionCommittedAsync(
            DbTransaction transaction,
            TransactionEndEventData eventData,
            CancellationToken cancellationToken = default)
        {
            await base.TransactionCommittedAsync(transaction, eventData, cancellationToken);

            if (!ThrowAfterNextCommit || eventData.Context is null)
            {
                return;
            }

            ThrowAfterNextCommit = false;

            await using var command = eventData.Context.Database.GetDbConnection().CreateCommand();
            command.CommandText = $"THROW {SimulatedTransientError}, 'Simulated lost commit acknowledgement.', 1;";
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
    }

    private sealed class AdjustableTimeProvider(DateTimeOffset initialNow) : TimeProvider
    {
        private DateTimeOffset _now = initialNow;

        public override DateTimeOffset GetUtcNow() => _now;

        public void Advance(TimeSpan delta) => _now = _now.Add(delta);
    }
}

internal sealed class Note
{
    public Guid Id { get; init; }

    public required string Text { get; init; }
}

/// <summary>Maps <see cref="Note"/> in addition to the application's model.</summary>
internal sealed class NoteModelCustomizer(ModelCustomizerDependencies dependencies) : ModelCustomizer(dependencies)
{
    public override void Customize(ModelBuilder modelBuilder, DbContext context)
    {
        base.Customize(modelBuilder, context);
        modelBuilder.Entity<Note>(note =>
        {
            note.ToTable("Notes");
            note.HasKey(entity => entity.Id).HasName("PK_Notes");
            note.Property(entity => entity.Text).HasMaxLength(100);
            note.HasIndex(entity => entity.Text).IsUnique().HasDatabaseName("IX_Notes_Text");
        });
    }
}
