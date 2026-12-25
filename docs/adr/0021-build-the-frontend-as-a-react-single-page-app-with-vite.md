# ADR-0021: Build the frontend as a React single-page app with Vite

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Gustav Gybäck (sole developer)

## Context

The backend now covers facilities, invitations, stays and comments end to end
(#8), and the next step is the web frontend that relatives use. Earlier ADRs
already set most of the requirements. None of them chooses the stack, how the
frontend is built and configured, or where its code lives. ADR-0002 only
mentions a "planned React/Next.js frontend".

Forces:

- **Hosting must cost nothing.** The frontend must not add a recurring cost,
  and must not be able to run up a bill if usage spikes. At the time of
  writing, the Static Web Apps free plan includes 100 GB of bandwidth a month
  per subscription and has no overage billing: past its quota it stops
  serving rather than charging. The Container Apps consumption plan includes
  180,000 vCPU-seconds, 360,000 GiB-seconds and 2 million requests a month per
  subscription. The API already uses that grant, and usage past it is billed.
  A frontend that needs its own server process at run time would draw on the
  same grant, or need a paid plan.
- **Nothing runs on a server in production.** ADR-0006 hosts the frontend on
  the Azure Static Web Apps free tier "as a static or single-page build, so
  no second server-rendering container is needed". The free tier serves files,
  with routing rules and response headers from a config file. Server-side
  rendering and middleware would need a managed backend, which the tier does
  not cover.
- **The API is on another origin and uses bearer tokens.** ADR-0015 has the
  browser sign in with the authorisation code flow and PKCE, using a generic
  OpenID Connect client rather than a provider SDK, and call the API with an
  access token. It rejects a backend-for-frontend. Every screen is behind
  sign-in and shows one family's private data, so server rendering would gain
  nothing for search engines or first paint: there is nothing public to index,
  and nothing to render before the token is known.
- **Tokens live in the browser, so XSS matters.** ADR-0015 requires short
  token lifetimes and a strict Content Security Policy on the frontend.
- **One build, every environment.** ADR-0007 configures the API only through
  the environment and builds each image once in CI. The frontend runs in four
  places: the Vite dev server, the Compose stack on a developer's machine,
  staging on the homelab (#88) and Static Web Apps. They differ in the API
  base URL and the OIDC authority and client id. The mock OIDC server must be
  reached under the same address by the browser and the `api` container
  (`docs/docker-compose.md`), so its address is only known when the stack is
  configured.
- **The client is generated from the API.** ADR-0002 and ADR-0017 generate a
  TypeScript client from the OpenAPI document (#17). ADR-0017 drops URL
  versioning because "the SPA is the only client and ships with a client
  generated from the same build, so a breaking change ships with the client
  that handles it". Problem codes, validation codes and warnings arrive as
  typed unions, so a translation table that misses a code does not compile.
- **The frontend translates everything.** ADR-0017 sends codes and typed
  parameters, never text for users, and expects the frontend to format dates
  for the user's locale and pick plural forms itself, for example with ICU
  MessageFormat.
- **Every `POST` needs an idempotency key.** ADR-0017 wants a new UUID per
  user action, reused for every retry of that action.
- **Cold starts are visible.** ADR-0006 scales the API to zero and lets the
  database auto-pause. The first request after a quiet spell can take seconds
  for the API and up to a minute for the database. The frontend must show a
  clear loading state rather than an error.
- **Relatives use phones.** Most bookings will be made or checked on a phone.
  ADR-0002 also mentions a mobile client, which is not decided yet.
- **Dates are plain dates.** A stay is a set of nights (ADR-0005), sent as
  `yyyy-MM-dd` (ADR-0017). Converting them to points in time in the browser's
  time zone is a classic source of off-by-one-day bugs.
- **Solo developer, portfolio piece.** The developer has built several React
  apps with TypeScript, TanStack Query, Tailwind CSS and Radix-based
  components, and has used Next.js. Spare time goes further with familiar
  tools, and every dependency is one more thing to keep up to date.
- **Licensing.** ADR-0011 and ADR-0017 avoided libraries that went
  commercial. The same caution applies here.

## Decision

We will build the frontend as a **client-rendered single-page app in React
and TypeScript, built with Vite**, in a `web/` folder of this repository. CI
builds it once into static files. The same files are served by an nginx
container image in Compose and deployed to Static Web Apps in production. The
SPA reads its environment from a `config.json` file next to `index.html` at
startup.

The choice is driven by cost. A build of static files is the cheapest thing to
host. On the Static Web Apps free plan it costs nothing, cannot be billed, uses
none of the API's Container Apps grant, and loads while the API is still
starting from zero.

### Framework and build

- **React with TypeScript** in strict mode, rendered entirely in the browser.
  There is no server rendering, no server components and no server code in
  the frontend.
- **Vite** builds and serves it in development. The build is a folder of
  static files: `index.html`, hashed scripts and styles, and assets.
- The app is **mobile first**: every screen is designed for a phone width
  first and widened from there.

### Repository layout

- The frontend lives in **`web/`** at the repository root, next to the .NET
  projects and outside the solution. It has its own `package.json`, lock file
  and README.
- An API change and the frontend change it needs land in the **same pull
  request**, so the promise in ADR-0017 holds by construction.
- **pnpm** is the package manager. The Node.js version is the current LTS
  release, pinned in `package.json` (`engines` and `packageManager`) and read
  by CI from there, in the same way as `global.json` for .NET.

### The generated client

- The API writes its OpenAPI document at build time (ADR-0017). The
  TypeScript types are generated from it with **openapi-typescript**, and
  requests go through **openapi-fetch**, a small typed `fetch` wrapper. Both
  are MIT-licensed, and generate types only, not classes.
- The generated file is **committed** under `web/src/api/`. CI regenerates
  it from the API it just built and fails if the result differs. An API
  change that breaks the frontend then fails the type check in the same pull
  request.
- One small wrapper around the client, written by hand, does what every call
  needs: it attaches the access token, sends `Idempotency-Key` on every
  `POST`, and turns a problem details response into a typed error carrying
  its `code`, `status`, `traceId` and fields.
- **Idempotency keys** are made when the user acts, not when the request is
  sent. A mutation gets its key as part of its input, so every retry of that
  mutation, automatic or by the user pressing "Try again", sends the same key.
  Changing the input after an error makes a new key, as ADR-0017 requires.

### Server state and data fetching

- **TanStack Query** holds everything that comes from the API: caching,
  loading and error states, retries and invalidation after a command. There
  is no global client store such as Redux. What is not server state lives in
  components or in the URL.
- Queries retry network failures, timeouts and `502`, `503` and `504` with
  backoff for about a minute, which covers a cold database (ADR-0006). After a
  few seconds the loading state says the service is waking up, with the same
  wording as the help page (#19). Other `4xx` responses are not retried.
- A command's response is used as returned, including its `warnings`
  (ADR-0017). After a command, the queries it affects are invalidated. The
  frontend never guesses the result of a command it has not seen succeed.

### Routing

- **TanStack Router** maps URLs to screens. Route params and search params
  are typed and validated, so a stay id or a date filter in the URL has a
  type, and links to a route that does not exist do not compile. Its loaders
  prefetch through TanStack Query, so a screen does not load its data twice.
- URLs use the browser history API, not `#` fragments. Both hosts serve
  `index.html` for any path that is not a file (see
  [Serving the build](#serving-the-build)).
- Routes follow what users see, not the API's paths. Where they name the same
  thing they use the same ids, for example `/stays/{stayId}`.

### Sign-in

- **oidc-client-ts** is the OpenID Connect client, with
  **react-oidc-context** for React. It speaks the standard protocol with any
  compliant provider (ADR-0015), so the same build signs in against the mock
  server in Compose and Entra External ID in production.
- The SPA uses the authorisation code flow with PKCE and renews tokens with
  **refresh tokens**, not silent renewal in a hidden iframe. Browsers that
  block third-party cookies break iframe renewal. Entra limits refresh tokens
  issued to an SPA to 24 hours, so a relative signs in again at most once a
  day.
- Tokens are kept in **session storage**: they survive a reload but not
  closing the tab, and they are never written to local storage. Any script
  that runs in the page can read any browser storage, so the defence against
  token theft is the Content Security Policy below, not where the token is
  kept.
- A signed-in identity that is not linked to a user gets
  `user-not-registered` from the API (ADR-0015). The SPA then shows one
  screen that explains how to get an invitation, and nothing else.
- An invitation link carries its token in the **URL fragment**, for example
  `/invitations/accept#token=...`. Browsers never send a fragment to a
  server, so the token does not reach the hosts' access logs. The SPA reads
  it, removes it from the address bar, signs the user in if needed and sends
  it in the body of `POST /invitations/accept` (ADR-0017).

### Translation

- **react-intl** (FormatJS, BSD-licensed) formats every message. It uses ICU
  MessageFormat directly, which handles plural forms, and `Intl` for dates and
  numbers, as ADR-0017 expects.
- Every text shown to users comes from a message catalogue, one per language.
  English is the source catalogue, and a check in CI fails when another
  catalogue is missing a message.
- Messages for problem, warning and validation codes are typed against the
  generated unions (ADR-0017), for example `Record<ProblemCode, ...>`. An
  unknown code falls back to a message chosen by status, never to the
  server's `detail` or `message`.
- The language follows the browser's preferred languages, and the user can
  change it. The choice is kept in local storage. It is not sent to the API,
  which has no use for it.

### Dates

- A night or any other date without a time is kept as its `yyyy-MM-dd`
  string, or as a plain date value built from it, and never as a JavaScript
  `Date` at midnight in some time zone. Arithmetic on nights, such as the
  nights between arrival and departure, uses functions that work on plain
  dates.
- Points in time from the API (ISO 8601 with `Z`) are shown in the browser's
  time zone.
- All formatting for users goes through react-intl, so it follows the chosen
  language.

### Components and styling

- **Tailwind CSS** for styling, and **shadcn/ui** for components. shadcn/ui
  copies components built on **Radix UI** primitives into the repository
  instead of installing a component library. Radix provides keyboard support,
  focus management and ARIA for dialogs, menus, popovers and selects. The
  components are ours to change, and there is no library upgrade that can
  rewrite them. All of these are MIT-licensed.
- The screens follow WCAG 2.2 at level AA.
- The calendar for overlapping stays is designed in #10, on top of these
  components.

### Forms

- **React Hook Form** handles form state.
- Validation stays in the Application validators (ADR-0011, ADR-0017). The
  form checks only what the browser can see at once, such as a required field
  or a departure before the arrival, for immediate feedback. Everything else
  comes back as a `validation-failed` problem, and its `errors` are put on the
  fields by their camelCase property names (ADR-0017). There is no second
  schema that copies the server's rules.
- A form's submit button is disabled while its command runs, and the
  idempotency key makes a double submit harmless anyway.

### Runtime configuration

- At startup, before rendering, the SPA fetches **`/config.json`** from its
  own origin. It holds the API base URL, the OIDC authority, the client id and
  the scopes. Nothing environment-specific is compiled into the build.
- None of these values is a secret. An SPA's client id is public by design.
- The Vite dev server serves a `config.json` for the API and the mock server
  running locally.
- The nginx image writes `config.json` from environment variables when the
  container starts (`WEB_API_BASE_URL`, `WEB_OIDC_AUTHORITY`,
  `WEB_OIDC_CLIENT_ID`, `WEB_OIDC_SCOPES`). Compose sets them, so the stack
  can use the same `OIDC_HOST` for the browser and the `api` container.
- The production deployment writes `config.json` into the build folder from
  the infrastructure's outputs before uploading it to Static Web Apps.
- `config.json` and `index.html` are served with `Cache-Control: no-cache`,
  and the hashed files with a long lifetime, so a deployment reaches users on
  their next load.

### Serving the build

- CI builds `web/` **once** per commit. The image and the Static Web Apps
  deployment both use that output, so what runs in production is what ran in
  staging, as ADR-0007 requires of the API image.
- The **image** is the unprivileged nginx image with the build copied in. It
  serves `index.html` for any path that is not a file, sets the security
  headers below, writes `config.json` on start, and listens on the port given
  by an environment variable. It has no health endpoint that needs anything
  but nginx. CI pushes it to GHCR next to the API image, and staging pulls it
  (#88).
- **Static Web Apps** gets the same files with a `staticwebapp.config.json`
  that does the same: a navigation fallback to `index.html`, the same
  headers and the same cache rules. The deployment uploads the built folder
  and does not build it again.
- **Security headers** are the same on both hosts:
  - a Content Security Policy with `default-src 'self'`, no `unsafe-inline`
    or `unsafe-eval` for scripts, `connect-src` limited to the frontend's own
    origin, the API and the OIDC authority, `frame-ancestors 'none'` and
    `object-src 'none'`;
  - `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and
    `Strict-Transport-Security` where the host uses HTTPS.
- Because `connect-src` names the API and the OIDC authority, the policy is
  written from the same values as `config.json`, by the container on start and
  by the production deployment.

### Quality checks

- **ESLint** and **Prettier**, run in CI and in the editor.
- `tsc --noEmit` in CI, with the generated client up to date.
- **Vitest** with **Testing Library** for components and hooks, and **Mock
  Service Worker** to answer API calls with the generated types, including
  problems, warnings and cold-start delays.
- **Playwright** for a few end-to-end journeys through the real stack in
  Compose: sign in with the mock server, accept an invitation, create a stay,
  see a capacity warning.
- **axe** checks for accessibility in the component and end-to-end tests.

## Options considered

### Framework and rendering

#### Option 1: React SPA built with Vite (chosen)

- Pros: The output is static files, which is exactly what Static Web Apps
  free and a plain nginx image serve; fits ADR-0015's browser sign-in and
  bearer tokens without a server; one artifact runs in every environment
  with `config.json`; React is the developer's strongest frontend library and
  the largest ecosystem; Vite builds and reloads fast and has few opinions;
  React keeps React Native available for a mobile client.
- Cons: Nothing renders until the scripts have loaded, which a server
  rendered page would avoid. Acceptable when every screen needs a token
  first. Routing, data fetching and structure are our choices to make and
  keep consistent, rather than a framework's.

#### Option 2: Next.js with static export

- Pros: The developer has used it; file-based routing and structure out of
  the box; can move to server rendering later by changing hosting.
- Cons: A static export turns off what Next.js is chosen for: server
  components that fetch data, route handlers, middleware, image optimisation
  and rewrites. Dynamic routes such as `/stays/[stayId]` must be listed at
  build time with `generateStaticParams`, which ids created at run time cannot
  be, so they become query strings or catch-all routes with a fallback.
  Configuration through `NEXT_PUBLIC_*` variables is compiled in, so a build
  per environment or the same `config.json` workaround is needed anyway. It
  carries the weight of a server framework for an app that has no server.

#### Option 3: Next.js or Remix with server rendering

- Pros: Fast first paint; data fetched on the server; a backend-for-frontend
  could keep tokens out of the browser.
- Cons: Needs a server in production, which ADR-0006 rules out on the free
  tier, and a second container to run and patch. On Container Apps it draws
  on the API's billable grant and has its own cold start; ADR-0015
  rejected the backend-for-frontend; nothing public to render for search
  engines.

#### Option 4: Angular, Vue or Svelte as an SPA

- Pros: Each can produce the same kind of static build. Angular gives a
  complete, opinionated framework; Vue and Svelte are smaller and simpler.
- Cons: The developer would learn a framework on the project, which ADR-0002
  rejected for the backend for the same reason; smaller ecosystems for the
  pieces chosen here; no path to sharing code with a React Native client.

#### Option 5: Blazor WebAssembly

- Pros: C# on both sides, so contracts could be shared without generation.
- Cons: A large download and a slow first load on phones, on top of the API's
  cold start; a much smaller component ecosystem; ADR-0002 and ADR-0017
  already chose a generated TypeScript client.

### Hosting in production

| | Static Web Apps free | Served by the API on Container Apps | A second container app for the frontend |
|---|---|---|---|
| Monthly cost at family usage | 0 | 0 | 0 |
| Can it be billed? | No, there is no overage on the free plan | Yes, past the shared Container Apps grant | Yes, past the shared Container Apps grant |
| First page on a cold visit | Immediate, from the CDN | Waits for the API replica to start | Waits for its own replica to start |
| Origins | Two, so CORS and preflights | One | Two |
| Pieces to run | API image, SWA resource, `staticwebapp.config.json` | API image only | Two images, two apps |

#### Option 1: Static Web Apps free plan (chosen)

- Pros: Costs nothing and cannot be billed; draws nothing from the API's
  Container Apps grant; the app shell loads at once from the CDN, so a cold
  API shows as a waking-up message (ADR-0006) instead of a blank page; managed
  TLS and a custom domain are included; it is what ADR-0006 already chose.
- Cons: A second Azure resource and deployment; two origins, so the API
  needs CORS and every `POST` with `Authorization` or `Idempotency-Key`
  sends a preflight (cached with `Access-Control-Max-Age`); routing,
  headers and `config.json` are written for Static Web Apps as well as for
  nginx.

#### Option 2: Served by the API from `wwwroot`

- Pros: One image and one Azure resource; one origin, so no CORS, no
  preflights and a shorter `connect-src`; the API could serve `config.json`
  from its own configuration (ADR-0007, constraint 1); the Compose stack
  needs no `web` service (#88). Within the free grant, static files add a
  negligible number of requests.
- Cons: The API scales to zero (ADR-0006), so the first visit of the day
  shows a blank page for the seconds the replica takes to start, before the
  app can say anything; static files share the API's billable grant; a
  frontend-only change needs a new API image and revision; it reverses
  ADR-0006's hosting choice, and ADR-0015 and ADR-0017 assume two origins,
  so it would need a superseding ADR.

#### Option 3: A second container app serving the frontend

- Pros: Same image as Compose; separate deployments for API and frontend.
- Cons: Its own cold start on top of the API's, and it draws on the same
  billable grant, with nothing gained over Option 1.

#### Option 4: Another free static host (GitHub Pages, Cloudflare Pages)

- Pros: Also free; Cloudflare Pages supports headers and SPA fallback.
- Cons: GitHub Pages cannot set response headers, so no
  `frame-ancestors` and only a `<meta>` CSP, and has no real SPA fallback.
  Cloudflare is a second cloud account outside the Azure subscription,
  budget alert and Terraform state, for no saving over Option 1.

### Repository

#### Option 1: A `web/` folder in this repository (chosen)

- Pros: An API change and the frontend change it needs are one pull request,
  which ADR-0017's unversioned API relies on; the generated client is checked
  against the API from the same commit; one CI workflow builds both images;
  one issue tracker and one history for the portfolio.
- Cons: The repository mixes .NET and Node.js tooling; CI runs both toolchains
  unless jobs are filtered by path.

#### Option 2: A separate repository

- Pros: Each repository has one toolchain; separate CI and release cadence.
- Cons: The client must be published or copied between repositories, and an
  API change and its frontend change can no longer land together, so the API
  would need versioning that ADR-0017 decided against.

### Runtime configuration

#### Option 1: `config.json` fetched at startup (chosen)

- Pros: One build for every environment; values can change without a
  rebuild; works the same on nginx and Static Web Apps.
- Cons: One more request before the first render; the file and the CSP must
  be written by each host.

#### Option 2: Build-time environment variables, one build per environment

- Pros: Simplest; no request at startup.
- Cons: What runs in production is not what ran in staging; the Compose
  stack's mock server address is only known when the stack is configured, so
  each homelab would need its own image.

#### Option 3: Same origin for frontend and API, with relative URLs

- Pros: No API URL to configure, and no CORS.
- Cons: ADR-0006 puts them on different services and origins in production;
  the OIDC authority would still need configuring.

### Server state

#### Option 1: TanStack Query (chosen)

- Pros: Built for caching, retrying and invalidating server data; the
  developer knows it; MIT-licensed.
- Cons: One more concept to learn for a contributor who has not used it.

#### Option 2: Redux Toolkit with RTK Query

- Pros: One store for server and client state.
- Cons: More ceremony; this app has little client state to share.

#### Option 3: Fetching in each component with `useEffect`

- Pros: No dependency.
- Cons: Caching, retries, races and invalidation written by hand on every
  screen.

### Routing

#### Option 1: TanStack Router (chosen)

- Pros: Typed route and search params, checked at compile time; loaders that
  work with TanStack Query; made for client-rendered apps.
- Cons: Younger and less widely known than React Router.

#### Option 2: React Router

- Pros: The most widely used router; familiar.
- Cons: Its typed routes come with its framework mode, which leans towards
  server rendering; in plain SPA mode params and search params are untyped
  strings.

### Translation

#### Option 1: react-intl (chosen)

- Pros: Built on ICU MessageFormat and `Intl`, as ADR-0017 expects; mature;
  BSD-licensed.
- Cons: More verbose to use than some alternatives.

#### Option 2: i18next with react-i18next

- Pros: The most popular choice; lazy loading of catalogues and many plugins.
- Cons: Its own message syntax by default; ICU needs a plugin, and the two
  syntaxes are easy to mix.

#### Option 3: Lingui

- Pros: ICU messages, extraction from source code, small runtime.
- Cons: Relies on a compile step and macros; smaller community.

### Components

#### Option 1: Tailwind CSS with shadcn/ui on Radix (chosen)

- Pros: Accessible primitives; the code lives in the repository and can be
  changed freely; the developer knows the stack; small bundles.
- Cons: Copied components do not update themselves; long class lists in
  markup.

#### Option 2: A complete component library (MUI, Mantine, Chakra)

- Pros: Everything ready-made, including date pickers and tables.
- Cons: Its look and its upgrades are the library's; larger bundles; some
  have moved parts behind a paid licence.

## Consequences

### Positive

- Hosting the frontend in production costs nothing and cannot produce a
  bill, and it leaves the whole Container Apps grant to the API.
- The frontend needs nothing but a static file host, so it fits the free
  tier and the homelab equally well, and both run the same files. If Static
  Web Apps ever stops being free, the same files can be served by the API or
  any other static host without changing the code.
- API and frontend change together, and a breaking API change fails the
  frontend's type check in the same pull request.
- Every problem, warning and validation code has a translation, or the build
  fails.
- A double tap or a retry never runs a command twice, and the user sees the
  original result.
- Cold starts show up as a waking-up message, not as an error.

### Negative

- The repository and CI need both .NET and Node.js toolchains.
- Nothing appears until the scripts and `config.json` have loaded, and an
  API cold start comes on top of that on the first visit of the day.
- Tokens are held in the browser, so the Content Security Policy must stay
  strict: no inline scripts and no third-party scripts, analytics included.
- Relatives sign in again at most once a day, because of the 24-hour limit
  on SPA refresh tokens.
- `config.json` and the security headers are written in two places, by the
  container and by the production deployment, and must stay in step.
- Copied shadcn/ui components and several small libraries are ours to keep
  up to date.

### Follow-up

- Write the OpenAPI document at build time and generate the TypeScript client
  with openapi-typescript and openapi-fetch, committed and checked in CI
  ([#17](https://github.com/gyback/facility-management/issues/17)).
- Scaffold `web/` with the stack above, the client wrapper, sign-in and
  `config.json`, and add its lint, type check, test and build to CI
  ([#93](https://github.com/gyback/facility-management/issues/93)).
- Build the `web` image, push it to GHCR, and add it to the Compose stack
  ([#88](https://github.com/gyback/facility-management/issues/88)).
- Deploy the build to Static Web Apps from the production workflow, with
  `staticwebapp.config.json` and `config.json` written from the
  infrastructure's outputs
  ([#13](https://github.com/gyback/facility-management/issues/13)).
- Have the bootstrap command and the invitation endpoints give the full
  invitation link with the token in the fragment, which needs the frontend's
  base URL in the API's configuration
  ([#94](https://github.com/gyback/facility-management/issues/94)).
- Design the calendar view for overlapping stays
  ([#10](https://github.com/gyback/facility-management/issues/10)).
- Add the cold-start explanation to the help page
  ([#19](https://github.com/gyback/facility-management/issues/19)).
- Decide whether the mobile client is a native app, and if so whether it is
  React Native sharing the client, queries and translations with `web/`, in
  a new ADR when it is needed.

## References

- [ADR-0002: Use C# and .NET for the backend](0002-use-csharp-and-dotnet-for-the-backend.md)
- [ADR-0006: Deploy to Azure free tiers with the homelab as staging](0006-deploy-to-azure-free-tiers-with-homelab-staging.md)
- [ADR-0007: Keep the deployment portable between Azure and the homelab](0007-keep-the-deployment-target-portable.md)
- [ADR-0015: Authenticate with Entra External ID and link identities to users by invitation](0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)
- [ADR-0017: Use minimal APIs with problem details, warnings and idempotency keys](0017-use-minimal-apis-with-problem-details-warnings-and-idempotency-keys.md)
- [Docker Compose stack](../docker-compose.md)
- [#91: Decide the frontend stack](https://github.com/gyback/facility-management/issues/91)
- Microsoft, [Configure Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/configuration)
- Microsoft, [Quotas in Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/quotas)
- Microsoft, [Billing in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/billing)
- Microsoft, [Refresh tokens in the Microsoft identity platform](https://learn.microsoft.com/entra/identity-platform/refresh-tokens)
- Next.js, [Static exports](https://nextjs.org/docs/app/guides/static-exports)
- IETF, [OAuth 2.0 for Browser-Based Applications](https://datatracker.ietf.org/doc/draft-ietf-oauth-browser-based-apps/)
- [oidc-client-ts](https://github.com/authts/oidc-client-ts)
- [TanStack Query](https://tanstack.com/query) and [TanStack Router](https://tanstack.com/router)
- [openapi-typescript and openapi-fetch](https://openapi-ts.dev/)
- [FormatJS / react-intl](https://formatjs.github.io/)
- [shadcn/ui](https://ui.shadcn.com/) and [Radix UI](https://www.radix-ui.com/)
