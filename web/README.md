# Web frontend

The single-page app of
[ADR-0021](../docs/adr/0021-build-the-frontend-as-a-react-single-page-app-with-vite.md).
For now it holds only the TypeScript client for the API (#17); the app itself
is scaffolded in [#93](https://github.com/gyback/facility-management/issues/93).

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

## The API client

`src/api/` holds three files:

| File | What it is |
|---|---|
| `openapi.json` | The API's OpenAPI document. Every build of `FacilityManagementService.API` writes it. Never edit it by hand. |
| `schema.d.ts` | TypeScript types generated from `openapi.json` by [openapi-typescript](https://openapi-ts.dev/). Never edit it by hand. |
| `client.ts` | Written by hand: `createApiClient`, built on [openapi-fetch](https://openapi-ts.dev/openapi-fetch/), and named types for problems, validation errors and warnings. |

After changing an endpoint or a contract in the API:

```shell
dotnet build FacilityManagementService.API   # from the repository root: writes openapi.json
pnpm generate:api                            # from web/: writes schema.d.ts
pnpm typecheck
```

Commit `openapi.json` and `schema.d.ts` with the API change. CI builds the API,
regenerates both files and fails if they differ from what is committed, or if
the frontend no longer type-checks against the new contract.

```ts
import { createApiClient } from "./api/client";

const api = createApiClient("http://localhost:5102");
const { data, error } = await api.POST("/facilities/{facilityId}/stays", {
  params: { path: { facilityId }, header: { "Idempotency-Key": crypto.randomUUID() } },
  body: { arrival: "2027-07-10", departure: "2027-07-12", partySize: 4, status: "tentative", isExclusive: false, note: null },
});
// error is a Problem: switch on error.code. data.warnings is a union on code.
```

Problem, validation and warning codes are string unions (`ProblemCode`,
`ValidationErrorCode`, `WarningCode`), so a translation table typed as
`Record<ProblemCode, string>` does not compile until every code has a message
(ADR-0017).
