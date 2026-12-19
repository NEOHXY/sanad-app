# Design — SANAD Crash SOS

**Spec:** `.kiro/specs/crash-sos/requirements.md`
**Date:** 19 December 2026
**Status:** S1–S7 on main (PR #47 merged S2, S5, S6 with S1; S3 worker reads S2 tables; S4 simulator at `/simulator/`; S7 Nebius rewrite live). S8: README, tests and sponsor evidence are in the repo; the video and the form still need a person; the Nebius logs are in `docs/evidence/s7`. Other modules (T1 to T23) are listed in `.kiro/steering/structure.md`.

---

## Overview

A driver starts a monitored trip from the SANAD app (or the web simulator). The phone sends heartbeats to an independent server. If the phone reports a possible impact or goes silent after abnormal motion, a server-side worker raises a welfare-check alert to the driver's trusted contact and to the mosque coordinator queue at the same time. The contact and the coordinator share one record and one timeline. A human always decides what to do next.

The system never calls 999, never confirms a crash, and never sends to real phone numbers. All demo data is fictional. All thresholds are unvalidated demo values.

---

## Architecture

```mermaid
flowchart TD
    SIM["Web Driver Simulator\n(S4 — labels every value 'Simulator')"]
    APP["Flutter Driver App\n(T4 — calls same endpoints)"]
    SIM --> TRIPS_API
    APP --> TRIPS_API

    subgraph Server ["Node.js / Express / SQLite — single process"]
        TRIPS_API["Trips API (S2)\nPOST /api/trips\nPOST /api/trips/:id/heartbeats\nPOST /api/trips/:id/impact\nPOST /api/trips/:id/cancel\nPOST /api/trips/:id/help\nPOST /api/trips/:id/end"]
        WORKER["Worker (S3)\nruns every WORKER_INTERVAL_S\nno phone required"]
        RULES["Rule Engine\nevaluateR1 — impact + no cancel\nevaluateR2 — abnormal motion + silence"]
        UPSERT["upsertEpisode\none alert per incident\nidempotent writes"]
        NOTIFY["Notification path\n1. template (immediate)\n2. Nebius rewrite (async, S7)"]
        INBOX_API["Contact Inbox API (S5)\nGET /api/inbox/incidents\nPOST .../status"]
        COORD_API["Coordinator API (S6)\nGET /api/coordinator/incidents\nPOST .../acknowledge\nPOST .../verify\nPOST .../assign\nPOST .../resolve"]
        CLOCK["Demo Clock\nGET /api/demo/clock\nPOST .../advance\nPOST .../reset"]
        DB[("SQLite\nsanad.db")]

        TRIPS_API --> DB
        WORKER -->|reads active trips| DB
        WORKER --> RULES
        RULES -->|reasons| UPSERT
        UPSERT --> DB
        UPSERT -->|created / reason added| NOTIFY
        TRIPS_API -->|help / cancel| UPSERT
        NOTIFY -->|template at once| DB
        NOTIFY -->|async after template| NEBIUS["Nebius Token Factory\n(S7, server-side only)"]
        NEBIUS -->|setAiText| DB
        INBOX_API --> DB
        COORD_API --> DB
        CLOCK --> WORKER
    end

    INBOX["Contact Inbox\n/inbox"]
    COORD["Coordinator View\n/coordinator"]
    INBOX_API --> INBOX
    COORD_API --> COORD
```

The worker runs in-process on a fixed interval. It does not depend on any client connection. `clock.now()` returns the demo-offset time everywhere, so advancing the demo clock moves every deadline at once.

---

## Components and Interfaces

### HTTP endpoints

#### Trips API (S2 — on main, `server/trips/`)

| Method | Path | Body | Response |
|---|---|---|---|
| `POST` | `/api/trips` | `{ request_id, driver_name, contact_name, backup_name?, consent_mosque, destination?, arrival_deadline?, grace_min? }` | 201 `{ trip_id, status, receipt_at, config }` |
| `POST` | `/api/trips/:id/heartbeats` | `{ seq, captured_at, lat, lng, accuracy_m, speed_kmh, heading, peak_g, battery_pct, signal, abrupt_slowdown? }` | 202 `{ received_at, seq, live }` |
| `GET` | `/api/trips/:id` | — | trip row with `last_fix`, `open_incident_id` |
| `GET` | `/api/trips/:id/last-fix` | — | `{ lat, lng, accuracy_m, captured_at, received_at, age_s }` |
| `POST` | `/api/trips/:id/impact` | `{ event_id, captured_at, peak_g, speed_kmh, lat?, lng?, accuracy_m? }` | 202 `{ event_id, received_at, cancel_deadline }` |
| `POST` | `/api/trips/:id/cancel` | `{ request_id, captured_at }` | 200 `{ acknowledged, received_at, late, resolved_evidence }` |
| `POST` | `/api/trips/:id/help` | `{ request_id, source, description? }` | 201 `{ incident_id, received_at }` |
| `POST` | `/api/trips/:id/end` | `{ request_id }` | 200 `{ status, ended_at }` |

All bodies are JSON. Missing sensor readings are stored as null — the server never guesses. A stale `seq` (at or below the latest stored) is kept for audit but does not update live state. `POST /api/trips/:id/end` stops monitoring; an open alert stays open.

#### Demo Clock (S1 — on main)

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/demo/clock` | Returns `{ label, now, nowMs, offsetSeconds, simulated }`. Label is always "Simulated time". |
| `POST` | `/api/demo/clock/advance` | Body `{ seconds }`. Triggers a worker tick immediately after advancing. |
| `POST` | `/api/demo/clock/reset` | Resets offset to zero. |

The driver client and simulator never call the clock endpoints. The clock is for demo control only.

#### Health and Config (S1 — on main)

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/health` | Returns `{ ok, tables, nebiusConfigured, clock }`. Never returns the key. |
| `GET` | `/api/config` | Returns the 10 config values in effect. |

#### Contact Inbox API (S5 — on main, `server/incidents/`)

| Method | Path | Notes |
|---|---|---|
| `GET` | `/inbox` | Serves the inbox HTML page. |
| `GET` | `/api/inbox/incidents` | Returns `{ now, simulated, incidents: [Incident] }`. |
| `POST` | `/api/inbox/incidents/:id/status` | Body `{ status, actor }`. Statuses in order: `acknowledged` → `checking` → `mosque_updated`. `safe` or `assistance_required` any time after `acknowledged`. |

#### Coordinator API (S6 — on main, `server/incidents/`)

| Method | Path | Notes |
|---|---|---|
| `GET` | `/coordinator` | Serves the coordinator HTML page. |
| `GET` | `/api/coordinator/incidents` | Returns `{ now, simulated, incidents: [CoordinatorIncident] }`. Strips names, alert text, medical data. |
| `GET` | `/api/coordinator/incidents/:id` | Returns `{ incident, hints }`. Hints read the shared record for the four checklist items. |
| `POST` | `/api/coordinator/incidents/:id/acknowledge` | Body `{ actor }`. |
| `POST` | `/api/coordinator/incidents/:id/verify` | Body `{ actor, checks: { family_tried, location_recent, not_duplicate, no_im_safe } }`. All four required. |
| `POST` | `/api/coordinator/incidents/:id/assign` | Body `{ actor, volunteer }`. Can reassign. |
| `POST` | `/api/coordinator/incidents/:id/resolve` | Body `{ actor, note, outcome? }`. Outcome is `safe`, `helped` or `false_alarm`. |

### Worker (S3 — on main, `server/src/worker.js`)

`startWorker({ db, clock, config, app, hooks })` calls `tick()` every `WORKER_INTERVAL_S` seconds and immediately after `POST /api/demo/clock/advance`. The worker calls no network; it only reads and writes SQLite.

`tick()` calls `loadTripState(db, tripId)` for each active trip, passes the state to `evaluate()`, and calls `incidents.createAlert()` if any reason qualifies. `loadTripState` reads from the S2 tables (`trip_heartbeats`, `trip_impacts`, `trip_actions`). Alerts are written through `server/incidents/store.js`. The `hooks` object carries optional callbacks:

| Hook | Called when |
|---|---|
| `onAlertCreated(episode)` | A new episode is inserted (S5 delivers the template). |
| `onReasonAdded(episode)` | A second rule qualifies; no new initial notification. |
| `onCorrection(episode)` | A late "I'm safe" arrives; exactly one correction is sent (Req 11). |

### Rule engine (S1 — `server/src/rules.js`, on main)

Pure functions; no I/O. Takes a trip's live state and the current time; returns `{ reasons, context }`.

**R1 (Req 5):** For each unresolved impact event, if `now >= received_at + CANCEL_WINDOW_S * 1000` and no matching cancellation arrived in that window, R1 qualifies. Output: `['R1']`, `context.impactId`.

**R2 (Req 6):** Takes the live heartbeats in `seq` order.
1. If the latest heartbeat was received less than `R2_SILENCE_S` seconds ago, R2 does not qualify.
2. Find the first unresolved heartbeat with `peak_g > IMPACT_G_THRESHOLD` or `abrupt_slowdown = 1`.
3. Compute pre-event speed: highest valid `speed_kmh` in the `PRE_EVENT_WINDOW_S` before that heartbeat's `received_at`.
4. If pre-event speed ≤ `R2_SPEED_KMH`, R2 does not qualify (control case, Req 6.4).
5. Otherwise R2 qualifies. Output: `['R2']`, `context.preEventSpeed`, `context.abnormalSeq`.

Battery and signal are recorded as context. They never trigger, suppress or delay R1 or R2 (Req 6.5).

### Notification path (S5/S7 — on main, `server/incidents/store.js` and `server/src/aiText.js`)

When `incidents.createAlert()` returns `created = true` and `hooks.onAlertCreated` is set, the following happens in order:

1. **Template (immediate).** `createAlert` builds a fact set — driver name, rule reasons, last update time (MYT), location accuracy, location age, map link if a valid fix exists — and writes the fixed English and Malay template to the inbox and the mosque coordinator queue at the same time. One `incident_deliveries` row per channel with `language_source = 'template'` and `result = 'delivered'`. This step must complete before any AI call.

2. **Nebius rewrite (async, S7).** After the template is delivered, `server/src/aiText.js` calls Nebius Token Factory (`POST https://api.tokenfactory.nebius.com/v1/chat/completions`) with only the fact set. The prompt forbids adding facts, injuries, severity or "confirmed crash". A 5-second timeout (`NOTIFY_AI_TIMEOUT_S`) is enforced. On success, `setAiText(db, id, en, bm)` replaces the text in the same inbox entry; no new notification is sent. On failure or timeout, the template stays and the failure is logged with `result = 'failed'`.

The API key (`NEBIUS_API_KEY`) is read from an environment variable. It is never logged, returned by any endpoint, or committed to the repo.

---

## Data Models

### Tables in use on main

The schema is created by the S2 and S5/S6 modules. `server/src/db.js` calls `trips.ensureSchema(db)`, which also calls `incidents.ensureSchema(db)`. There is one SQLite file (`server/data/sanad.db`).

**S2 trip tables** (`server/trips/store.js`):

**`trips`** — one row per trip.
Key columns: `id`, `request_id` (unique), `status` (`active` / `ended`), `driver_name`, `contact_name`, `backup_name`, `consent_mosque` (0/1), `destination`, `arrival_deadline`, `grace_min`, `config` (JSON), `started_at`, `ended_at`, live state: `last_seq`, `last_received_at`, `fix_lat`, `fix_lng`, `fix_accuracy_m`, `fix_captured_at`, `fix_received_at`.

**`trip_heartbeats`** — every heartbeat received. Readings as sent (null when missing), `captured_at`, `received_at`, `live` (0 = audit only), `resolved_at`, `resolved_by`.

**`trip_impacts`** — keyed on `(trip_id, event_id)`. Readings, `captured_at`, `received_at`, `cancel_deadline`, `resolved_at`, `resolved_by`.

**`trip_actions`** — one row per cancel, help or end. Keyed on `(trip_id, kind, request_id)`. `captured_at`, `received_at`, `detail` (JSON), `response` (JSON).

**S5/S6 incident tables** (`server/incidents/store.js`):

**`incidents`** — one row per alert, shared by inbox and coordinator.
Key columns: `id`, `trip_id`, `episode_key` (unique with `trip_id`), `kind` (`auto` / `manual`), `reasons` (JSON), `facts` (JSON), `text_en`, `text_bm`, `text_source` (`template` / `ai`), `contact_name`, `backup_name`, `contact_status`, `contact_ack_at`, `backup_notified_at`, `coord_status` (`new` / `acknowledged` / `verified` / `assigned` / `resolved`), `verify` (JSON), `volunteer`, `resolution_note`, `safety_confirmed_by`, `correction_sent_at`, `trip_ended_at`, `created_at`, `updated_at`.

**`incident_timeline`** — `(incident_id, at, actor, role, action, detail)`.

**`incident_deliveries`** — `(incident_id, at, channel, recipient, kind, language_source, result)`.

---

## Integration (resolved in PR #47)

PR #47 (commit cc49ee0) joined the S1 server with the S2 trips API and the S5/S6 incident record. The old S1 tables (`journeys`, `heartbeats`, etc.) are no longer created; the schema is entirely the S2/S5 tables above.

How it works now:
- `server/src/app.js` mounts `server/trips/router`, `server/incidents/router` and `server/incidents/coordinator` on the shared database.
- `server/src/worker.js` reads active trips via `trips.listActiveTrips(db)` and `loadTripState(db, tripId)` (queries `trip_heartbeats`, `trip_impacts`, `trip_actions`), and raises alerts via `incidents.createAlert(db, ...)`.
- `server/src/db.js` calls `trips.ensureSchema(db)` (which calls `incidents.ensureSchema(db)`) and lists the seven tables in `TABLES`.
- S7 (`server/src/index.js`) wires `hooks.onAlertCreated` to `aiText.enhance(incident.id)`.

---

## Error Handling

| Condition | Response |
|---|---|
| Body is not valid JSON | 400 `{ error: "Invalid JSON" }` |
| Required field missing or wrong type | 400 `{ error: "..." }` |
| Trip not found | 404 `{ error: "trip_not_found" }` |
| Trip already ended | 409 `{ error: "trip_ended" }` |
| Stale sequence number on heartbeat | 202, `live: false` — stored for audit, live state unchanged |
| Duplicate `event_id` on impact | 202, same response as the first (idempotent) |
| Duplicate `request_id` on cancel / help / end | 200/201 with the original response |
| Nebius call fails or times out | Template stays; failure logged in `incident_deliveries`; no alert blocked |
| Clock advance with invalid seconds | 400 `{ error: "..." }` |
| Unhandled server error | 500 `{ error: "Server error" }` — no stack trace in the body |

Reconnecting a client does not close an open alert (Req 9.5). End Trip stops monitoring but does not close an open alert (Req 7.4).

---

## Testing Strategy

### What exists (on main)

**`server/test/s1.test.js`** — four tests:
1. Config defaults and env override.
2. All seven tables exist after `openDb(':memory:')`.
3. Demo clock: advance, state, reject bad input, reset.
4. Server starts; health, config and clock endpoints behave correctly.

**`server/test/flow.test.js`** — eight end-to-end tests over the full S1–S6 stack (in-memory DB):
- S1 server mounts S2, S5 and S6; `incident_timeline` has `incident_id`.
- R1: impact, no "I'm safe" → one alert after the cancel window; not duplicated.
- I'm safe inside the window → no R1, no R2.
- R2: abrupt slowdown then silence → alert with correct `preEventSpeed`.
- Control: normal driving then silence → no alert.
- R1 and R2 on the same event → one alert, both reasons, two initial deliveries.
- "Get help now" joins the worker alert; late "I'm safe" sends one correction.
- Mosque team closes the case → old evidence does not reopen; new event does.
- End Trip stops monitoring; alert stays open; backup notified after 300 s.

**`server/test/s7.test.js`** — nine S7 tests (fake Nebius client, in-memory DB):
- Template in inbox and mosque queue before any AI call.
- AI success: same entry updated, logged once, initial deliveries unchanged.
- No key: template kept, skipped logged.
- Timeout: template kept, failure logged.
- HTTP error and malformed JSON: template kept.
- Forbidden wording (confirmed crash, injuries, etc.): template kept.
- Manual SOS without a fix: no-location text validated.
- Reason added while AI call runs: AI result discarded, template kept.
- `scan()` picks up alerts from worker and S2 help paths.

### To build (S8)

Demo video and submission form.
