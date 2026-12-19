# Design Document — T7 Volunteer tasks

Written after the first version of the code, to document it and plan the remaining work.

Requirements: `requirements.md` (numbers below, "Req 1.1", refer to it). Code: `server/incidents/`. Nothing here was run while writing. Test results are not claimed.

## Overview

The coordinator picks a volunteer for a verified incident. The volunteer sees one task on a phone page, moves it through On my way → Arrived → Reported, and the coordinator closes the case. The family inbox shows the result. Everything lives on the same incident row and the same timeline as S5 (inbox) and S6 (coordinator). No Nebius. No new server.

## Architecture

| File | Role |
|---|---|
| `volunteer.js` | Express router. Volunteer page, team list, volunteer task list, step endpoint. |
| `roles.js` | Stub for T1. Three fictional volunteers. Exports `listVolunteers`, `getVolunteer`, `findVolunteerByName`. |
| `coordinator.js` | S6 router. Its `assign` and `resolve` actions were extended for T7. Exports `coordinatorView`, used by `volunteer.js`. |
| `store.js` | Schema, migration for the T7 columns, `addTimeline`, `getIncident`, `listIncidents`. |
| `public/volunteer.html` | Volunteer page (UI 1.10, 1.11). |
| `public/coordinator.html` | Team list, "Dangerous scene" box, Send volunteer buttons, close form. |
| `public/inbox.html` | Family view of volunteer, outcome, confirmer and note (UI 1.11, 1.12). |
| `public/common.js` | Shared text (EN/BM), map, timeline, 2 s polling. |

Mount: `app.use(require('./incidents/volunteer')({ db, now, simulated }))` next to the other two routers. Pages poll the server every 2000 ms (`SANAD.poll` default). There is no push.

## Data model

New columns on `incidents`, added by `migrate()` if missing (older tables are upgraded on start):

| Column | Meaning |
|---|---|
| `volunteer` | Display name (existing column). |
| `volunteer_id` | Id from `roles.js`. Null when the coordinator typed a name. |
| `task_status` | `assigned`, `on_way`, `arrived`, `reported`. Null when there is no task. |
| `task_dangerous` | 0 or 1. |
| `task_report` | JSON `{ found, note }`. |
| `task_updated_at` | Epoch ms. |
| `outcome` | `safe`, `helped`, `false_alarm`. Set on close. |

Existing columns used: `coord_status` (`new`, `acknowledged`, `verified`, `assigned`, `resolved`), `resolution_note`, `safety_confirmed_by`. Timeline rows go in `incident_timeline` with role `volunteer` and actions `task_on_way`, `task_arrived`, `task_reported`.

Volunteer (from `roles.js`): `{ id, name, org, skills[], rescue_trained, base: { lat, lng } }`. `base` is a fixed usual spot, not live tracking. Names are fictional and end in "(demo)".

## API endpoints

| Endpoint | What it does | Req |
|---|---|---|
| `GET /volunteer?as=ID` | The volunteer page. Default `v-imran`. | 3 |
| `GET /api/coordinator/volunteers?incident=ID` | `{ volunteers: [{ id, name, skills, rescue_trained, distance_km }] }`, nearest first. 404 if the incident is unknown. Without `incident`, distance is null. | 1.1, 1.2 |
| `POST /api/coordinator/incidents/:id/assign` `{ actor, volunteer_id, dangerous }` | Sets volunteer, task `assigned`, danger flag, report cleared. One timeline line. | 1.3, 1.4, 2 |
| `GET /api/volunteer/tasks?as=ID` | `{ volunteer, incidents }`. Only incidents whose `volunteer_id` equals the id. Open cases first. 404 for an unknown volunteer. | 3 |
| `POST /api/volunteer/tasks/:id/step` `{ volunteer_id, step, found?, note? }` | One step. Returns the updated view. | 4 |
| `POST /api/coordinator/incidents/:id/resolve` `{ actor, note, outcome?, confirmed_by? }` | Closes the case. | 5 |

## Rules

- **Roster (Req 1.1, 1.2).** Distance is a haversine straight line in km, rounded to 0.1, from the volunteer's `base` to the last known fix. No fix gives null and sorts last. Both pages label it "straight line".
- **Assign (Req 1.3, 1.4).** Needs `coord_status` `verified` or `assigned`, so it can be sent again to change the volunteer. A new assign resets the task to `assigned` and clears the report. The old volunteer no longer matches `volunteer_id`, so the task list drops it and a step returns 403.
- **Typed name.** A name with no `volunteer_id` works if it matches a roster name. Otherwise it is stored with `volunteer_id` null and gives no task in the app.
- **Danger (Req 2).** If `dangerous` is true and the volunteer is not in the roster or not `rescue_trained`, the server returns 400. This also covers a typed name. The coordinator page also greys out the buttons, but the server is the check.
- **Steps (Req 4.1, 4.2).** Order is `assigned` → `on_way` → `arrived` → `reported`. Any other order gives 409. `reported` needs `found` in `safe`, `needs_help`, `not_found` and a non-empty note (max 500 chars), else 400. One timeline line per step with the volunteer's name as actor.
- **Closed case (Req 4.4).** `coord_status` `resolved` gives 409 on any step.
- **Close (Req 5).** A note is required. `outcome` is optional. `confirmed_by` is allowed only with outcome `safe`, else 400. The page pre-fills it with the volunteer's name. The coordinator can close at any status before closed, not only after a report.
- **Family view (Req 5.3).** The inbox shows the volunteer, the task step while open, then outcome, confirmer and note after close.

## Error handling

Errors return JSON `{ error }` with a status code.

| Code | When |
|---|---|
| 400 | Unknown volunteer id, dangerous with untrained volunteer, missing name, missing note, bad `found`, unknown step or outcome, confirmer without outcome `safe`. |
| 403 | Step by a volunteer who is unknown or is not the assigned one. |
| 404 | Unknown incident or unknown volunteer on the task list. |
| 409 | Step out of order, case closed, assign before verify. |

Pages show the message under the card. The volunteer page does not show a visible error if the task list call fails. It only logs to the console.

## Privacy

- The volunteer sees `coordinatorView` minus `verify`. This has no driver or contact name, alert text, facts or medical data. It has reasons, last known spot (lat, lng, accuracy, age), status, task, outcome, note and timeline.
- The map is labelled "Last known spot, not a crash site". The page has the 999 warning and a `tel:999` link. The person places the call.
- Navigate opens a Google Maps link with the last fix. The map page loads OpenStreetMap tiles and looks up the address on Nominatim, so those services receive the coordinates.
- A volunteer sees only tasks with their own id, but see Gaps: the id is not authenticated.

## Testing

`test/volunteer.test.js` has five tests on an in-memory `node:sqlite` database and a real Express app:

1. Roster has skills, training and distance, nearest first. Unknown incident gives 404.
2. Untrained volunteer refused for a dangerous scene (id, typed name, unknown id). Trained volunteer accepted.
3. Full flow: nothing before assign, task shows, no leaked words (`Aina`, `asthma`, `battery`, `text_en`, `facts`, `deliveries`), other volunteer gets nothing and 403, steps in order, bad report gives 400, second report gives 409, timeline equal in coordinator and inbox, close with outcome and confirmer, step after close gives 409.
4. Reassign gives the new volunteer a fresh task and the old one loses it.
5. An old table gets the new columns.

README says `npm test` runs 19 tests in total. TODO verify, since no run was made for this document. There are no tests for the HTML pages and none for the 2 s timing.

## Gaps

Things the requirements ask for, or need, that the code lacks.

1. **Req 3.1 "only to that volunteer".** The task list uses `?as=ID` and the step uses `volunteer_id` in the body. Anyone who knows an id can read the task and act on it. Needs T1 sign-in.
2. **Req 3.4 names in the timeline.** The timeline `actor` is passed through. Family steps use the contact's name, for example "Mum (demo)". The volunteer and coordinator views include the timeline, so a contact name can show. The test does not check for it. TODO verify with a run.
3. **Req 1.1 "verified incident".** The roster endpoint answers for any incident. The server refuses the assign before verify, so the effect is only on what is listed.
4. **Req 3.1 timing.** The 2 s poll is a default in `common.js`. No test measures it.
5. **Roster source.** `roles.js` is a fixed stub. No approval check by the coordinator (T1).
6. **Req 3.2 "age".** Age is computed on the server at read time and ticks in the browser. Fine, but only the last fix known to the incident is used, and `updateLastFix` is a hook that nothing in this folder calls. TODO verify the S2 caller.
7. **No visible error** on the volunteer page for an unknown `as` id.
8. Mobbin links: TODO add (listed in `requirements.md`).
