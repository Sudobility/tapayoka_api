# tapayoka_api

> **Git policy — never auto-commit or auto-push.** Leave your work in the working tree.
> Run `git commit`, `git push`, or `gh pr create` **only when the user explicitly asks in
> that turn**. Approval for an earlier change does not carry forward, and finishing a task
> is not permission to commit it. Stay on the current branch; do not create feature branches.

Backend API for the Tapayoka QR-to-device cashless payment system. Hono + Bun + Drizzle +
PostgreSQL.

## Stack

- **Runtime**: Bun (entry `src/index.ts`, exports `{ port, fetch }` for Bun.serve)
- **Framework**: Hono
- **Database**: PostgreSQL + Drizzle ORM, schema `tapayoka`
- **Auth**: Firebase Admin SDK (ID-token verification)
- **Crypto**: ethers.js (server signs authorizations, verifies device signatures)
- **Payments**: Stripe
- **Validation**: Zod
- Shared code from private `@sudobility/*` packages (GitHub Packages; needs `read:packages`)

## Commands

```bash
bun install          # install deps
bun run dev          # dev server, hot reload (default port 3000)
bun run start        # run from src; start:prod runs built dist/index.js
bun run build        # bundle to dist/ (target bun)
bun run test:unit    # unit tests (vitest run). No DB. THIS is what CI runs.
bun run test:watch   # vitest watch
bun run test:db      # DB tests (*.db.test.ts), MANUAL, never in CI.
                     #   Needs TEST_DATABASE_URL at localhost. No *.db.test.ts files
                     #   exist yet, so it exits non-zero ("No test files found") — expected.
bun run typecheck    # tsc --noEmit
bun run lint         # eslint src
bun run format       # prettier --write src
bun run db:migrate   # runs initDatabase(): idempotent CREATE ... IF NOT EXISTS + enum migs
```

There is **no `test` script** — `bun run test` fails. Use `bun run test:unit`.

## Architecture

- `src/app.ts` — the Hono app: logger, CORS, API request/response body logging, top-level
  `GET /` + `GET /health`, mounts routes at `/api/v1` and the MCP server at the root.
  Importing it opens no database connection (tests import the app from here).
- `src/index.ts` — entry: imports the app, calls `initDatabase()` on startup, exports
  `{ port, fetch }`.
- `src/mcp/` — the MCP server: `index.ts` (wiring), `tools/*.ts` (one tool per route,
  grouped by route file). `skills/` at the repo root is what the plugin download ships.
- `src/routes/index.ts` — central route tree (read this first to see auth layering).
- `src/middleware/firebaseAuth.ts` — verifies the bearer token (a Firebase ID token, or an
  MCP access token resolved to its user), auto-creates user record. The ONLY place routes
  verify tokens.
- `src/middleware/roleGuard.ts` — enforces `vendor`/`buyer` role separation.
- `src/services/` — `crypto` (ETH sign/verify), `authorizationPayload`, `firebase`,
  `stripe`, `resolveTier`.
- `src/db/index.ts` — Drizzle client + `initDatabase()` (raw SQL schema creation).
  `src/db/schema.ts` — table/enum definitions.

### Route auth layering (actual, non-obvious)

- Public (no auth): `/api/v1/health`, **`/api/v1/buyer/devices`** (public, despite being
  under /buyer).
- Firebase auth: `/api/v1/buyer/{orders,authorizations,payment-methods,telemetry}`,
  `/api/v1/me`, `/api/v1/entities`, `/api/v1/invitations`.
- Firebase + `vendor` role: `/api/v1/device-setup` and everything under
  **`/api/v1/entities/:entitySlug/*`** (`locations`, `models`, `offerings`, `devices`,
  `device-slots`, `orders`, `qr`). There is **no flat `/vendor/*` prefix** — vendor ops are
  entity-scoped.

## MCP server (keep in sync with the API)

This API serves its own MCP server at `/mcp` (`@sudobility/mcp_service`), wired in
`src/mcp/index.ts` and mounted in `src/app.ts`. Each tool wraps one route and calls it
in-process with the caller's credential, so a tool can never do more than the route allows.

**Whenever a route is added, changed, or removed, update the MCP server in the same
change:**

- New route: add a tool for it in `src/mcp/tools/` (the file named after the route file).
- Changed path, parameters, body, or behavior: update the tool's `route`, `input`, and
  `description`. Tool inputs reuse the field schemas in `src/schemas/index.ts`
  (`schema.shape.field.describe(...)`), so a new field in a schema still needs a line in
  the tool.
- Removed route: remove its tool.
- If the change affects how the API is used, update `skills/*/SKILL.md` too; those files
  are what users download from `GET /mcp/plugin.zip`.

`bun run test:unit` enforces this: `tests/mcp-coverage.test.ts` fails when a route has no
tool, a tool names a route that no longer exists, or an input field has no description. A
route may be listed in that test's `ignore` only with a comment saying why (it is empty
today: all 65 routes have a tool).

Other facts:

- Sign-in is OAuth (`/oauth/*`, `/.well-known/oauth-*`): the MCP client sends the user to
  `APP_URL/oauth/authorize` in the **vendor** web app, which approves with the user's
  Firebase ID token. The issued access token (`mcpat_...`) is accepted by
  `src/middleware/firebaseAuth.ts` as that user (it wraps the verifier with
  `mcp.wrapVerifyIdToken`). `src/mcp/index.ts` must keep passing the *unwrapped*
  `verifyFirebaseIdToken` to the approval endpoint, so an MCP token cannot approve new
  connections. An MCP token carries only uid / email / email_verified: do not read other
  claims (`name`, custom claims) from the decoded token in route code.
- Routes that answer with `piSuccessResponse` (`{ success, data, pi }`) need a tool with
  `run` + `withPiCommand` (`src/mcp/tools/common.ts`), or the signed `pi` command is lost.
- OAuth state lives in `tapayoka.mcp_oauth_{clients,requests,tokens}`, created by
  `src/db/mcp-oauth.ts` at the end of `initDatabase()` like every other table.
- `GET /mcp/plugin.zip` zips `skills/` with an MCP config; `GET /mcp/info` describes it
  for the frontends. Set `API_URL` in production so both carry the public origin. The
  Docker image must contain `skills/` (`.dockerignore` re-includes it after `*.md`).
- `/mcp`, `/oauth/*` and `/.well-known/*` are outside `/api/*`, so the body-logging
  middleware never logs OAuth codes or tokens. Keep it that way.

## Database

Schema `tapayoka`; created idempotently by `initDatabase()` (raw `CREATE ... IF NOT EXISTS`
+ enum migrations) on startup and via `db:migrate`, not by drizzle-kit migrations. Tables:
`users`, `entities`, `entity_members`, `entity_invitations`, `offerings`,
`device_offerings`, `orders`, `authorizations`, `device_logs`, `admin_logs`,
`vendor_locations`, `vendor_models`, `vendor_offerings`, `vendor_devices`,
`vendor_device_slots`, `mcp_oauth_clients`, `mcp_oauth_requests`, `mcp_oauth_tokens`.
`entities*` tables come from `@sudobility/entity_service`; `mcp_oauth_*` from
`@sudobility/mcp_service`.

## Environment

Loaded by `src/lib/env-helper.ts` from `.env` → `.env.local` → `.env.<NODE_ENV>` →
`.env.<NODE_ENV>.local` (later wins), then `process.env`. Use `getEnv` / `getRequiredEnv`,
not `process.env` directly.

- `DATABASE_URL` — app only. Tests never read it: `tests/setup.ts` deletes it, so a prod URL
  in your shell cannot reach a test.
- `TEST_DATABASE_URL` — `test:db` only. Must be exactly `localhost`; the guard refuses any
  other host, `127.0.0.1` included.
- `SERVER_ETH_PRIVATE_KEY`, `STRIPE_SECRET_KEY`, `FIREBASE_PROJECT_ID`,
  `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `PORT` (default 3000).
- `API_URL` — public origin of this API, for the MCP server's OAuth metadata and plugin
  download. Optional (derived from the request), but set it in production.
- `APP_URL` — origin of the vendor web app, which hosts the MCP approval page
  (`/oauth/authorize`). Defaults to `https://tapayoka.com`.

## Gotchas

- Default port is 3000 locally; the Docker image exposes/health-checks `8025` (set via
  `PORT`).
- `bunfig.toml` was removed deliberately (its `[test] preload` was dead config — tests use
  vitest, not `bun test`). Don't reintroduce it.
- CI uses the shared reusable workflow `johnqh/workflows/.../unified-cicd.yml`; NPM publish
  is skipped (app server, not a library).
