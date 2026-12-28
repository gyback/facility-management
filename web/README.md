# Web frontend

The single-page app of
[ADR-0021](../docs/adr/0021-build-the-frontend-as-a-react-single-page-app-with-vite.md).
React and TypeScript, built by Vite into static files.

## Requirements

- Node.js, in the version range in `package.json` (`engines`).
- pnpm, in the version in `package.json` (`packageManager`). Node.js no
  longer ships Corepack (since v25), so install it once, and it picks up that
  version from there:

```shell
npm install --global corepack
corepack enable
pnpm install
```

## Running it

Start the database and the mock OIDC server
([Docker Compose](../docs/docker-compose.md#local-development)) and the API,
then:

```shell
pnpm dev
```

The app runs on `http://localhost:5173`, the only origin the API allows in
development. The mock's login page signs you in as whatever user name you type.
A new name isn't linked to a user, so the app asks for an invitation. Open the
link that `bootstrap` prints (see the
[API README](../FacilityManagementService.API/README.md#operator-commands)) to
become the first administrator, and invite other names from the members screen.

| Command | What it does |
|---|---|
| `pnpm dev` | Development server. |
| `pnpm build`, `pnpm preview` | Builds into `dist/`, and serves that build on the same address. |
| `pnpm lint`, `pnpm format` | ESLint, and Prettier writing its changes. CI runs `pnpm format:check`. |
| `pnpm typecheck` | `tsc` without output. |
| `pnpm test`, `pnpm test:watch` | Vitest with Testing Library. Mock Service Worker answers the API calls. |
| `pnpm test:e2e` | Playwright, against the whole stack in Docker Compose. See [below](#end-to-end-tests). |

## Configuration

The app reads `/config.json` from its own origin before it renders. Nothing
environment-specific is compiled in, so one build runs everywhere:

```json
{
  "apiBaseUrl": "http://localhost:5102",
  "oidc": {
    "authority": "http://localhost:8080/default",
    "clientId": "facility-management-web",
    "scopes": "openid profile offline_access"
  }
}
```

The dev and preview servers serve the values above. To change them, set
`WEB_API_BASE_URL`, `WEB_OIDC_AUTHORITY`, `WEB_OIDC_CLIENT_ID` or
`WEB_OIDC_SCOPES` in `web/.env.local`, which git ignores. For the API in
Compose rather than in the IDE:

```shell
WEB_OIDC_AUTHORITY=http://oidc.localhost:8080/default
```

That API also needs `Cors__AllowedOrigins__0=http://localhost:5173` in the
stack's `.env`.

Signing in uses the browser's Web Crypto API, which works only over HTTPS or
on `localhost`.

The web image (`Dockerfile`, `nginx/`) serves `dist/` with nginx and writes
`/config.json` and the Content Security Policy from the same four variables
when it starts. There they are all required. See
[Docker Compose](../docs/docker-compose.md).

In production, Static Web Apps serves the same `dist/`. Before the upload,
`static-web-apps/prepare.sh` writes `config.json` and `staticwebapp.config.json`
from those variables. The nginx template and the Static Web Apps template hold
the same routing, header and cache rules, so change both. See
[the infrastructure README](../infra/README.md).

## End-to-end tests

The tests in `e2e/` drive the app in a browser against the real API, database
and mock OIDC server, and run axe on every screen they visit. They test the
images `facility-management-api:dev` and `facility-management-web:dev`, so
build both from your working copy first, from the repository root:

```shell
docker build -f FacilityManagementService.API/Dockerfile -t facility-management-api:dev .
pnpm --dir web build
docker build -t facility-management-web:dev web
```

Then, in `web/`:

```shell
pnpm exec playwright install --only-shell chromium   # once per Playwright version
pnpm test:e2e
```

Every run starts its own Compose project, `facility-management-e2e`, with an
empty database, and removes it afterwards. It has its own ports and settings
(`e2e/stack.env`), so it can run beside a development stack. After a failure,
`test-results/` holds the containers' logs and a trace of the browser.

CI runs the tests on the images it built, and deploys only if they pass.

## Structure

| Folder | What it holds |
|---|---|
| `e2e/` | The end-to-end tests, and the stack they run against. |
| `src/api/` | The API client, queries and `useCommand`. |
| `src/auth/` | Sign-in, token renewal, the token of an invitation link, and the gates in front of the screens. |
| `src/comments/` | The comment thread, the same for everything that has one, and where the comments on a stay are in the API. |
| `src/components/` | Shared components. `ui/` holds the ones copied from shadcn/ui. |
| `src/config/` | Reading `config.json`. |
| `src/forms/` | Form fields, the fields of a stay and of a facility, the choice of a role, the checks on dates, and putting the API's validation errors on fields. |
| `src/i18n/` | The message catalogues, the choice of a language, and the messages for the API's codes. |
| `src/lib/` | Helpers, such as `plain-date.ts` for dates without a time. |
| `src/screens/` | One component per screen. `src/router.tsx` maps URLs to them. |

A date without a time, such as a night, stays the `yyyy-MM-dd` string that the
API sends. Calculate with it and format it with `src/lib/plain-date.ts`, never
with a `Date` of its own (ADR-0021).

Every text shown to users is a message in `src/i18n/en.ts`; ESLint rejects
literal text in JSX. Every message also needs a translation in `src/i18n/sv.ts`,
or the build does not type-check. A new language is a catalogue of its own, in
`src/i18n/catalogues.ts`, with a name in `src/components/language-select.tsx`.

An invitation link carries a secret token in its fragment (ADR-0021).
`src/auth/invitation-token.ts` moves it to session storage before the router
reads the address. Never log the token or the link, and never put either in an
error or in a URL that is sent to a server.

## The API client

These files in `src/api/` make up the client:

| File | What it is |
|---|---|
| `openapi.json` | The API's OpenAPI document. Every build of `FacilityManagementService.API` writes it. Never edit it by hand. |
| `schema.d.ts` | TypeScript types generated from `openapi.json` by [openapi-typescript](https://openapi-ts.dev/). Never edit it by hand. |
| `client.ts` | Written by hand: `createApiClient`, built on [openapi-fetch](https://openapi-ts.dev/openapi-fetch/), and named types for problems, validation errors and warnings. It attaches the access token and the idempotency key. |
| `api-error.ts` | `ApiError`, for an error status, and `NetworkError`, for no answer. The client throws them, so TanStack Query sees every failure. |

After changing an endpoint or a contract in the API:

```shell
dotnet build FacilityManagementService.API   # from the repository root: writes openapi.json
pnpm generate:api                            # from web/: writes schema.d.ts
pnpm typecheck
```

Commit `openapi.json` and `schema.d.ts` with the API change. CI builds the API,
regenerates both files and fails if they differ from what is committed, or if
the frontend no longer type-checks against the new contract.

Reads are query options in `queries.ts`, for `useQuery` and the router's
loaders. Commands go through `useCommand`:

```tsx
const createFacility = useCommand({
  send: (api, input: { name: string; capacity: number }) =>
    dataOf(api.POST("/facilities", { body: input })),
  invalidates: [["facilities"]],
});

createFacility.run({ name: "Lake Cabin", capacity: 12 });
// createFacility.error is an ApiError or a NetworkError: show errorMessage(intl, error).
// createFacility.data.warnings is a union on code: show warningMessage(intl, warning).
```

It makes one idempotency key per user action. Running the same input again
after a failure sends the same key, and another input makes a new one
(ADR-0017). Queries and commands retry network failures, timeouts and `502`,
`503` and `504` for about a minute, which covers a cold start (ADR-0006).

Problem, validation and warning codes are string unions (`ProblemCode`,
`ValidationErrorCode`, `WarningCode`), so a translation table typed as
`Record<ProblemCode, string>` does not compile until every code has a message
(ADR-0017).
