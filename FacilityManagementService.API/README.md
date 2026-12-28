# FacilityManagementService.API

The ASP.NET Core host: endpoints, request and response contracts, and the
HTTP conventions of
[ADR-0017](../docs/adr/0017-use-minimal-apis-with-problem-details-warnings-and-idempotency-keys.md).
`Program.cs` calls `AddApplication()`, `AddInfrastructure()` and `AddApi()`,
then `UseApi()`, and maps each feature's endpoints. When the first argument
names an [operator command](#operator-commands), it runs that command instead
of starting the API.

## Endpoints

Endpoints are minimal APIs, organised by feature like Application
(`Facilities/`, `Bookings/`, ...). Each feature has a static class that maps
its endpoints, called once from `Program.cs`:

```csharp
internal static class StayEndpoints
{
    public static IEndpointRouteBuilder MapStayEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/facilities/{facilityId:guid}/stays", CreateStay)
            .WithName(nameof(Application.Bookings.CreateStay))
            .WithTags("Stays")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        var stays = app.MapGroup("/stays/{stayId:guid}").WithTags("Stays");
        stays.MapGet("", GetStay).WithName(nameof(Application.Bookings.GetStay));
        // ...
        return app;
    }

    private static async Task<Created<CreatedResponse>> CreateStay(
        Guid facilityId,
        CreateStayRequest request,
        ICommandHandler<Application.Bookings.CreateStay, Outcome<StayId>> handler,
        CancellationToken cancellationToken)
    {
        var outcome = await handler.HandleAsync(request.ToCommand(facilityId), cancellationToken);
        return TypedResults.Created($"/stays/{outcome.Value.Value}", CreatedResponse.From(outcome));
    }
}
```

- Each endpoint is a **named static method**, not a lambda. Its parameters
  are the route values, the request contract, the handler interface it calls
  ([ADR-0011](../docs/adr/0011-use-hand-rolled-command-and-query-handlers.md))
  and the `CancellationToken`. It maps the request to the command or query,
  calls the handler and maps the result. It holds no business logic.
- It returns `TypedResults` with a `Results<...>` return type, so OpenAPI
  learns every success response from the signature.
- It declares the problems it can return with `.ProducesProblem(status)`.
  Every non-anonymous operation also gets `401` and `403`, every operation a
  `500`, and every `POST` a `400`, `409` and `422`, without declaring them.
- Its operation id (`WithName`) is the name of the command or query it
  calls, so the generated client uses the Application's vocabulary. A
  feature's routes share a `MapGroup` and an OpenAPI tag.

## Routes and methods

- Paths are lower-case plural nouns in kebab-case, with no `/api` prefix
  and no version segment.
- A collection that belongs to a facility is reached through it
  (`GET /facilities/{facilityId}/stays`). A single resource is reached by its
  own id, without its parents (`GET /stays/{stayId}`). Things owned by a
  resource hang off it (`/stays/{stayId}/comments/{commentId}`).
- Ids in routes are constrained (`{stayId:guid}`), so an id of the wrong
  form does not match the route and gets `404 not-found`.
- Creating is `POST` on the collection, answered with `201 Created` and a
  `Location` header. Deleting is `DELETE` on the resource. A command that
  sets values given in full is `PUT`. Any other command is `POST` on a named
  action, e.g. `POST /stays/{stayId}/confirm`. There is no `PATCH`.
- Queries are `GET`, with filters in the query string.
- Secrets never go in a URL sent to a server; an invitation token goes in the
  body of `POST /invitations/accept`. An [invitation link](#invitation-links)
  carries it in the fragment, which browsers do not send.

## Contracts and wire format

- Request and response contracts are records next to their feature's
  endpoints. Commands, queries and read models never appear in an endpoint
  signature or the OpenAPI document.
- Mapping is written by hand: `ToCommand(...)` on the request, a static
  `From(...)` on the response. A request property has the same name as the
  command property it feeds, so validation errors point at the field the
  client sent.
- Property names are camelCase, and every declared property is always
  present, `null` when it has no value. Enums are camelCase strings. Dates
  without a time are `yyyy-MM-dd`. Points in time are ISO 8601 in UTC with a
  `Z`; convert in `From(...)`.
- Ids are `Guid`s in contracts, so they are strings with format `uuid` on
  the wire. Strongly typed ids
  ([ADR-0018](../docs/adr/0018-use-domain-generated-version-7-guids-as-strongly-typed-ids.md))
  never appear in a contract: `ToCommand(...)` wraps route values and
  request properties with `StayId.From(...)`, and `From(...)` on the
  response unwraps `.Value`.
- Validation stays in Application validators; there are no data
  annotations. The API only rejects a body it cannot parse, a body without
  a `[JsonRequired]` field, or a query string value of the wrong type, as
  `malformed-request`. Mark a field the client must send `[JsonRequired]`
  when its default is a valid value, so that leaving it out cannot change
  data by accident. A field that is optional by design is nullable and
  defaults to `null` instead.

## Command responses and warnings

Every command response has a body with a `warnings` array, always present
and empty when there is nothing to warn about. Command endpoints never
answer `204`.

| Command | Status | Body |
|---|---|---|
| Creates something | `201 Created` with `Location` | `CreatedResponse`: `id` and `warnings` |
| Returns nothing else | `200 OK` | `CommandResponse`: `warnings` |
| Returns an outcome | `200 OK` | Its own response record, with a `Warnings` property |

```json
{
  "id": "6f1c9d0e-4b9a-4f57-9c1e-2a4b8f3d7e10",
  "warnings": [
    {
      "code": "capacity-exceeded",
      "message": "3 nights exceed the facility's capacity of 12.",
      "nights": ["2027-07-10", "2027-07-11", "2027-07-12"],
      "capacity": 12
    }
  ]
}
```

A warning means the command succeeded and was committed. A command that can
warn returns `Outcome<T>` (see the
[Application README](../FacilityManagementService.Application/README.md#results-warnings-and-refusals)),
and `WarningResponse.From` maps each warning to its contract. `WarningResponse`
is polymorphic on `code`, so OpenAPI shows a union of the known warnings.

## Errors

Every error is an RFC 9457 problem (`application/problem+json`), written by
ASP.NET Core's problem details service. No endpoint builds an error body.
Handlers and domain code throw; `ApiExceptionHandler` maps a closed list of
exceptions, and anything else is `500 internal-error`. A response with only
an error status, such as an unmatched route, becomes a problem too.

Every problem has `type` (a link to its entry below), `title` (fixed per
code), `status`, `detail`, `code` and `traceId`, plus any fields of its own:

```json
{
  "type": "https://github.com/gyback/facility-management/blob/master/FacilityManagementService.API/README.md#validation-failed",
  "title": "The request failed validation.",
  "status": 400,
  "detail": "The request failed validation.",
  "code": "validation-failed",
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
  "errors": {
    "body": [
      { "code": "too-long", "message": "Must be at most 4000 characters.", "parameters": { "maxLength": 4000 } }
    ]
  }
}
```

- The frontend switches on `code`, and uses it as its translation key.
  `title`, `detail` and `message` are English, for developers and logs. They
  are never shown to users, and `detail` never quotes user input. A code the
  frontend does not know falls back to a generic message for the status.
- Values a message needs are typed fields (dates as `yyyy-MM-dd`, counts as
  numbers), never formatted text.
- A request cancelled by the client gets no body.

Adding a problem code means a constant in `ProblemCodes` (the API's own) or
`RuleCodes` (Domain), and an entry in the catalogue below. A test fails until
both match. If the problem has fields of its own, also declare them in
`ProblemSchemaDocumentTransformer.OwnFields`, or the generated client has no
type for them.

## Authentication and authorisation

Per [ADR-0015](../docs/adr/0015-authenticate-with-entra-external-id-and-invitation-linked-users.md),
the API validates bearer access tokens with the standard JWT bearer handler,
configured from the `Authentication` section and validated when the host
starts:

| Key | Value |
|---|---|
| `Authentication:Authority` | The OpenID Connect authority URL, e.g. the Entra External ID tenant URL in production or `http://localhost:8080/default` (the mock OIDC server in [Docker Compose](../docs/docker-compose.md)) in local development. |
| `Authentication:Audience` | The expected `aud` claim of tokens for this API. |
| `Authentication:Provider` | A short lower-case key for the provider, e.g. `entra` or `mock`, stored with linked identities instead of the token's `iss` claim. |
| `Authentication:SubjectClaim` | The token claim that carries the stable user identifier: `oid` for Entra External ID, `sub` for other providers. |

Inbound claim mapping is turned off so claim names are the ones in the token.
After authentication and before authorisation, `CurrentUserMiddleware` pairs
the configured `Provider` with the token's `SubjectClaim` (and optional `name`
claim), looks up the linked `UserId` through `IUserIdentityLookup`, and stores
both on the scoped `CurrentUser` (`ICurrentUser`).

Every endpoint requires an authenticated caller whose identity is linked to a
user (`401 unauthenticated` without a valid token, `403 user-not-registered`
when the identity is not linked):

- Endpoints that an unlinked caller must be able to call (`AcceptInvitation`
  and reading one's own sign-in state) opt out with `.AllowUnregisteredUser()`.
- Only `/openapi/v1.json` and the health probes use `.AllowAnonymous()`.
- Per-facility membership and role checks live in the handlers and Domain, not
  in API policies.

## Operator commands

The API image is also the migration entry point
([ADR-0007](../docs/adr/0007-keep-the-deployment-target-portable.md),
[ADR-0009](../docs/adr/0009-use-entity-framework-core-for-data-access.md)) and
runs the operator commands of
[ADR-0015](../docs/adr/0015-authenticate-with-entra-external-id-and-invitation-linked-users.md).
A first argument that names a command runs it and exits instead of starting
the API; any other arguments start the API as usual:

```shell
dotnet FacilityManagementService.API.dll migrate
dotnet FacilityManagementService.API.dll bootstrap --facility-name "Lake Cabin" --capacity 12
dotnet FacilityManagementService.API.dll grant-facility-creation --user <user-id>
dotnet FacilityManagementService.API.dll revoke-facility-creation --user <user-id>
dotnet FacilityManagementService.API.dll help
```

From a source checkout, use `dotnet run --project FacilityManagementService.API -- <command>`.
In a container, pass the command after the image, e.g.
`docker run --rm <image> migrate`, or in the Compose stack
`docker compose run --rm migrate <command>` (see [Docker Compose](../docs/docker-compose.md)).

| Command | What it does |
|---|---|
| `migrate` | Creates the database if needed and applies every pending migration through `IDatabaseMigrator`. On Azure it also gives the API's managed identity access to the database (`Database:ApiUser`, see the Infrastructure README). Run before each deployment; the API never migrates on startup. It is the only command a deployment runs. |
| `bootstrap` | Creates the first facility, with no members yet, and prints a single-use administrator [invitation link](#invitation-links) valid for 14 days. Whoever accepts it becomes the facility's administrator and is granted `CanCreateFacilities`. Refused once any user exists. Run again before the invitation is accepted, e.g. because it expired or was lost, to revoke it and print a new one for the same facility. |
| `grant-facility-creation` | Allows the user to create facilities. A user finds their id with `GET /users/me`. |
| `revoke-facility-creation` | Stops the user from creating facilities. Facilities they already created are kept. |

`bootstrap` writes the invitation link to standard output, because the
database stores only the hash of its token. Wherever the command runs with collected logs,
for example as a Container Apps job whose output goes to Log Analytics, the
link stays readable there for the whole retention period, and anyone who can
read it before it is accepted can claim the facility and `CanCreateFacilities`.
Accept the invitation straight away. If the link may have leaked before that,
run `bootstrap` again: the earlier invitation is revoked and a new link is
printed.

The commands read the same configuration as the API (appsettings for the
environment, user secrets in Development, environment variables), but only
the `Database` section is required, plus `CommandResults` for the commands
that write data and `Frontend` for `bootstrap`, which checks it before it saves
anything. `Authentication` and `Cors` are not used. The commands that
change data run through the Application command handlers, with their
validation, logging and unit of work, but have no endpoint and no current
user. Exit codes are `0` for success, `1` for a failure (printed to standard
error) and `2` for an invalid command line.

## Idempotency keys

Per [ADR-0017](../docs/adr/0017-use-minimal-apis-with-problem-details-warnings-and-idempotency-keys.md)
and [ADR-0019](../docs/adr/0019-make-commands-idempotent-with-commit-markers.md),
every `POST` needs an `Idempotency-Key` header: 1 to 64 visible ASCII
characters. The SPA sends a new UUID per user action, and reuses it for
every retry of that action. Without one, or with a malformed one, the
request is rejected before the endpoint runs. `PUT`, `DELETE` and `GET`
ignore the header. Testing a `POST` by hand therefore needs the header, e.g.
`Idempotency-Key: {{$random.uuid}}` in the `.http` file.

- A key is scoped to the caller (`user:{UserId}`, or
  `identity:{Provider}:{Subject}` on endpoints that allow unregistered
  callers) and fingerprinted with a SHA-256 hash of the method, path, query
  string and raw request body.
- When a `POST` command commits, `UnitOfWork` writes a `CommandMarker` row in
  the same transaction with a 24-hour expiry and the serialised command
  result, encrypted with the `CommandResults` key (see the Infrastructure
  README). Failed commands leave no marker, so retrying after an error runs the
  command again.
- A retry with the same key and fingerprint replays the committed command
  result through the endpoint (same status code, `Location` header and
  `warnings`) without running the handler again.
- Reusing a committed key with a different request answers `422
  idempotency-key-reused`. A concurrent duplicate while the first request is
  still running answers `409 idempotency-key-in-use` with `Retry-After: 1`.

## CORS

The SPA is on another origin, so it can call the API only from the origins
in the `Cors` section, which is validated when the host starts:

| Key | Value |
|---|---|
| `Cors:AllowedOrigins` | Origins such as `https://app.example.com`, in lower case, without a path or trailing slash (environment variables `Cors__AllowedOrigins__0`, ...). Empty allows no cross-origin calls. |

`appsettings.Development.json` allows `http://localhost:5173`, the SPA's
development server. The policy allows `GET`, `POST`, `PUT` and `DELETE`, the
`Content-Type`, `Authorization` and `Idempotency-Key` request headers, and
exposes the `Location` and `Retry-After` response headers.

## Invitation links

People accept an invitation by opening a link to the web frontend, with the
token in the URL fragment
([ADR-0021](../docs/adr/0021-build-the-frontend-as-a-react-single-page-app-with-vite.md)):

```
https://app.example.com/invitations/accept#token=<token>
```

`CreateFacilityInvitation` returns it as `link`, next to the `token` itself,
and `bootstrap` prints it. `FrontendLinks` builds it from the `Frontend`
section, which is validated when the host starts:

| Key | Value |
|---|---|
| `Frontend:BaseUrl` | Required. The frontend's origin, such as `https://app.example.com`, in lower case, without a path or trailing slash (environment variable `Frontend__BaseUrl`). |

`appsettings.Development.json` sets it to `http://localhost:5173`, and the
[Compose stack](../docs/docker-compose.md#configuration) sets it from
`FRONTEND_BASE_URL`.

The link is as secret as the token. Never log it, and never put the token in
the path or the query string. To accept an invitation without the frontend,
send the part after `#token=` as the `token` of `POST /invitations/accept`.

## Telemetry

The API sends traces, metrics and logs through OpenTelemetry
([ADR-0007](../docs/adr/0007-keep-the-deployment-target-portable.md),
constraint 7). The `Telemetry` section chooses where to. The API doesn't start
if the section is invalid.

| Key | Value |
|---|---|
| `Telemetry:Exporter` | `None` (the default) collects nothing. `AzureMonitor` sends to Application Insights. `Otlp` sends to an OpenTelemetry collector, set with the standard `OTEL_EXPORTER_OTLP_*` variables. |
| `Telemetry:ApplicationInsightsConnectionString` | Required for `AzureMonitor`. |

What is sent:

- A trace of every HTTP request, with the database calls it made. SQL text is
  included, parameter values are not.
- The metrics `http.server.request.duration` and `db.client.operation.duration`.
- Logs, at the levels set in `Logging`.

Requests under `/health` are left out of traces and metrics. The
[operator commands](#operator-commands) send no telemetry.

Invitation tokens and links, access tokens, comment texts and notes are never
sent. `TelemetryTests` checks this for both exporters. An exception's message
can quote what a user wrote, so exceptions are sent as their types, SQL error
numbers and stack traces, without messages. Never pass user input to a logger.

### Find a failed request

Every problem response has a `traceId`, such as
`00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. The second part, 32
characters long, is the id of the trace. In the Azure portal, open **Logs** in
Application Insights. Telemetry takes a few minutes to arrive.

```kusto
union requests, dependencies, traces
| where operation_Id == "4bf92f3577b34da6a3ce929d0e0e4736"
| order by timestamp asc
| project timestamp, itemType, name, resultCode, duration, message, customDimensions
```

An unhandled exception is a row in `traces` with its type and stack trace in
`customDimensions`. The `exceptions` table and the **Exceptions** tab under
**Failures** stay empty, because the exporter fills them only with whole
exceptions, message included.

Without a trace id, list the latest server errors:

```kusto
requests
| where toint(resultCode) >= 500
| order by timestamp desc
| project timestamp, name, resultCode, operation_Id
```

## OpenAPI

The document is served at `/openapi/v1.json` in every environment,
anonymously. Problem responses use one `Problem` schema, a union on `code`: a
code whose problem has fields of its own, such as `nights`, has its own schema,
and the other codes share `OtherProblem`. The `ProblemCode` enum lists every
code. `ValidationError` is a union on `code` in the same way, with a schema for
each code that has `parameters`, and the `ValidationErrorCode` enum lists its
codes.
Every `POST` declares the required `Idempotency-Key` header. The discriminator
of a polymorphic contract, such as a warning's `code`, is required in each
subtype, so the generated client can narrow the union on it.

Every build of the API also writes the document to
[`web/src/api/openapi.json`](../web/src/api/openapi.json), and the frontend's
TypeScript types are generated from that file
([ADR-0021](../docs/adr/0021-build-the-frontend-as-a-react-single-page-app-with-vite.md),
see [`web/README.md`](../web/README.md)). Both files are committed, and CI
fails if either is out of date. A change to a contract therefore shows up in
the pull request as a diff of `openapi.json`. Build-time generation starts
the host without configuration, so in that run, and only in that run, the
settings are not validated on start (`BuildTimeDocument`). The Docker build
turns generation off.

Numbers are strict on the wire: `"12"` is not accepted for `12`. The web
defaults would accept both, which would make every number `number | string`
in the generated client.

## Catalogue

Each problem's `type` links to its entry here.

### Problems

#### malformed-request

`400` (or `415` for an unsupported content type). The body could not be
parsed or lacks a field that must be sent, or a query string value has the
wrong type. Fix the request.

#### validation-failed

`400`. A validator rejected the command or query. `errors` lists each
property's errors by its camelCase name; see [Validation codes](#validation-codes).

#### idempotency-key-missing

`400`. A `POST` without an `Idempotency-Key` header.

#### idempotency-key-invalid

`400`. The `Idempotency-Key` header is not a single value of 1 to 64 visible
ASCII characters.

#### idempotency-key-in-use

`409`, with `Retry-After`. Another request with the same `Idempotency-Key` is
still in progress. Retry with the same key after the delay.

#### idempotency-key-reused

`422`. The `Idempotency-Key` was already used for a committed command with a
different method, path or request body. Send a new key for a new request.

#### unauthenticated

`401`. The request has no valid token.

#### user-not-registered

`403`. The caller is signed in, but their identity is not linked to a user.
Ask a family member for an invitation.

#### forbidden

`403`. The caller is a member of the facility (or is signed in), but their
role, ownership or capabilities do not allow the action.

#### not-found

`404`. The target does not exist, belongs to a facility the caller is not a
member of, or the route does not match, e.g. an id that is not a GUID.

#### method-not-allowed

`405`. The route exists, but not for this method.

#### conflict

`409`. A unique index or concurrency token rejected the change, typically
because a concurrent request made a conflicting change first. Reload and try
again.

#### already-facility-member

`409`. The caller is already a member of the facility. Also the answer to a
member who opens an invitation that was already used, such as the one they
joined with. `facilityId`: that
facility, when the server's own check found the membership. When a concurrent
request added the caller first, the database's member key rejects the change and
the problem has the same code without `facilityId`; reload the list of facilities.

#### comment-deleted

`409`. The comment is deleted: it cannot be edited, and only moderators may
read its versions.

#### comment-thread-deleted

`409`. The comment thread was deleted together with what it belongs to, such
as a stay, and accepts no new comments, edits or deletes.

#### exclusive-stay-overlaps

`409`. The stay would share a night with another stay, and one of them is
exclusive. `nights`: the shared nights, as `yyyy-MM-dd`, when the server's own
check found the overlap. When a concurrent request booked the same nights first,
the database's exclusive-nights key rejects the change and the problem has the same
code without `nights`; reload the calendar to see the stays.

#### invitation-expired

`409`. The facility invitation expired before anyone used it. Ask a facility
administrator for a new invitation.

#### invitation-used

`409`. The facility invitation has already been used, and the caller is not a
member of the facility. Ask a facility administrator for a new invitation. A
caller who is a member gets [already-facility-member](#already-facility-member)
instead.

#### last-facility-administrator

`409`. The facility must keep at least one administrator; the last
administrator cannot be removed or given another role.

#### stay-deleted

`409`. The stay is deleted and cannot be changed. Only its facility's
administrators still see it.

#### internal-error

`500`. Anything else. Outside Development, `detail` reveals nothing about
the cause; use `traceId` to find it in the telemetry.

### Warnings

The `code` of each warning in a command response, with the fields it
carries besides `message`.

#### capacity-exceeded

The stay was saved, but on some nights the party sizes of all stays,
tentative ones included, add up to more than the facility's capacity.
`nights`: those nights, as `yyyy-MM-dd`; `capacity`: the facility's capacity
in people.

### Validation codes

The codes of the errors in a `validation-failed` problem, with the
`parameters` each one carries.

#### required

The property has no value. No parameters.

#### too-long

The text is longer than allowed. `maxLength`: the most characters allowed.

#### out-of-range

The number is outside the allowed range. `minimum` and `maximum`: the lowest
and highest number allowed.

#### date-out-of-range

The date is outside the allowed range. `minimum` and `maximum`: the first and
last date allowed, as `yyyy-MM-dd`.

#### must-be-after

The value must be after another property's value, e.g. a stay's departure
after its arrival. `otherProperty`: the camelCase name of the other property.

#### unknown-value

The value is not one of the allowed values. No parameters. A value the API cannot
read at all, such as an unknown role name, is a `malformed-request` instead.
