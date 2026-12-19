# Design: Official centres and safe routes (T21)

Written after the first version of the code, to document it and plan the remaining work.

## Overview

A Node.js and Express router with SQLite storage and a plain web page. It holds an official relief-centre list and risk areas (hazards), and plans a street route to a centre that avoids confirmed hazards. Everything runs on a fictional town. The code is in `server/saferoute`. Requirements are in `requirements.md`.

## Architecture

| File | Job |
|---|---|
| `router.js` | Express router factory `safeRouteRouter({ db, now, simulated, demoRoutes, orgOf })`. Serves the page and the API. Adds `now`, `simulated` and the advice text to every answer. |
| `store.js` | SQLite schema and all reads and writes. Permission checks and input checks live here. |
| `route.js` | Pure route planning: closes streets, finds the shortest open path (Dijkstra). No database. |
| `town.js` | The fictional town "Taman Rimbun (demo)": a 6 x 5 grid, streets 200 m apart, 1000 x 800 m. |
| `orgs.js` | Stub for T1: four demo organisations, and `actingOrg(body)` which reads the `org` name from the request body. |
| `dev-server.js` | Stand-alone runner on port 3021 (`PORT` can change it). In-memory database unless `SAFEROUTE_DB` is set. Turns on demo routes and seeds demo data. |
| `public/` | `saferoute.html`, `saferoute.js`, `saferoute.css`: the web view, EN and BM. |
| `test/` | `route.test.js` (6 tests) and `router.test.js` (6 tests), run with `node --test`. |

The router is meant to be mounted in the T0 server. The database handle is passed in; any SQLite handle with `prepare().run/get/all` and `exec` works (`node:sqlite` is used in the tests and the runner). Needs Node 22.13 or newer.

## Data model

Four tables, created if missing by `ensureSchema`. Times are milliseconds.

- `sr_sources`: `id`, `name`, `kind` (official or ngo), `url`, `demo`, `checked_at`.
- `sr_centres`: `id`, `name`, `area`, `node` (a street corner id), `status` (open, full, closed), `source_id`, `updated_by`, `updated_at`.
- `sr_hazards`: `id`, `kind` (flood_zone, closed_road, landslide, other), `shape` (circle or road), `x`, `y`, `r` for a circle, `a`, `b` (two corner ids) for a road, `note`, `status` (reported, confirmed, cleared), `source_id`, `reported_by`, `confirmed_by`, `ends_at`, `created_at`, `updated_at`.
- `sr_events`: an audit log: `what`, `target`, `by`, `at`. It never holds a start place.

The town (nodes, edges, area labels) is built in code and is not in the database. Corner ids look like `c3r2`.

## API endpoints

All under the router. Every JSON answer (except `/orgs`) includes `now`, `simulated` and `advice: { en, bm }`.

| Method and path | Who | What |
|---|---|---|
| `GET /saferoute` | anyone | The web page. Assets at `/saferoute-assets`. |
| `GET /api/saferoute/orgs` | anyone | The demo organisations. |
| `GET /api/saferoute/map` | anyone | `town`, `centres`, `hazards` (active only), `sources`, `data_as_of`. |
| `GET /api/saferoute/route?x=&y=&to=` | anyone | A route, or `route: null` with `reason`. `to` is optional. |
| `POST /api/saferoute/hazards` | anyone | Report a hazard. Returns 201. `org` is optional. |
| `POST /api/saferoute/hazards/:id/confirm` | verified org | Reported to confirmed. |
| `POST /api/saferoute/hazards/:id/clear` | verified org | Set to cleared. |
| `POST /api/saferoute/centres/:id/status` | verified org | Set open, full or closed. |
| `POST /api/saferoute/official/centres` | authority | Replace that authority's centre list. Body: `centres`, optional `source_name`, `source_url`. |
| `POST /api/demo/saferoute/reset` | anyone, only when `demoRoutes` is on | Wipes the four tables and reseeds demo data. |

Route answer: `start: { x, y, in_hazard }`, `blocked` (closed street keys), `route` (`centre_id`, `nodes`, `points`, `length_m`, `shortest_m`, `avoided`, `reported_on_route`) or `null` with `reason` (`no_safe_route` or `no_open_centre`), and `data_as_of`.

## Rules

- A confirmed circle closes each street whose line passes within `r + 20 m` of its centre. A confirmed road closes that one street. Reported hazards close nothing.
- The start point joins the grid at the nearest corner that is not inside a confirmed circle. If none is left, the reason is `no_safe_route`.
- With no `to`, the targets are the open centres. With `to`, the target is that centre, whatever its status.
- The nearest reachable target by street distance wins. `length_m` includes the straight line from the start to the joining corner.
- `avoided` lists confirmed hazards that touch the shortest path with nothing closed. `reported_on_route` lists reported hazards that touch the route, or contain one of its points.
- `in_hazard` lists hazards (any status) whose circle contains the start.
- Permissions: anyone can report; a report with no org shows "Public". An authority's report is confirmed at once with an official source. Confirm, clear and centre status need a verified organisation (any type). The official list needs type authority.
- Report limits: radius 20 to 500 m (default 60), place inside the map, `ends_at` in the future, note cut to 140 characters. A hazard is active until cleared or past `ends_at`.
- The posted list is 1 to 200 centres. It replaces only centres from the same source, in one transaction. Source id comes from the authority's name.
- `data_as_of` is the newest `updated_at` over centres and hazards.

## Error handling

Errors are thrown with a status and returned as `{ error: message }`. Codes in use: 400 (bad input), 403 (unknown org, not verified, not an authority), 404 (unknown centre or hazard), 409 (confirming a cleared hazard), 500 (anything else, with the raw message). The posted centre list is written in a transaction that rolls back on error. The web view shows the error text in one line under the map.

## Privacy

- The route start is read from the query, used once, and not written anywhere. A test checks that the events log does not change and that a sample coordinate is not in the stored rows.
- Public reports are stored as "Public", with no account or device id.
- There is no sign-in. The organisation is a name sent in the request body and checked against four demo names. Anyone who knows a name can act as that organisation. This is a stub for T1 (see Gaps).
- The web view stores the chosen language and organisation in the browser's local storage.

## Testing

`npm test` runs `node --test "test/*.test.js"`.

- `route.test.js`: goes around a confirmed flood; reported hazard does not close streets; a closed road closes one street; no route when every way is closed; nearest open centre and skipped full centres; a start inside a risk area.
- `router.test.js`: advice text on map and route; reported then confirmed then cleared; authority hazard is confirmed and ends on time; permissions on the official list and centre status; bad input and no start point stored; the demo seed.
- Test results: TODO verify (not run for this document).
- No tests cover the web view.

## Gaps

Things the requirements ask for, or need, that the code lacks.

- Real data: all centres, hazards and sources are fictional demo data. No real official source is connected. Which sources we may use: TODO verify. (Req 7.5)
- Real map: the town is a fictional grid. Real tiles and address lookup wait for the map decision.
- Real sign-in: `orgs.js` trusts a name in the body. (Req 7.4)
- Demo reset endpoint has no protection when `demoRoutes` is on. It is off by default.
- "Simulated time" is in the API answers but the web view does not show it. (Req 5.3)
- Route to a named centre that is full or closed is allowed, with no warning. Requirement 3.2 does not say what to do; TODO decide.
- The straight line from the start to the joining corner is not checked against hazards.
- Public reports have no rate limit, size limit on the body beyond Express defaults, or duplicate check.
- The web view cannot set an end time or a hazard kind other than a flood, and cannot post the official list or a road closure.
- Centres can be set to closed or full but there is no way to remove one except by posting a new official list.
- No stale-data warning: the page shows the age of the data but does not mark old data as old.
- Not yet mounted in the T0 server (`orgOf`, `now` and `simulated` are the hooks).
- Requirements 6.x and 4.2 to 4.5 are met by the web view code but have no automated test.
