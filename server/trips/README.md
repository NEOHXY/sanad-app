# Trips: trip, heartbeat and impact API (S2)

The API the driver client (Flutter app or the S4 web simulator) calls. Spec: final.md Appendix A, Req 1, 2, 3, 5.3, 7.4, 11.

## Run on its own (until the S1 server is up)

```
cd server/trips
npm install        # also installs ../incidents
npm start          # http://localhost:3006
npm test           # 8 tests
```

The dev server mounts trips, the Contact Inbox and the Coordinator View on one in-memory database, so the whole flow runs together. It allows CORS (dev only). If `server/simulator/public` exists, it is served at `/simulator/`. Needs Node 22.13 or newer (built-in SQLite).

## In the S1 server

`server/src/app.js` mounts this router, the Contact Inbox and the Coordinator View on one database, and serves `server/simulator/public` at `/simulator/` if it exists. `server/src/db.js` creates the tables through `ensureSchema`. The S3 worker (`server/src/worker.js`) reads these tables and raises alerts with the incidents store.

```
cd server
npm install
npm start          # http://localhost:3000 (PORT to change)
npm test           # S1, S3 flow, S2 and incidents tests
```

If `server/data/sanad.db` was made before this change, delete it (demo data only).

```js
const trips = require('../trips/router');
app.use(trips({ db, now: () => clock.now(), simulated: () => clock.state().simulated, config }));
```

The router creates its own tables (and the incidents tables) if missing. Optional `config` overrides the defaults below.

## Endpoints

Every body is JSON. Times are epoch ms. Errors are `{ error }`: 400 for bad input, 404 `trip_not_found`, 409 `trip_ended`.
A missing reading is stored as null. A reading of the wrong type is a 400, never guessed.

| Call | Body | Answer |
|---|---|---|
| `POST /api/trips` | `{ request_id, driver_name, contact_name, backup_name?, consent_mosque, destination?, arrival_deadline?, grace_min? }` | 201 `{ trip_id, status:"active", receipt_at, config:{ heartbeat_interval_s:5, cancel_window_s:30, impact_g_threshold:4.0, impact_min_speed_kmh:20 } }`. Same `request_id`, same receipt. Arrival fields are stored, not checked (Req 1.2). |
| `POST /api/trips/:id/heartbeats` | `{ seq, captured_at, lat, lng, accuracy_m, speed_kmh, heading, peak_g, battery_pct, signal, abrupt_slowdown? }` | 202 `{ received_at, seq, live }`. `seq` at or below the latest: stored for audit, `live:false`, live state unchanged. 409 after End Trip. A live fix moves the map on an open alert (`updateLastFix`). |
| `GET /api/trips/:id` | | `{ trip_id, status, driver_name, contact_name, backup_name, consent_mosque, started_at, ended_at, last_seq, last_received_at, last_fix, open_incident_id }` |
| `GET /api/trips/:id/last-fix` | | `{ lat, lng, accuracy_m, captured_at, received_at, age_s }`, or 404 `{ error:"no_fix" }`. `age_s` = `now()` minus `captured_at`. |
| `POST /api/trips/:id/impact` | `{ event_id, captured_at, peak_g, speed_kmh, lat?, lng?, accuracy_m? }` | 202 `{ event_id, received_at, cancel_deadline }`. `cancel_deadline` = receipt + `cancel_window_s`. Same `event_id`, same answer. Stored only: S3 applies R1. |
| `POST /api/trips/:id/cancel` | `{ request_id, captured_at }` | 200 `{ acknowledged:true, received_at, late, resolved_evidence:{ impact_events, heartbeats } }`. See below. |
| `POST /api/trips/:id/help` | `{ request_id, source:"get_help_now"\|"manual_sos", description? }` | 201 `{ incident_id, received_at }`. See below. |
| `POST /api/trips/:id/end` | `{ request_id }` | 200 `{ status:"ended", ended_at }`. A second End Trip gives the same answer. |

**"I'm safe" (`cancel`)** works in every trip state and is idempotent by `request_id`. It marks every impact event and every abnormal heartbeat (`abrupt_slowdown` true, or `peak_g` above the threshold) captured at or before its `captured_at` as resolved (Req 5.3). Later evidence stays open. If the trip already has an incident it calls `recordLateSafe` (exactly one correction per incident, Req 11) and returns `late:true`.

**"Get help now" / manual SOS (`help`)** works in every trip state, even after End Trip, and is idempotent by `request_id`. It calls `createAlert` at once with `kind:'manual'`, `reasons:[]` (shown as "Help requested by driver"), the driver, contact and backup names, and the last fix. `source`, `description`, battery and signal go in the alert's `facts.context`, which the contact sees and the mosque view does not (Req 10.3). If the trip already has an open alert, the press joins it (one timeline line, no second alert). If its only alerts are closed, it starts a new episode.

**End Trip** calls `recordTripEnded`. Monitoring stops (the trip leaves `listActiveTrips`). An open alert stays open (Req 7.4).

## Hooks for S3 (`require('./trips/store')`)

| Call | What it gives |
|---|---|
| `listActiveTrips(db)` | Active trip rows, oldest first, with `config` parsed. |
| `getEvidence(db, tripId)` | `{ trip_id, status, last_received_at, heartbeats, impacts, slowdowns, high_g }`. `heartbeats`: live ones only, in `seq` order, each with `received_at`. `impacts`: not yet resolved by "I'm safe", each with `received_at` and `cancel_deadline`. `slowdowns`: unresolved live heartbeats with `abrupt_slowdown`. `high_g`: unresolved live heartbeats with `peak_g` above the threshold. |
| `listHeartbeats(db, tripId)` | Every heartbeat, live or audit-only, in arrival order. |
| `episodeKeyFor(db, tripId, freshKey)` | The episode a new alert joins: the open one, else `freshKey` if the trip only has closed cases, else the default. |
| `resolveEvidenceUpTo(db, tripId, at, by, now)` | Resolves all evidence received at or before `at`. The worker calls it when the mosque team closes a case. |
| `DEFAULT_CONFIG` | The four client config values. |

The worker should use `received_at` (server time) for every deadline (Req 4.1).

## Tables

- `trips`: one row per trip. `id`, `request_id` (unique), `status` (`active`/`ended`), names, `consent_mosque` (0/1), `destination`, `arrival_deadline`, `grace_min`, `config` (JSON), `started_at`, `ended_at`. Live state: `last_seq`, `last_received_at`, and the last fix `fix_lat`, `fix_lng`, `fix_accuracy_m`, `fix_captured_at`, `fix_received_at`.
- `trip_heartbeats`: every heartbeat received. Readings as sent (null when missing), `captured_at`, `received_at`, `live` (0 = audit only), `resolved_at` and `resolved_by` (the "I'm safe" `request_id`).
- `trip_impacts`: key `(trip_id, event_id)`. Readings, `captured_at`, `received_at`, `cancel_deadline`, `resolved_at`, `resolved_by`.
- `trip_actions`: one row per cancel, help or end. Key `(trip_id, kind, request_id)`. `captured_at`, `received_at`, `detail` (JSON) and the `response` sent, so a retry gets the same answer.
