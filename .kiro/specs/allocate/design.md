# Design: Allocate (T12)

Written after the first version of the code, to document it and plan the remaining work.

## Overview

Code is in `server/allocate`. It is an Express router plus a store module on SQLite, and four plain web pages. It runs on its own (`npm start`, port 3012, Node 22.13 or newer with built-in `node:sqlite`) or mounts in the T0 server with `app.use(require('./allocate/router')({ db, now, simulated }))`. `dev-server.js` is the stand-alone runner with an in-memory database (or `ALLOCATE_DB`), demo routes on and fictional seed data.

## Architecture

- `router.js`: routes, error wrapper, static pages. Options: `db`, `now`, `simulated`, `demoRoutes`, `orgOf`.
- `store.js`: schema, rules and all database work. Works with any SQLite handle with `prepare` and `exec`.
- `orgs.js`: stub for T1. Three demo organisations; `actingOrg(body)` reads the `org` field and gives a 403 if unknown.
- `public/`: `allocate.html`, `give.html`, `share.html`, `common.js` (EN/BM text, fetch helper), `common.css` (TODO verify: file not read).
- `test/allocate.test.js`: 6 tests with `node --test`.

Hooks for other tickets: T10 calls `addNeed`; T11 calls `addCentre` and `setStock`; T14 reads the `programs` table; T16 draws the card from the same row.

## Data model

SQLite tables, created by `ensureSchema`:

- `relief_centres(id, name, area)`
- `relief_stock(centre_id, item, qty CHECK qty >= 0, updated_at)`, key (centre_id, item)
- `relief_needs(id, checkin_id UNIQUE, area, urgency high|medium|low, health_need, people >= 1, items JSON, taken_by, taken_at, created_at)`
- `relief_allocations(id, need_id, centre_id, item, qty > 0, org, actor, at)`
- `programs(id, kind, org, item, area, goal_qty > 0, given_qty >= 0, source, status, created_by, created_at)`. Shortages write `kind 'goods'`, `source 'allocate'`, `status 'open'`. `given_qty` is owned by T14.

Items: `food_pack`, `water`, `blanket`, `hygiene_kit`. Quantities are whole numbers, at most 100000. Text is trimmed and cut to 80 characters.

## API endpoints

Pages: `GET /allocate`, `GET /give`, `GET /share/:id`, static files under `/allocate-assets`.

| Endpoint | What it does |
|---|---|
| `GET /api/allocate/orgs` | Names of the demo organisations. |
| `GET /api/allocate?org=` | Centres with stock, needs (ranked), plan `{lines, shortages}`, and this organisation's programs. Needs an `org` that is in the demo list, else 403. Also returns `now` and `simulated`. |
| `POST /api/allocate/needs/:id/allocate` `{org, actor, lines?}` | Allocate. No lines means the suggested lines. 200 with the need and centres. |
| `POST /api/allocate/centres/:id/stock` `{org, item, qty}` | Set a stock count. |
| `POST /api/allocate/shortages` `{org, actor, item, qty, area?}` | Post a shortage. 201 if new, 200 if updated. |
| `GET /api/give/programs` | Open programs, public. |
| `GET /api/give/programs/:id` | One program, public. 404 if missing. |
| `POST /api/demo/allocate/seed`, `POST /api/demo/allocate/checkin` | Only when `demoRoutes` is true. |

## Rules

- **Ranking** (`compareNeeds`): urgency (high 3, medium 2, low 1), then health need, then more people, then older `created_at`.
- **Reasons**: each plan line lists urgency, health need (if set), people and seconds waiting.
- **Plan** (`suggestPlan`): goes through ranked open needs. For each item it tries centres with stock, same area first, then most stock left. It tracks stock used by earlier lines, so one unit is not promised twice. Unmet amounts go in the line's `short` and the total `shortages`. Needs that are met, or taken by another org, are left out.
- **Allocate** (`allocate`): one `BEGIN IMMEDIATE` transaction. Checks the need exists (404), is not taken by another org (409 "Taken by {NGO}") and is not met (409). Each line must have a valid item and quantity and not exceed what is still needed (400). Each line runs `UPDATE ... SET qty = qty - ? WHERE qty >= ?`; zero rows changed gives 409 "Not enough stock" and rolls everything back. A row goes in `relief_allocations` per line. The first allocation sets `taken_by`.
- **Post shortage** (`postShortage`): in a transaction, finds an open allocate-made goods program for the same org, item and area. If found, sets `goal_qty = given_qty + qty`. This replaces the goal, it does not add to it. Otherwise inserts a new program.
- **Program view**: id, kind, org, item, area, goal, given, still needed, status, created time, `share_url`.

## Error handling

`wrap` turns any thrown error into JSON `{error}` with `e.status`, or 500. Codes used: 400 bad input, 403 no known organisation, 404 missing need, centre or program, 409 taken, met, no stock or not enough stock. Bad JSON bodies are handled by Express's default handler (TODO verify). Rollback happens on any error inside a transaction.

## Privacy

- A need stores only the area, a health flag and counts. No name, exact place or health detail.
- `GET /api/give/programs` exposes only org, item, area, goal and given. A test checks it has no health, person or check-in text.
- Pages escape text before showing it.
- Gaps: see below. The allocate view is not limited to verified responders.

## Testing

`npm test` runs `test/allocate.test.js` (fictional data, in-memory SQLite, a fake clock). It covers:
1. ranking order and reasons;
2. same-area first, splitting, shortages, and no stock change from planning;
3. allocate lowers stock, "Taken by" and 409, all-or-nothing, 400 on bad quantities, no negative stock (including the table check);
4. a shortage shows in Give without leaked words, and a second post updates the same program;
5. a check-in sent twice makes one need, and bad check-ins are refused;
6. the demo seed is marked demo and accepting the whole plan leaves no negative stock.

Test results: TODO verify (not run for this document). There are no browser tests.

## Gaps

Things the requirements ask for that the code lacks or only stubs:

- **Real sign-in (7.3):** `orgs.js` trusts an `org` name in the request. Anyone who knows a demo name can act as it.
- **Verified-only and role checks (7.1, 7.4):** an unverified community group can allocate, set stock and post shortages. No check that the caller is a verified responder. The allocate view returns the `health_need` flag and area to any named org.
- **Public read limits (7.2):** `GET /api/allocate` is open to any listed org name, and there is no session.
- **Stock endpoint:** any acting org can set any centre's stock. No ownership of centres. The page has no control to set stock.
- **Real T10 and T11 links (2.1):** needs arrive only through `addNeed` and the demo check-in route. Nothing calls them yet. Centres come from `addCentre` and the seed.
- **T14 pledges (6.7):** `given_qty` is never changed here. TODO verify T14 updates it.
- **T16 share card (6.6):** `/share/:id` is a plain page that reads the program. No image, no preview tags, no share sheet.
- **Posting amount:** the server does not check that the posted quantity matches the plan's shortage. The README says posting again "raises" the goal. The code sets the goal to given plus the new quantity.
- **Simulated-time label (8.5):** the API returns `simulated`, but no page shows it.
- **"Acting as" bar (8.3):** present, but it is a dropdown of demo orgs, not the signed-in NGO.
- **Notifications (8.6):** other NGOs see "Taken by" only when the page polls (every 5 seconds). No push.
- **Need list in the UI:** needs already met or taken by others show on the page. A met need that was never taken shows with no "Taken by". No filter or history of allocations is exposed by the API.
- **Need status after partial allocation:** the first organisation to allocate takes the whole need, even for a partial amount. No release step. TODO decide.
