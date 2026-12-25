# FacilityManagementService.IntegrationTests

Tests that need a database: query handlers projecting from the EF Core model
([ADR-0014](../docs/adr/0014-use-aggregate-repositories-for-commands-and-projections-for-queries.md)),
the exclusive-nights unique index and the facility scheduling lock
([ADR-0005](../docs/adr/0005-model-bookings-as-non-blocking-stays.md)) and
comment-thread integrity
([ADR-0013](../docs/adr/0013-share-comment-threads-across-features.md)).

They run against a real SQL Server in a container (Testcontainers), not the
in-memory provider or SQLite, so unique indexes and transactions behave as in
production. **A running Docker daemon is required**; `dotnet test` starts and
removes the container itself.

## Writing a test

`SqlServerFixture` is an assembly fixture: one container for the whole test
run. Each test creates its own database from it, with every migration applied
by `Database.MigrateAsync()`, the same call the `migrate` operator command
makes through `DatabaseMigrator`. xUnit creates a new test-class instance for every test, so
`InitializeAsync` and `DisposeAsync` run once per test and no test sees
another's data:

```csharp
public sealed class GetStayTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    private TestDatabase<AppDbContext> _database = null!;

    public async ValueTask InitializeAsync() =>
        _database = await sqlServer.CreateDatabaseAsync<AppDbContext>(
            options => new(options), TestContext.Current.CancellationToken);

    public ValueTask DisposeAsync() => _database.DisposeAsync();
}
```

Arrange, act and assert through separate contexts from
`_database.CreateContext()`, so nothing is served from a change tracker.

## Writing an end-to-end HTTP test

`Http/ApiHost` starts the real API, as `Program` composes it in Production,
over its own migrated database, so a request runs through the whole pipeline:
JWT bearer authentication, the identity lookup, idempotency keys
([ADR-0017](../docs/adr/0017-use-minimal-apis-with-problem-details-warnings-and-idempotency-keys.md),
[ADR-0019](../docs/adr/0019-make-commands-idempotent-with-commit-markers.md)),
the command decorators and the unit of work. Tokens are real signed JWTs from
`TestTokens`, shared with the API tests and validated in-process, so no
identity provider is needed. Seed the user the tokens belong to before sending
requests as them:

```csharp
public sealed class SomeEndpointTests(SqlServerFixture sqlServer) : IAsyncLifetime
{
    private ApiHost _api = null!;
    private HttpClient _client = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await ApiHost.StartAsync(sqlServer, TestContext.Current.CancellationToken);

        try
        {
            await _api.SeedRegisteredUserAsync(TestContext.Current.CancellationToken);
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
}
```

Every `POST` needs an `Idempotency-Key` header. Assert on the database
through `_api.Database.CreateContext()`.

## The probe model

`Probe/` holds a minimal model with its own migration that checks the harness
itself and the strongly typed id conventions (ADR-0018); it is not part of the
application's schema. After changing it, add a probe migration:

```shell
dotnet ef migrations add <Name> --project FacilityManagementService.IntegrationTests --startup-project FacilityManagementService.IntegrationTests --context ProbeDbContext --output-dir Probe/Migrations
```
