# Design: Activity and push (T18)

Written after the first version of the code, to document it and plan the remaining work.

## Overview

`server/activity` is a Node.js (>= 22.13) and Express module with SQLite through `node:sqlite`. It gives two things: an Activity list per person, and push notifications with three kinds, an off switch per kind, and no duplicates. Other tickets call its functions when something changes. It runs on its own with `npm start` (port 3006 by default) until it is mounted in the S1 server. The push service is not chosen (TODO decide), so sending goes through a `sender` object.

## Architecture

| File | Role |
|---|---|
| `push.js` | Schema, switches, devices, `notify()`, event list, `memorySender()`. |
| `store.js` | Activity items and history: `upsert()`, `track()`, `list()`, `get()`. |
| `incidents.js` | Bridge to the Crash SOS incident row: alert, correction, driver status, warning pushes. EN/BM text. |
| `router.js` | Express router, the Activity page, and optional demo routes. |
| `dev-server.js` | Stand-alone runner with an in-memory sender and an in-memory database by default. |
| `public/activity.html` | One page: EN/BM, All/Sent/Gave/Joined tabs, three switches. |
| `test/activity.test.js` | Nine tests with `node --test`. |

The router is created with `{ db, sender, now, demoRoutes }`. `now` is injected, so the demo clock can drive it. Other code calls the hooks; nothing in this module calls them by itself.

## Data model

SQLite tables, created if missing by `ensureSchema()`:

- `activity_items`: person_id, kind (sent, gave, joined), ref_type, ref_id, title, status, created_at, updated_at. Unique on (person_id, ref_type, ref_id).
- `activity_history`: item_id, at, status.
- `push_prefs`: person_id, kind, enabled, updated_at. Primary key (person_id, kind). No row means on.
- `push_devices`: token (primary key), person_id, platform, created_at.
- `push_events`: person_id, kind, event_key, title, body, data (JSON), created_at, result. Unique on (person_id, event_key). Results seen in code: pending, off, no_device, sent, failed.
- `push_attempts`: event_id, token, at, result, error (cut to 200 characters).

The bridge also reads the `incidents` table from `server/incidents` (columns used: id, kind, facts, coord_status, contact_status, correction_sent_at). That module owns the table.

## API endpoints

| Method and path | Does |
|---|---|
| `GET /activity?as=<person>` | The page. `as` defaults to `aina-demo`. |
| `GET /api/activity/:person[?kind=]` | `{ now, items }`, each item with its history. |
| `GET /api/push/:person/prefs` | `{ prefs: { alert, warning, status } }`. |
| `PUT /api/push/:person/prefs` | Body `{ kind, enabled }`. Returns the prefs. |
| `POST /api/push/:person/devices` | Body `{ token, platform? }`. Returns 204. Platform defaults to android. |
| `DELETE /api/push/devices/:token` | Returns 204. |
| `GET /api/push/:person/events` | Last 50 push events with results. |
| `POST /api/demo/activity/:person` | Only with `demoRoutes`. Seeds three fictional items. |
| `POST /api/demo/activity/:person/advance` | Only with `demoRoutes`. Moves demo items on and sends status pushes. |
| `GET /api/demo/push-sent` | Only in `dev-server.js`. Lists what the memory sender "sent". |

Code hooks (not HTTP): `store.upsert`, `store.track`, `incidents.pushAlert`, `pushCorrection`, `syncDriver`, `pushWarning`, `push.notify`.

## Rules

- **No double notify.** `notify()` inserts the event row with `INSERT OR IGNORE` before any `await`. If no row was added, it returns `duplicate`. Event keys: `incident:<id>:alert`, `incident:<id>:correction`, `warning:<id>`, `<ref_type>:<ref_id>:status:<status>`.
- **Per-person, not per-phone.** One event row per person. If a person has several phones, each gets the push, and the event is `sent` when at least one accepts.
- **Off switch.** All kinds are on by default. An off event is stored with result `off` and not sent. Turning the switch on later does not resend it.
- **Delivery result.** No phone, or no sender, gives `no_device`. All phones failing gives `failed`.
- **Activity upsert.** Same status again changes nothing. A new status adds a history row. A changed title with the same status updates the title without history.
- **Status push.** `track()` pushes a `status` event only when the status changed on an existing item, and only if the caller gives a `statusText` function. A newly created item does not push.
- **Driver status** from the incident row: `closed` if coord_status is resolved; `responding` if assigned; `seen` if coord_status is not new or a contact status exists; else `notified`.
- **Alert recipients.** Contact gets "Please check on {name}" and "Possible crash, not confirmed". Mosque gets "Auto alert, unconfirmed" for auto incidents, otherwise "Help requested by driver". Name comes from `facts.driver_name`, with a fallback.
- **Correction.** Sent only when the incident has `correction_sent_at`.
- **Warnings.** One `warning` push per person per warning ID.
- **Language.** Each recipient's `lang` (en or bm) is passed by the caller. Unknown values fall back to English. The page has its own EN/BM text, saved in the browser.
- **Kinds.** Activity kinds are sent, gave, joined. Push kinds are alert, warning, status. The two lists are separate.

## Error handling

- Errors carry a `status`. The router returns `{ error }` with that status, or 500.
- Bad input gives 400: missing person, ref or status; unknown activity kind; unknown push kind; non-boolean `enabled`; missing token.
- The incident hooks throw 404 when the incident does not exist.
- A phone that rejects a push is recorded as a failed attempt, and the next phone is still tried. The error text is saved.
- `GET /api/push/:person/prefs` and `/events` are not wrapped in the error handler. TODO verify behaviour on a database error.
- If the process stops after an event is claimed and before the result is saved, the event stays `pending`. Nothing finds or retries it.

## Privacy

- Push text has the driver's name and "not confirmed", and no location, accuracy or health details. A test checks that coordinates and accuracy do not appear.
- Only the first name is meant to show; the code uses `facts.driver_name` as stored (TODO verify the stored value is a first name).
- The Activity page escapes item text before showing it.
- The demo uses fictional names marked "(demo)".
- There is no sign-in. The person is named in the URL, so anyone who knows an ID can read that person's activity, switches, devices and push history. The README says this is for the demo only.
- Push events store title and body text, and data with the incident ID.

## Testing

`npm test` runs `node --test "test/*.test.js"`. The test file has nine tests: list order and filter; one history entry per status; concurrent notify gives one send; off switches per kind; failed and missing phones; alert pushes once each with no location; one late-safe correction; driver status and pushes once per status; warnings once each with off switch. It uses an in-memory database and `memorySender()`. It also loads `../incidents/store`, which needs its own `npm install`. Test results: TODO verify (not run for this spec).

Not covered by tests: the HTTP routes, the HTML page, device re-registration, language fallback, the `pending` case, unknown kind errors on routes.

## Gaps

Requirements the code does not meet yet:

- **Req 11 (own data only).** No sign-in or check on any route.
- **Req 12 (real push service).** Only `memorySender()` exists. No FCM or other sender. Service not chosen.
- **Req 6.1, 5, 7 (wiring).** Nothing calls `pushAlert`, `pushCorrection`, `syncDriver` or `pushWarning` yet. The S1 server and the coordinator routes must call them. T10, T14 and T24 must call `track()` with `statusText`. No S1 server exists in this repo.
- **Req 3.6.** The page shows the "alerts off" notice. The server does not prevent turning alerts off. No rule says whether alerts should be allowed off (TODO decide).
- **Req 1.6.** The page switches language. Push language depends on callers passing `lang`; it is not stored per person.
- **Req 4.4.** The result is per person. There is no per-phone retry.
- **Req 8.** No retry for `failed` or `pending` events. No removal of tokens the service reports as dead.
- **Req 1.1.** No paging or limit on `list()`. The events route cannot change its 50-item limit.
- **Req 10.** No check that the app asked for notification permission. That is on the Flutter side (T4, T6).
- **Screens.** The issue lists no SANAD UI v2 screens. The page is an own layout, not checked against the UI (TODO verify).
- **Phone-side push display and tap-to-open.** Not in this module.
- **Retention.** No rule for deleting old events or activity (TODO decide).
