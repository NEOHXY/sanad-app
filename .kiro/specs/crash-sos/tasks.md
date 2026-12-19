# Tasks — SANAD Crash SOS

**Spec:** `.kiro/specs/crash-sos/requirements.md`
**Date:** 19 December 2026

Tick `[x]` = done and on main. `[ ]` = not yet built.

Open on `main` (checked 19 Dec 2026): 13.6 and 13.7 have no test of their own (battery context is only checked in passing), 14.8 (some pages still lack the "Simulated time" badge) and 23.3 to 23.5 (the video and the form need a person; `.kiro/` is committed and the Nebius logs, one real rewrite and one fallback, are in `docs/evidence/s7`, so 23.4 only waits for the video and Mobbin).

---

## S1 · Kiro spec, server, database and demo clock

### 1. Place and commit the requirements doc

- [x] 1.1 Write final.md Appendix A to `.kiro/specs/crash-sos/requirements.md`
  _Requirements: implementation handoff_
- [x] 1.2 Generate `design.md` and `tasks.md` with Kiro
  _Requirements: implementation handoff_
- [x] 1.3 Generate steering docs (`.kiro/steering/`) and add the test hook (`.kiro/hooks/`) with Kiro
  _Done: `steering/product.md`, `tech.md`, `structure.md` and `hooks/post-edit-server-test.json` (Kiro hook format v1, PostToolUse on write)_
  _Requirements: implementation handoff_
- [x] 1.4 Commit `.kiro/` to the repo
  _Requirements: implementation handoff_

### 2. Node.js / Express / SQLite server

- [x] 2.1 `server/src/index.js`: start the server with `node src/index.js`; read `NEBIUS_API_KEY` from env; start the worker
  _Requirements: 4.1, 4.2_
- [x] 2.2 `server/src/db.js`: open SQLite (WAL, foreign keys on); create all tables on startup
  _Requirements: 4.1_
- [x] 2.3 `server/src/config.js`: load ten config keys from env with defaults; reject non-numeric values
  _Requirements: 4.1 (config table)_
- [x] 2.4 `server/src/app.js`: `GET /api/health` (tables, Nebius flag, clock — never the key), `GET /api/config`
  _Requirements: 4.1_
- [x] 2.5 `server/.env.example`: document `PORT`, `NEBIUS_API_KEY`, `NEBIUS_BASE_URL`, `NEBIUS_MODEL` and config overrides; git-ignore `server/.env`
  _Requirements: 8.7_

### 3. Demo clock

- [x] 3.1 `server/src/clock.js`: `createClock` with `now()`, `advance(seconds)`, `reset()`, `state()`; label is always "Simulated time"
  _Requirements: 4.3_
- [x] 3.2 `GET /api/demo/clock`, `POST /api/demo/clock/advance`, `POST /api/demo/clock/reset` in `app.js`
  _Requirements: 4.3, 12.2_
- [x] 3.3 Trigger a worker tick immediately after advancing the clock
  _Requirements: 4.3_

### 4. S1 tests

- [x] 4.1 `server/test/s1.test.js`: config defaults and env override
  _Requirements: 4.1_
- [x] 4.2 All tables exist after `openDb(':memory:')`
  _Requirements: 4.1_
- [x] 4.3 Demo clock: advance, state, bad input, reset
  _Requirements: 4.3_
- [x] 4.4 Server starts; health, config and clock endpoints respond correctly
  _Requirements: 4.1, 4.3_

---

## S2 · Trips, heartbeats and impact events

### 5. Start a trip

- [x] 5.1 `POST /api/trips`: persist trip; return `{ trip_id, status, receipt_at, config }`; idempotent by `request_id`
  _Requirements: 1.1_
- [x] 5.2 Store default contact, optional backup contact and `consent_mosque` flag
  _Requirements: 1.1a_
- [x] 5.3 Store `arrival_deadline` and `grace_min`; do not evaluate them in this MVP
  _Requirements: 1.2_

### 6. Heartbeats

- [x] 6.1 `POST /api/trips/:id/heartbeats`: store all fields; record `received_at` from the server clock
  _Requirements: 2.1, 2.2_
- [x] 6.2 Store null for any missing reading; never substitute a value
  _Requirements: 2.3_
- [x] 6.3 Stale `seq` (at or below latest stored): store for audit, return `live: false`, do not update live state
  _Requirements: 2.4_
- [x] 6.4 `GET /api/trips/:id/last-fix`: return location with accuracy, capture time and age in seconds
  _Requirements: 2.5_

### 7. Impact event and cancellation

- [x] 7.1 `POST /api/trips/:id/impact`: store impact; return `cancel_deadline`; idempotent by `event_id`
  _Requirements: 3.1_
- [x] 7.2 `POST /api/trips/:id/cancel`: mark all unresolved impact events and abnormal heartbeats at or before `captured_at` as resolved; idempotent by `request_id`
  _Requirements: 5.3_
- [x] 7.3 If an alert already exists when a cancellation arrives, call `recordLateSafe`; set `late: true` in the response
  _Requirements: 11.1_

### 8. Help requests and End Trip

- [x] 8.1 `POST /api/trips/:id/help`: call `createAlert` immediately with `kind: 'manual'`; idempotent by `request_id`
  _Requirements: 3.3_
- [x] 8.2 `POST /api/trips/:id/end`: mark trip `ended`; call `recordTripEnded`; leave open alerts open; idempotent
  _Requirements: 7.4_

### 9. S2 tests

- [x] 9.1 `server/test/flow.test.js`: end-to-end tests covering trip creation, heartbeats, impact, cancel, help, end trip, R1, R2, control, shared incident record
  _Requirements: 1.1, 2.1–2.5, 3.1, 3.3, 5.3, 7.4, 11.1_

---

## S3 · Worker — rules R1 and R2, one alert per incident

### 10. Worker infrastructure

- [x] 10.1 `server/src/worker.js`: `startWorker` runs `tick()` every `WORKER_INTERVAL_S` using `setInterval`; runs with no client connected
  _Requirements: 4.1, 4.2_
- [x] 10.2 `tick()` reads every active trip and calls `evaluate()`
  _Requirements: 4.1_
- [x] 10.3 Hooks: `onAlertCreated`, `onReasonAdded` are optional; worker calls them when set
  _Requirements: 8.2_

### 11. Rule engine

- [x] 11.1 `server/src/rules.js`: `evaluateR1` — impact with no matching cancellation within `CANCEL_WINDOW_S`
  _Requirements: 5.1, 5.2_
- [x] 11.2 `evaluateR2` — highest pre-event speed above `R2_SPEED_KMH`, unresolved abnormal evidence, silence ≥ `R2_SILENCE_S`
  _Requirements: 6.1, 6.2, 6.3_
- [x] 11.3 R2 control case: normal motion (no abnormal evidence) → `qualifies: false`
  _Requirements: 6.4_
- [x] 11.4 Battery and signal recorded as context; they never trigger, suppress or delay R1 or R2
  _Requirements: 6.5_
- [x] 11.5 Pre-event speed uses the highest valid speed before the first abnormal reading
  _Requirements: 6.1_
- [x] 11.6 Silence timer uses `received_at` of the latest heartbeat, not `captured_at`
  _Requirements: 6.6_

### 12. One alert per incident

- [x] 12.1 `incidents.createAlert`: insert new alert or append reasons to open one; never create duplicate alerts
  _Requirements: 7.1, 7.2, 7.3_
- [x] 12.2 "Get help now" and manual SOS create an alert immediately with `kind: 'manual'`
  _Requirements: 3.3_
- [x] 12.3 `cancel` resolves evidence; if alert exists, `recordLateSafe` sends exactly one correction; `correction_sent_at` prevents duplicates
  _Requirements: 5.3, 11.1_
- [x] 12.4 `resolveEpisode`: S6 closes the case; evidence resolved; a new event after resolution may start a new incident
  _Requirements: 7.2_
- [x] 12.5 End Trip stops monitoring; open alert stays open
  _Requirements: 7.4_

### 13. S3 rule tests

- [x] 13.1 R1: impact at t=0, cancel inside window → no alert (`flow.test.js` test 3)
  _Requirements: 5.1, 5.2_
- [x] 13.2 R1: impact at t=0, no cancel, evaluated past cancel window → one R1 alert (`flow.test.js` test 2)
  _Requirements: 5.1_
- [x] 13.3 R2: abrupt slowdown, silence > R2_SILENCE_S → R2 alert with correct pre-event speed (`flow.test.js` test 4)
  _Requirements: 6.2_
- [x] 13.4 R2 control: normal motion, silence > R2_SILENCE_S → no alert (`flow.test.js` test 5)
  _Requirements: 6.4_
- [x] 13.5 Impact + cancel within window, then silence → no R1 and no R2 alert (`flow.test.js` test 3)
  _Requirements: 5.3_
- [ ] 13.6 R2: low battery after normal motion + silence → no alert
  _Requirements: 6.5_
- [ ] 13.7 R2: low battery + abnormal evidence + pre-event speed > 40 km/h + silence → R2 qualifies
  _Requirements: 6.5_
- [x] 13.8 R1 timeout, then R2 for the same event → one alert, both reasons, one set of initial notifications (`flow.test.js` test 6)
  _Requirements: 7.1_
- [x] 13.9 Worker idempotency: alert not duplicated when tick runs again (`flow.test.js` test 2)
  _Requirements: 7.3_
- [x] 13.10 Late "I'm safe": `correction_sent_at` prevents a second correction (`flow.test.js` test 7)
  _Requirements: 11.1_
- [x] 13.11 End Trip with open alert: monitoring stops; alert row stays open; backup notified (`flow.test.js` test 9)
  _Requirements: 7.4_

---

## S4 · Web driver simulator

### 14. Simulator UI

- [x] 14.1 Labelled "Simulator" in the page header
  _Requirements: 12.1_
- [x] 14.2 Speed slider; "Simulate impact" button; "Abrupt slowdown" button; battery and signal controls
  _Requirements: 12.1_
- [x] 14.3 "Stop sending (close app)" and "End Trip" buttons
  _Requirements: 12.1_
- [x] 14.4 Show "Monitoring active" on receipt of the trip start response; show "Local only — not monitored" with Retry on failure
  _Requirements: 1.3, 1.4_
- [x] 14.5 30-second countdown prompt with "I'm safe" and "Get help now"; show "Cancellation pending" until the server acknowledges
  _Requirements: 3.1, 3.2_
- [x] 14.6 Manual SOS button available in every trip state
  _Requirements: 1.5, 3.4_
- [x] 14.7 EN / BM switch; one language at a time
  _Requirements: 8.8_
- [ ] 14.8 All demo clock times labelled "Simulated time"
  _Requirements: 4.3_

### 15. Simulator calls the same endpoints as the Flutter client

- [x] 15.1 Calls `POST /api/trips`, heartbeats, impact, cancel, help, end — same payloads as the spec
  _Requirements: 12.2_
- [x] 15.2 Never calls `/api/demo/clock/*`
  _Requirements: 12.2_

---

## S5 · Contact Inbox

### 16. Alert delivery and inbox

- [x] 16.1 `createAlert`: write English and Malay template to inbox and coordinator queue at the same time, before any AI call
  _Requirements: 8.1, 8.2_
- [x] 16.2 Fact set: driver name, rule reasons, last update time (MYT), location accuracy, location age, map link only if a valid fix exists
  _Requirements: 8.1_
- [x] 16.3 Label automatic alerts "auto_unconfirmed"; label manual SOS "driver_requested"
  _Requirements: 8.2a_
- [x] 16.4 Record each delivery attempt: channel, language source, result
  _Requirements: 8.6_
- [x] 16.5 `GET /api/inbox/incidents` returns all incidents with timeline and deliveries
  _Requirements: 9.1_
- [x] 16.6 Status actions in order: `acknowledged` → `checking` → `mosque_updated`; `safe` or `assistance_required` any time after `acknowledged`; 409 out of order
  _Requirements: 9.2_
- [x] 16.7 Record each status change with actor and timestamp in `incident_timeline`
  _Requirements: 9.4_
- [x] 16.8 Reconnecting a client does not close a high-priority alert; explicit resolution required
  _Requirements: 9.5_

### 17. Shared record

- [x] 17.1 Inbox and coordinator read and write the same `incidents` row; no separate copy per view
  _Requirements: 9.6_
- [x] 17.2 `checkBackupContacts`: alert backup if no acknowledgement within `CONTACT_ACK_TIMEOUT_S`
  _Requirements: 1.1a_
- [x] 17.3 `recordLateSafe`: exactly one correction; full audit history retained
  _Requirements: 11.1_
- [x] 17.4 `recordTripEnded`: timeline line only; alert stays open
  _Requirements: 7.4_
- [x] 17.5 `updateLastFix`: move the last known spot on a live heartbeat; never close the alert
  _Requirements: 9.5_

### 18. S5 inbox tests

- [x] 18.1 `server/test/flow.test.js`: alert creation, inbox fetch, status transitions, backup contact, late safe, trip ended, shared record
  _Requirements: 1.1a, 7.4, 8.1, 8.2, 8.8, 9, 11_

---

## S6 · Coordinator view

### 19. Coordinator UI and API

- [x] 19.1 `GET /coordinator`: serve the coordinator HTML page
  _Requirements: 10.1_
- [x] 19.2 `GET /api/coordinator/incidents`: return whitelist only — incident ID, reasons, last fix, timeline, status; no names, no alert text, no medical data
  _Requirements: 10.3_
- [x] 19.3 Incident appears immediately when created (same time as inbox)
  _Requirements: 10.1_
- [x] 19.4 `POST .../acknowledge`, `POST .../verify` (all four checks required), `POST .../assign`, `POST .../resolve`
  _Requirements: 10.2_
- [x] 19.5 Every coordinator action writes `coord_status` on the shared row and one `incident_timeline` line with `role: 'coordinator'`
  _Requirements: 10.2_

---

## Integration (resolved in PR #47)

- [x] 20.1 Worker reads S2 trip tables and writes alerts through S5 incidents store
  _Requirements: design.md "Integration" section_
- [x] 20.2 `server/src/app.js` mounts S2, S5 and S6 routers on the shared database; `server/src/db.js` calls `trips.ensureSchema(db)`
  _Requirements: design.md "Integration" section_
- [x] 20.3 All S1, flow and S7 tests pass against the joined codebase
  _Requirements: 4.1, 2.1–2.5, 9, 10_

---

## S7 · Nebius alert text in English and Malay

### 21. Async Nebius rewrite

- [x] 21.1 `server/src/aiText.js`: after the template is delivered, call Nebius Token Factory with the fact set only; use `NEBIUS_API_KEY` from env via `server/src/nebius.js`
  _Requirements: 8.3, 8.7_
- [x] 21.2 Prompt forbids adding facts, injuries, severity or "confirmed crash"
  _Requirements: 8.4_
- [x] 21.3 Enforce `NOTIFY_AI_TIMEOUT_S` timeout; on failure or timeout, keep template and log the failure; never delay the alert
  _Requirements: 8.5_
- [x] 21.4 On success, call `setAiText(db, id, en, bm)`: update same inbox entry; no new notification sent
  _Requirements: 8.3, 8.9_
- [x] 21.5 Each delivery attempt logged with `channel`, `language_source` (`ai`) and `result`
  _Requirements: 8.6_

### 22. S7 tests

- [x] 22.1 Template is in the inbox before the Nebius call begins (`s7.test.js` test 1)
  _Requirements: 8.2_
- [x] 22.2 Nebius timeout → template stays, failure logged, `result` starts with `failed:` (`s7.test.js` test 4)
  _Requirements: 8.5_
- [x] 22.3 Successful Nebius call → `text_source = 'ai'`, same inbox entry updated, no second initial notification (`s7.test.js` test 2)
  _Requirements: 8.3_

---

## S8 · Submit

### 23. README and submission (not yet built)

- [x] 23.1 README states what ran live, what is simulated, what is roadmap
  _Requirements: 13.4_
- [x] 23.2 README states the hard limit: total loss of connectivity before abnormal evidence reaches the server cannot generate an alert
  _Requirements: implementation handoff_
- [ ] 23.3 Run the starred demo cases; record the demo video (2–3 min)
  _Requirements: demo acceptance script_
- [ ] 23.4 Sponsor evidence in the repo or the video: `.kiro/` committed, Nebius logs showing one real output and one template fallback
  _Requirements: pre-submission checklist_
- [ ] 23.5 Fill in the submission form; submit before 15:00 MYT; verify the receipt in a private window
  _Requirements: pre-submission checklist_
