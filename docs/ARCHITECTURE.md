# Architecture

A single-page application: SvelteKit 3 with Svelte 5 runes, built by `adapter-static` into plain files (`ssr = false`,
fallback page `200.html`) and served by nginx. There is no server-side code in this repository and no backend source: all
data and every business rule live behind the HTTP API described in [API_CONTRACT.md](API_CONTRACT.md).

```
src/
  routes/            one folder per screen (overview, expenses, vendors, accounts, journals, ledger, banking,
                     reconciliation, reports, audit, settings) plus login and register
  lib/
    api/client.ts    fetch wrapper: bearer token, JSON, ApiError, Idempotency-Key header, zod validation of responses
    api/schemas.ts   zod schemas for every response the app reads
    api/index.ts     the `api` object, grouped by resource; the only place that knows URLs
    context.svelte.ts  current company, role and `can(permission)`
    session.svelte.ts  signed-in user and token (sessionStorage)
    resource.svelte.ts load state (loading, data, error) used by every page
    money.ts         decimal-string helpers: BigInt scaled arithmetic for the live balance, display formatting
    permissions.ts   the role matrix, mirrored from the API for showing and hiding controls only
    csv.ts           RFC 4180 export with a spreadsheet-formula guard
    components/      shared UI (journal editor, modal, confirm dialog, money, status chip, pager, chart)
tests/
  unit/              contract, schema, money, csv, permission and component tests (Vitest, happy-dom)
  fixtures/          real API responses captured from the seeded backend (token redacted)
  e2e/               Playwright, against a real backend
```

## Data flow

1. A page creates a `Resource` around an `api.*` call. The call runs inside an `$effect`, so changing a filter, date or
   company re-runs it.
2. `api/client.ts` adds the bearer token, parses the JSON and validates it with the zod schema. A response that does not
   match the schema is reported as an error instead of being rendered half-understood.
3. The page shows one of four states: loading, error with Retry (and the request id), empty with a call to action, or data.
4. A write calls the API, shows the server's validation messages next to the fields (`details` of a 400), and reloads.

The app keeps almost no state of its own: the current company id (localStorage), the token (sessionStorage), and the open
form's fields. It never caches financial figures across navigations.

## Money

The API sends money as strings with four decimals (`"1200000.0000"`) and accepts strings, never JSON numbers. The app
treats them as opaque text except in two places, both exact: the journal editor's running total (BigInt, value x 10 000) and
display formatting (string grouping, no rounding). `0.1 + 0.2` is `0.3` in the editor.

## Permissions

`can(role, permission)` mirrors the API's matrix so the UI can hide Post, Reverse, Approve and so on. It is a convenience:
the API answers `403` (or `404` for a company you are not in) no matter what the UI shows. The role itself comes from the
API (`GET /companies`), not from the token.

## Build and delivery

`bun run build` produces static files. The Docker image copies them into `nginx-unprivileged` (user 101, port 8080) with a
hashed Content Security Policy for the one inline bootstrap script, `Cache-Control: no-store` on the HTML shell, immutable
caching on hashed assets, and a `/healthz` endpoint. The API URL is fixed at build time (`VITE_API_URL`).
