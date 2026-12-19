# Tech — SANAD server

**Updated:** 19 December 2026

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js ≥ 22.13 (`engines` in `server/package.json`; checked with Node 24) |
| Framework | Express 4 |
| Database | SQLite via `better-sqlite3` |
| Test runner | `node --test` (built in, no extra package) |
| AI | Nebius Token Factory (OpenAI-compatible) |

## Rules

### Node.js and Express

- One process, one SQLite file (`server/data/sanad.db`), WAL mode, foreign keys on.
- Start with `node src/index.js` or `npm start` from the `server/` folder.
- All times are integer milliseconds from `clock.now()`. Never use `Date.now()` directly; go through the demo clock so tests and demos can advance time.
- Error responses are `{ error: "..." }`. No stack traces in HTTP responses.
- Keep `x-powered-by` disabled.

### SQLite

- Each module creates its own tables in its `store.js` (`ensureSchema`), and `server/src/db.js` opens the file and calls the first of them. Every `CREATE TABLE` uses `IF NOT EXISTS`.
- All writes go through `better-sqlite3` synchronous calls. No async database layer.
- A table that belongs to the core Crash SOS record goes in `TABLES` in `server/src/db.js` and in the S1 test. Other modules own their own tables.

### Tests

- Run with `npm --prefix server test` from the repo root, or `npm test` from `server/`.
- Test files end in `.test.js`. The joined-server tests are in `server/test/`; each module keeps its own in `server/<module>/test/`. `npm test` lists the folders in `server/package.json`, so add a new module's folder there.
- Use `node:test` and `node:assert/strict`. No test framework packages.
- Use `:memory:` for the database in every test (a temp file only when the test is about restarting). Never read or write `server/data/` in a test.
- Keep tests fast: no real network calls, no sleep, use the demo clock to advance time.

### Nebius Token Factory

- Endpoint: `https://api.tokenfactory.nebius.com/v1/` (OpenAI-compatible).
- Called from the server only. The key never goes to the client, into a log line, or into a response body.
- Store the key in `server/.env` (git-ignored). The example is `server/.env.example`.
- Env var name: `NEBIUS_API_KEY`. Model name: `NEBIUS_MODEL` (default `Qwen/Qwen3-30B-A3B-Instruct-2507`, set in `server/src/nebius.js`). Base URL: `NEBIUS_BASE_URL`.
- Enforce a `NOTIFY_AI_TIMEOUT_S` timeout (default 5 s). On failure, keep the template and log the failure. Never delay an alert for an AI call.

### Secrets

- `server/.env` is git-ignored. Never commit a real key.
- `server/.env.example` documents every variable but contains no real values.
- `GET /api/health` returns `nebiusConfigured: true/false`. It never returns the key.

### Dependencies

Add a package only when no built-in or existing dependency does the job. Keep `package.json` dependencies minimal. Dev dependencies go in `devDependencies`.
