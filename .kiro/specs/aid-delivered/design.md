# Design: Aid delivered (T13)

Written after the first version of the code, to document it and plan the remaining work.

## Overview

A small Express router with SQLite storage in `server/aid-delivered`. A case moves from need to help to delivery to the person's confirmation. Only the person's "Received" or an NGO close with a reason closes a case. A waiting view lists areas with open cases and no help for a set time.

## Architecture

| File | Role |
|---|---|
| `store.js` | All rules and SQL. Creates tables, changes cases, builds the waiting view. |
| `router.js` | Express routes and the two pages. `aidRouter({ db, now, simulated, noHelpS, demoRoutes })`. |
| `dev-server.js` | Stand-alone runner on port 3013 with in-memory SQLite (`AID_DB` for a file). Turns demo routes on. |
| `public/ngo.html` | NGO and helper page (`/aid/cases`). Polls every 2 seconds. |
| `public/person.html` | Person's page (`/aid/case/:id`). Polls every 2 seconds. |
| `public/aid.js`, `aid.css` | EN / BM text, helpers, styles. (`aid.css` not read for this spec: TODO verify.) |
| `test/aid.test.js` | 7 tests with `node --test`. |

- Needs Node 22.13 or newer (built-in `node:sqlite`). Express 4 is the only dependency.
- The router accepts any SQLite handle with `exec` and `prepare().run/get/all`.
- The clock comes from the caller (`now`, `simulated`), so the main server's demo clock can drive it.
- The router creates its own tables when mounted.

## Data model

Table `aid_cases`:

| Column | Notes |
|---|---|
| `id` | Text key, `AID-YYMMDD-XXXXXX` (6 random hex characters) |
| `need_ref` | Unique, optional. Makes `openCase` idempotent |
| `area`, `person` | Required text |
| `household` | Integer, optional |
| `items` | JSON list of `{ item, qty }`, up to 20 |
| `status` | `open`, `allocated`, `delivered`, `not_received`, `received`, `closed` |
| `ngo`, `helper` | Set on allocate |
| `receipt_code` | Six characters. Cleared on "Nothing came" |
| `waiting_since` | Start of the current wait. Reset on "Nothing came" |
| `allocated_at`, `delivered_at`, `received_at`, `closed_at` | Times in ms |
| `closed_by`, `close_reason` | Set on close. `closed_by` is also set on Received |
| `created_at`, `updated_at` | Times in ms |

Table `aid_case_timeline`: `id`, `case_id`, `at`, `actor`, `role` (`system`, `ngo`, `helper`, `person`), `action`, `detail`. Actions: `case_opened`, `allocated`, `delivered`, `received`, `not_received`, `closed_by_ngo`.

Status flow:

```
open -> allocated -> delivered -> received (closed)
allocated or delivered -> not_received -> allocated (send again)
any open status -> closed (NGO, with reason)
```

The case view adds `closed` (true for `received` and `closed`) and `waiting_s` (null when closed or delivered).

## API endpoints

| Method and path | What it does |
|---|---|
| `GET /aid/cases` | NGO and helper page. `?as=Name` sets the acting name |
| `GET /aid/case/:id` | Person's page |
| `GET /aid-delivered-assets/*` | Static files from `public/` |
| `GET /api/aid/cases` | `{ now, simulated, cases }`, newest first, full detail |
| `GET /api/aid/cases/:id` | `{ case }` or 404 |
| `GET /api/aid/waiting?hours=N` | `{ no_help_s, areas: [{ area, cases, longest_wait_s }] }`. Falls back to the default if `hours` is missing or invalid |
| `POST /api/aid/cases/:id/allocate` | `{ ngo, helper, items?, actor? }`. T12 hook |
| `POST /api/aid/cases/:id/delivered` | `{ actor }` |
| `POST /api/aid/cases/:id/received` | `{ actor, code? }` |
| `POST /api/aid/cases/:id/not-received` | `{ actor, note? }` |
| `POST /api/aid/cases/:id/close` | `{ actor, reason }` |
| `POST /api/demo/aid/cases` | Only when `demoRoutes` is true. Makes a fictional case, optionally allocated |

Every response carries `now` and `simulated`.

## Rules

- `openCase`: needs area and person. Text is trimmed and cut (area and person 80 characters). Items are cleaned. Returns the existing case for a known `needRef`.
- `allocateCase`: refused when closed (409) or delivered (409, waiting for the person). Needs `ngo` and `helper` (400). Allowed from `open`, `allocated` and `not_received`.
- `markDelivered`: only from `allocated` (409 otherwise). Makes the code. Actor falls back to the helper's name.
- `markReceived`: only from `delivered` (409). If a code is sent, it must match, ignoring case (400). Sets `closed_at` and `closed_by` (actor, or the person's name).
- `markNotReceived`: only from `allocated` or `delivered` (409). Clears the code, resets `waiting_since`, keeps a note up to 300 characters.
- `closeByNgo`: needs a reason (400) and an actor (400). Allowed from any open status, including `delivered`.
- Closed cases refuse every change with 409.
- Waiting view: cases in `open`, `allocated` or `not_received` with `waiting_since` at or before now minus the set time, grouped by area, oldest first. Default 6 hours, page choices 1, 3, 6, 12.

## Error handling

Errors are JSON `{ error }` with the status from the rule: 400 (missing or wrong input), 404 (no such case), 409 (wrong status or closed). Any other error gives 500 with its message. The pages show the error text under the case. The person's page shows "Case not found" on a failed load.

## Privacy

- The waiting view returns area name, count and longest wait only.
- Demo data is fictional and labelled "(demo)".
- The code is shown to the person and the helper side, and checked by the person's page automatically.
- Timestamps show in Malaysia time on the pages.
- See Gaps for access control.

## Testing

`npm test` runs `node --test "test/*.test.js"`. Seven tests cover:
1. Happy path with the timeline.
2. A case closes only by Received or NGO close with a reason, and a closed case refuses changes.
3. A wrong code is refused, and the code ignores case.
4. "Nothing came" keeps the case open, clears the code, and allows sending help again.
5. The waiting view: totals only, no names, delivered and closed cases drop off.
6. `openCase` is idempotent on `needRef`.
7. The HTTP loop and the waiting view with a moving clock.

Test results: TODO verify (not run for this spec). No tests cover the pages, the EN / BM text or the demo route.

## Gaps

- No sign-in or roles (R4.7, R8.3). Anyone can call any endpoint, and `actor` is free text from the caller. Anyone can call "close" and "received". Waits for T1.
- `GET /api/aid/cases` returns every case with person names and items to any caller. This conflicts with R8.1 for the public. Not built yet.
- The receipt code is optional on `received` (R2.3). The API accepts "Received" with no code. The person's page always sends it, so the person never types or compares it.
- No push to the person when "Delivered" is marked (R8.4). Waits for T18. The person's page polls instead.
- T12 Allocate is not merged. The "Allocate (demo)" button and `allocateCase` stand in for it. No stock check.
- No transactions around read-then-write in `store.js`. Two calls at once could both pass a status check. TODO verify.
- The waiting view has no link from an area to its cases.
- `closed_by` holds the person's name for Received, so the field is not only for NGO closes.
- The issue's "set time" is a demo value. TODO verify with an NGO.
- Mobbin links and SANAD UI v2 screen numbers: none given in the issue.
