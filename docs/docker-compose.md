# Docker Compose

`docker-compose.yml` at the repository root runs the homelab staging stack
([ADR-0006](adr/0006-deploy-to-azure-free-tiers-with-homelab-staging.md)) and
the services that local development needs. It pulls the images that CI
built, and never builds one itself
([ADR-0007](adr/0007-keep-the-deployment-target-portable.md), constraint 6).

| Service | What it runs |
|---|---|
| `db` | SQL Server Express ([ADR-0008](adr/0008-use-azure-sql-database.md)), on the same SQL Server 2022 image as the integration tests. Data lives in the `db-data` volume. Published on `127.0.0.1:1433` only. |
| `oidc` | The mock OpenID Connect server, `navikt/mock-oauth2-server` ([ADR-0015](adr/0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)). Its login page signs you in as whatever user name you type, and that name becomes the token's `sub`. Every token gets the API's audience. Published on port `8080`. |
| `migrate` | The API image's `migrate` command, run once: it creates the database if needed and applies pending migrations, then exits. |
| `api` | The API, published on port `5102`. It starts after `migrate` has succeeded. |
| `web` | The web frontend ([ADR-0021](adr/0021-build-the-frontend-as-a-react-single-page-app-with-vite.md)): nginx serving the build, published on port `5173`. It writes `config.json` and the Content Security Policy from its `WEB_` settings when it starts, so one image runs everywhere. |

## Configuration

Compose reads `.env` next to `docker-compose.yml`. Copy
[`.env.example`](../.env.example) to `.env`, which git ignores, and fill in:

- `DB_SA_PASSWORD`: the SQL Server `sa` password, which must meet SQL Server's
  complexity rules.
- `CommandResults__CurrentKeyId` and `CommandResults__Keys__<id>`: the key
  that encrypts stored command results
  ([ADR-0019](adr/0019-make-commands-idempotent-with-commit-markers.md)).
  Generate it with `openssl rand -base64 32`.

Keep `Cors__AllowedOrigins__0`, which `.env.example` already sets. Without it
the browser blocks the frontend's calls to the API.

Upper-case names are Compose variables; `.env.example` lists them with their
defaults. Names in the API's `Section__Key` form are API settings. `.env` is
passed as-is to the `api` and `migrate` containers, so any API setting can be
set there, for example `Cors__AllowedOrigins__0`. The database connection, the
`Authentication` settings and `Frontend__BaseUrl` come from the Compose file and
take precedence over `.env`.

`FRONTEND_BASE_URL` is the origin people open the web frontend at. Invitation
links point there, including the one `bootstrap` prints. It defaults to
`http://localhost:5173` and follows `WEB_PORT`. The frontend's development
server always runs on port `5173`. `WEB_API_BASE_URL` is the API's address as
the browser reaches it, by default `http://localhost:5102`.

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
name to the local machine.

### Sign-in needs HTTPS or localhost

The frontend signs in with PKCE, which uses the browser's Web Crypto API.
Browsers offer that API only over HTTPS and on `localhost`. Opened at
`http://staging.home.arpa:5173`, the frontend loads but signing in fails.
Serving it over HTTPS isn't enough by itself: the browser then blocks calls to
an API or a mock server on plain HTTP, so all three need HTTPS, and the stack
has nothing that terminates it yet.

## Local development

### First run

1. Copy `.env.example` to `.env` and fill in the password and the key
   ([Configuration](#configuration)). If another SQL Server already uses port
   `1433`, also set `DB_PORT`, for example `DB_PORT=1434`.
2. Pull the images and start the stack. Compose doesn't check for newer
   `latest` images by itself, so pull again to update it later:

   ```shell
   docker compose pull
   docker compose up -d
   ```

3. Create the first facility:

   ```shell
   docker compose run --rm migrate bootstrap --facility-name "Lake Cabin" --capacity 12
   ```

4. Open the invitation link it prints, sign in with any user name and accept
   the invitation. You are now the facility's administrator. Use the same user
   name the next time you sign in.
5. To add other users, create an invitation on the members screen and open its
   link in a private window, signed in with another user name.

After that, open `http://localhost:5173`.

`docker compose down` stops the stack and keeps the data;
`docker compose down -v` also deletes the database, so start again from step 2.

### Running the API from the IDE

Start only the database and the mock:

```shell
docker compose up -d db oidc
```

`appsettings.Development.json` already points at `localhost,1433` and
`http://localhost:8080/default`. Set the same `sa` password in user secrets
(see the [Infrastructure README](../FacilityManagementService.Infrastructure/README.md#configuration)).

Override the connection string there too if you changed `DB_PORT`, or if
connecting to `localhost` times out. The database is published on `127.0.0.1`
only, and on some machines `localhost` does not reach it:

```shell
dotnet user-secrets set Database:ConnectionString "Server=127.0.0.1,1434;Database=FacilityManagement;Encrypt=True;TrustServerCertificate=True" --project FacilityManagementService.API
```

The API never migrates on startup, so create or update the database before
starting it, and again whenever there are new migrations:

```shell
dotnet run --project FacilityManagementService.API -- migrate
```

On a new database, run `bootstrap` the same way. Its link needs the frontend's
development server (`pnpm dev`, see the [web README](../web/README.md#running-it)).

The API run from the IDE expects tokens issued by `localhost:8080`; the API in
Compose expects tokens issued by `oidc.localhost:8080` (Windows doesn't
resolve `*.localhost` names for .NET, so the IDE can't use the same name). Sign in
through the address that matches the API you're calling. A token issued
under the other address gets `401 unauthenticated`.

### Running your working copy in the stack

The `web` service uses the same port as `pnpm dev`, because that is the origin
the API allows. To use the development server against the rest of the stack, stop
the service first:
`docker compose stop web`.

To run your own build of the API, build the image and point `API_IMAGE` at it:

```shell
docker build -f FacilityManagementService.API/Dockerfile -t facility-management-api:dev .
API_IMAGE=facility-management-api:dev docker compose up -d
```

The web image takes the build from `web/dist`, so build that first:

```shell
pnpm --dir web build
docker build -t facility-management-web:dev web
WEB_IMAGE=facility-management-web:dev docker compose up -d
```

### Operator commands

[Operator commands](../FacilityManagementService.API/README.md#operator-commands),
such as `bootstrap`, run in a one-off container from the `migrate` service,
which already has the database and frontend settings:

```shell
docker compose run --rm migrate help
```

## Staging on the homelab

The `deploy-staging` job in
[`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) runs on a
self-hosted runner labelled `homelab`, when the repository variable
`STAGING_ENABLED` is `true`. Each run checks out the repository, links the
stack's environment file as `.env`, pulls the images, runs `migrate`, and
updates the stack with `docker compose up -d --wait`, which fails the job if a
container doesn't start. `API_IMAGE` and `WEB_IMAGE` are set to the digests
that the `build` and `build-web` jobs just pushed, and take precedence over any
value in the file.

One-time setup on the runner host:

1. Create the environment file outside the runner's workspace, because
   checkout cleans the workspace on every run:
   `/srv/facility-management/staging.env`, or another path set in the
   repository variable `STAGING_ENV_FILE`. Start from `.env.example`.
2. Keep the default addresses (`OIDC_HOST`, `FRONTEND_BASE_URL`,
   `WEB_API_BASE_URL` and `Cors__AllowedOrigins__0`). The host's name on the
   home network doesn't work for signing in
   ([see above](#sign-in-needs-https-or-localhost)).
3. Restrict the file to the runner's user (`chmod 600`): it holds the database
   password and the command results key.

To use staging, forward its ports to your own machine and open
`http://localhost:5173` there. Stop a local stack first, since it uses the same
ports:

```shell
ssh -N -L 5173:localhost:5173 -L 5102:localhost:5102 -L 8080:localhost:8080 <host>
```

The database port stays on the host's loopback interface. The frontend, the API
and the mock are reachable from the home network on ports `5173`, `5102` and
`8080`, and staging is not exposed beyond it (ADR-0006). The Compose project is
named `facility-management`, so the stack and its volume are the same whichever
directory the runner checks out into.
