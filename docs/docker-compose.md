# Docker Compose

`docker-compose.yml` at the repository root runs the homelab staging stack
([ADR-0006](adr/0006-deploy-to-azure-free-tiers-with-homelab-staging.md)) and
the services that local development needs. It pulls the API image that CI
built, and never builds one itself
([ADR-0007](adr/0007-keep-the-deployment-target-portable.md), constraint 6).

| Service | What it runs |
|---|---|
| `db` | SQL Server Express ([ADR-0008](adr/0008-use-azure-sql-database.md)), on the same SQL Server 2022 image as the integration tests. Data lives in the `db-data` volume. Published on `127.0.0.1:1433` only. |
| `oidc` | The mock OpenID Connect server, `navikt/mock-oauth2-server` ([ADR-0015](adr/0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)). Its login page signs you in as whatever user name you type, and that name becomes the token's `sub`. Every token gets the API's audience. Published on port `8080`. |
| `migrate` | The API image's `migrate` command, run once: it creates the database if needed and applies pending migrations, then exits. |
| `api` | The API, published on port `5102`. It starts after `migrate` has succeeded. |

The web frontend joins the stack once it has an image
([#88](https://github.com/gyback/facility-management/issues/88)).

## Configuration

Compose reads `.env` next to `docker-compose.yml`. Copy
[`.env.example`](../.env.example) to `.env`, which git ignores, and fill in:

- `DB_SA_PASSWORD`: the SQL Server `sa` password, which must meet SQL Server's
  complexity rules.
- `CommandResults__CurrentKeyId` and `CommandResults__Keys__<id>`: the key
  that encrypts stored command results
  ([ADR-0019](adr/0019-make-commands-idempotent-with-commit-markers.md)).
  Generate it with `openssl rand -base64 32`.

Upper-case names are Compose variables; `.env.example` lists them with their
defaults. Names in the API's `Section__Key` form are API settings. `.env` is
passed as-is to the `api` and `migrate` containers, so any API setting can be
set there, for example `Cors__AllowedOrigins__0`. The database connection, the
`Authentication` settings and `Frontend__BaseUrl` come from the Compose file and
take precedence over `.env`.

`FRONTEND_BASE_URL` is the origin people open the web frontend at. Invitation
links point there, including the one `bootstrap` prints. It defaults to the
frontend's development server, `http://localhost:5173`.

Compose expands `$` in every `.env` value, even inside double quotes, so an
unquoted `DB_SA_PASSWORD=Ab1$xyz` reaches the containers as `Ab1` (with a
warning that `xyz` is not set). Wrap a value that contains `$` in single
quotes: `DB_SA_PASSWORD='Ab1$xyz'`.

### The mock OIDC server's address

The mock builds each token's issuer (`iss`) from the host name and port the
caller used to reach it, and the API accepts only tokens whose issuer matches
the issuer it finds when it fetches the mock's metadata. So the browser and
the `api` container must reach the mock under the same address:
`http://OIDC_HOST:OIDC_PORT/default`.

- The browser reaches it through the host's published port.
- The `api` container resolves `OIDC_HOST` to the Docker host through an
  `extra_hosts` entry (`host-gateway`) and reaches it through the same
  published port.

`OIDC_HOST` defaults to `oidc.localhost`: browsers resolve any `*.localhost`
name to the local machine. On the homelab, set it to the host's name on the
home network.

## Local development

To run the API from the IDE, start only the database and the mock:

```shell
docker compose up -d db oidc
```

`appsettings.Development.json` already points at `localhost,1433` and
`http://localhost:8080/default`. Set the same `sa` password in user secrets
(see the [Infrastructure README](../FacilityManagementService.Infrastructure/README.md#configuration)).

To run the whole stack, including the API image:

```shell
docker compose up -d
```

To run your working copy, build the image and point `API_IMAGE` at it:

```shell
docker build -f FacilityManagementService.API/Dockerfile -t facility-management-api:dev .
API_IMAGE=facility-management-api:dev docker compose up -d
```

The API run from the IDE expects tokens issued by `localhost:8080`; the API in
Compose expects tokens issued by `oidc.localhost:8080` (Windows doesn't
resolve `*.localhost` names for .NET, so the IDE can't use the same name). Sign in
through the address that matches the API you're calling. A token issued
under the other address gets `401 unauthenticated`.

Operator commands run in a one-off container from the `migrate` service,
which already has the database and frontend settings:

```shell
docker compose run --rm migrate bootstrap --facility-name "Lake Cabin" --capacity 12
```

`bootstrap` prints an invitation link to the web frontend. Until the frontend
is in the stack, nothing answers at that link. Accept the invitation through
the API instead, with the part of the link after `#token=` as the `token`:

```http
POST http://localhost:5102/invitations/accept
Authorization: Bearer <access token from the mock OIDC server>
Idempotency-Key: <a new UUID>
Content-Type: application/json

{ "token": "<token>", "displayName": "<your name>" }
```

`docker compose down` stops the stack and keeps the data;
`docker compose down -v` also deletes the database.

## Staging on the homelab

The `deploy-staging` job in
[`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) runs on a
self-hosted runner labelled `homelab`, when the repository variable
`STAGING_ENABLED` is `true`. Each run checks out the repository, links the
stack's environment file as `.env`, pulls the images, runs `migrate`, and
updates the stack with `docker compose up -d`. `API_IMAGE` is set to the digest
the `build` job just pushed, and takes precedence over any value in the file.

One-time setup on the runner host:

1. Create the environment file outside the runner's workspace, because
   checkout cleans the workspace on every run:
   `/srv/facility-management/staging.env`, or another path set in the
   repository variable `STAGING_ENV_FILE`. Start from `.env.example`.
2. Set `OIDC_HOST` to the host's name on the home network, such as
   `staging.home.arpa`. The browser and the `api` container must both use that
   name for the mock server (see above).
3. Set `FRONTEND_BASE_URL` and `Cors__AllowedOrigins__0` to the frontend's
   origin on the home network. Otherwise invitation links point at `localhost`,
   and the browser blocks the frontend's calls to the API.
4. Restrict the file to the runner's user (`chmod 600`): it holds the database
   password and the command results key.

The database port stays on the host's loopback interface. The API and the mock
are reachable from the home network on ports `5102` and `8080`, and staging is
not exposed beyond it (ADR-0006). The Compose project is named
`facility-management`, so the stack and its volume are the same whichever
directory the runner checks out into.
