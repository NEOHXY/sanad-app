Written after the first version of the code, to document it and plan the remaining work.

# Design: SANAD Programs, giving and QR receipts (T14)

Code: `server/programs/`. Requirements: `requirements.md` in this folder.

## Overview

An Express router that publishes programs (fundraising, volunteering, charity), takes item or cash pledges, issues a QR receipt per pledge, and lets the program's own organisation scan the receipt at drop-off and mark it given to a family. Three small web pages sit on top. Payments and receipts are simulated and labelled. Demo data is fictional and ends in "(demo)".

## Architecture

| File | Role |
|---|---|
| `router.js` | Express router factory `programsRouter({ db, now, getActor, demoRoutes })`. Routes, the live stream, the demo seed, the error wrapper. |
| `store.js` | All database work and rules for programs, pledges, receipts, scans, sign-ups and totals. |
| `access.js` | Who may do what: `checkPublish`, `checkOrgMember`, a demo actor from the `x-demo-actor` header, and `fromAccounts` (adapter for T1's bearer token). |
| `dev-server.js` | Stand-alone runner on port 3014, in-memory SQLite unless `PROGRAMS_DB` is set. Turns on the demo routes. |
| `public/` | `programs.html`, `receipt.html`, `dropoff.html`, `common.js` (EN/BM text and helpers), `programs.css`, a demo image. |
| `test/programs.test.js` | 10 tests with `node --test`. |

- Needs Node 22.13 or newer (built-in `node:sqlite`). Dependencies: `express`, `qrcode`.
- `db` is any SQLite handle with `prepare().run/get/all` and `exec`. The router creates its own tables on start.
- `getActor(req)` returns `{ id, name, orgs: [{ id, name, type, role, verified }] }` or `null`. The default is the demo actor. The router is not yet mounted in the main T0 server (TODO verify).
- Live updates: one in-process `EventEmitter`. Server-Sent Events at `GET /api/programs/stream` send a `program` event with the program's new totals after a publish, pledge, sign-up, scan or "given".
- Pages: `/programs`, `/receipt`, `/dropoff`. Assets under `/programs-assets`.

## Data model

SQLite tables, created with `CREATE TABLE IF NOT EXISTS`.

- `giving_programs`: `id` (`PRG-XXXX-XXXX`), `kind` (fundraising, volunteering, charity), organisation `id/name/type/verified` copied at publish time, `title`, `summary`, `purpose`, `place`, `starts_at`, `ends_at`, `photo_url`, `goal_sen`, `volunteers_needed`, `theme`, `details`, `created_by`, `created_at`.
- `program_items`: `program_id`, `item_key`, `unit`, `needed` (> 0). Key is one of `rice`, `oil`, `blanket`, `hygiene_kit`, `water`, with EN and BM labels.
- `pledges`: `id` (`SND-XXXX-XXXX`), `program_id`, `kind` (item, cash), `item_key`, `qty`, `amount_sen`, `giver_name`, `token`, `status` (pledged, received, given), `simulated`, `created_at`, `received_at`, `received_by`, `given_at`, `given_by`, `given_note`.
- `pledge_events`: timeline rows (`pledge_id`, `at`, `actor`, `action`, `detail`).
- `program_signups`: `program_id`, `person`, `name`, `created_at`. One row per person per program.

No total is stored. Money is whole sen. IDs use an alphabet without 0, O, 1, I, L. The token is 12 random bytes in hex (24 characters).

## Totals

`store.totals` sums the pledge and sign-up rows on every read:

- `raised_sen`, `cash_gifts`, `givers` (all pledges).
- Per item: `needed`, `pledged`, `received`, `given`, `still_needed`.
- `volunteers_needed`, `volunteers_joined`.
- Progress, rounded to 3 places and capped at 1: `money_progress`, `items_progress`, `volunteers_progress`. `progress` is money if there is a goal, else items, else volunteers, else 0.

## API endpoints

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/programs?kind=` | anyone | List with totals |
| GET | `/api/programs/stream` | anyone | SSE, 25 s keep-alive ping |
| GET | `/api/programs/:id` | anyone | One program, 404 `program_not_found` |
| GET | `/api/programs/:id/card` | anyone | Share card data for T16, with `as_of` |
| POST | `/api/programs` | org member | Body fields as in the README. 201 with the program |
| POST | `/api/programs/:id/pledges` | anyone | `{kind:'item', item_key, qty}` or `{kind:'cash', amount_rm}`, optional `giver_name`. 201 with `receipt` (with `qr`), `token`, `receipt_url` |
| POST | `/api/programs/:id/join` | anyone | Volunteer sign-up. Person is the actor id, else `device_id` from the body |
| GET | `/api/receipts/:id?t=` | giver | Receipt, needs the token |
| GET | `/api/receipts/:id/qr.svg?t=` | giver | QR as SVG, `no-store` |
| POST | `/api/dropoff/scan` | program's org | `{code}` |
| POST | `/api/dropoff/pledges/:id/given` | program's org | `{note?}` |
| GET | `/api/dropoff/programs/:id/pledges` | program's org | All receipts of the program |
| POST | `/api/demo/programs/seed` | demo only | Only exists when `demoRoutes` is true. Adds three programs if none exist |

The QR text is `SANAD1:<pledge id>:<token>`. `receipt_url` is `/receipt?id=..&t=..`.

## Rules (as coded)

Publishing (`access.checkPublish`, `store.createProgram`):
- The organisation comes from the actor's own `orgs`, matched by `org_id` in the body. Verified status and role are read from the actor, not the body. No match gives 403 `not_member`.
- A money program is a fundraising program with `goal_rm > 0`. It needs a verified organisation (403 `org_not_verified`) and an admin (403 `not_admin`). Other programs need any member.
- Kind must be valid. Title is required (max 120).
- Goal is only for fundraising. It must be a positive amount in whole sen, up to RM 1,000,000.
- Items are not allowed on volunteering. Each item must be in the catalogue, not repeated, with `needed` from 1 to 100000.
- Fundraising needs a goal or at least one item.
- Volunteering needs `volunteers_needed` from 1 to 10000 and `starts_at`.
- Charity needs `starts_at` and `place`.

Pledging (`store.createPledge`, inside `BEGIN IMMEDIATE`):
- Program must exist (404). If `ends_at` has passed: 409 `program_ended`.
- Item: must be in the program (`item_not_in_program`), `qty` a whole number above 0 (`bad_qty`). If nothing is left: 409 `item_fully_pledged`. If `qty` is above still needed: 409 `more_than_still_needed` with `still_needed`.
- Cash: only if the program has a goal (`program_takes_no_cash`). Amount must be positive with at most 2 decimals (`bad_amount`). The pledge is stored as `received` at once, `received_by` "Simulated payment", with two timeline events.
- Giving needs no sign-in.

Sign-up (`store.joinProgram`): volunteering programs only (`not_volunteering`). A person is counted once; a repeat returns `already: true`. When the places are full: 409 `full`. No `ends_at` check.

Drop-off scan (`store.scanAtDropoff`):
- The code must match `SANAD1:SND-xxxx-xxxx:<24 hex>` (400 `not_a_sanad_receipt`). Pledge and token must match (404 `receipt_not_found`).
- The actor must be a member of the program's organisation (403 `not_member`).
- A pledged item becomes received, with who and when. Any other state returns `already: true` and changes nothing. A cash pledge is always `already: true`.

Given (`store.markGiven`): same organisation check. Only received pledges can become given (409 `not_received_yet`). A repeat returns `already: true`. The note is trimmed to 200 characters. Nothing else about the family is taken.

Receipt (`store.getReceipt`): found only with the matching token, compared in constant time. Otherwise 404 `receipt_not_found`. The record carries `simulated: true`, the three steps with times, `received_by`, `given_note`, and the timeline.

## Pages and language

- `/programs`: tabs for the three kinds, progress bars, a give form (item circles, quantity slider up to still needed, or cash with the "Simulated payment" label), join button, live updates over SSE.
- `/receipt`: shows the QR while status is `pledged`, the pledge ID, the three steps, "Simulated record". Refreshes every 4 seconds until given.
- `/dropoff`: demo actor picker, camera scan (where `BarcodeDetector` exists) or paste, then "Mark given to a family" with a note.
- Every page has an EN / BM switch and shows one language. Text lives in `common.js`. Item labels have both languages. Program text typed by the organisation is shown as typed.

## Error handling

- Store functions throw an error with `status` and a short code. The router's `wrap` returns `{ error: code }` with that status, plus `still_needed` when present.
- Any other error is logged and returns 500 `server_error`.
- Transactions roll back on error.
- Pages map known codes to EN/BM text. Other codes show as the raw code.

## Privacy

- Giving and receipts need no sign-in. `giver_name` is optional.
- A receipt needs its token. The token is in the QR and in `receipt_url`.
- The program list, stream and card show totals and the organiser only. They show no pledges or giver names.
- The pledge list for a program is for members of its organisation only.
- The "given" step keeps who, when, and a short note. No family name or address is stored. The page tells the user "no names", but the server does not check the note text.
- Sign-ups store a name and a person key (actor id or device id). They are not returned by any endpoint.
- Cash is simulated. No payment data is handled.

## Testing

`npm test` runs `node --test "test/*.test.js"`: 10 tests, using in-memory SQLite. Covered:
- Publish rules (unit and HTTP, including a body that claims another org or `org_verified`).
- Fields for each of the three share cards, and input errors.
- Totals for items and cash, and amount parsing.
- Item limit and 409 with `still_needed`; cash only on money programs.
- Receipt steps, wrong or missing token, scan by a stranger, double scan, given before received.
- Volunteer sign-up once per person and the cap.
- HTTP: two SSE listeners see a pledge and a scan; QR SVG; 404 on a bad token; the drop-off list refused to a non-member.
- The T1 adapter, with a fake accounts module.

Test results: TODO verify (not run for this document).

## Gaps

Requirements the code does not meet, or meets only in part:

- Req 1.3: a volunteering program does not require a place. Only `starts_at` and `volunteers_needed` are required.
- Req 2 and 2.4: the real sign-in is not wired. The default `getActor` trusts the `x-demo-actor` header, even when `demoRoutes` is off. `fromAccounts` is only tested against a fake accounts module.
- Req 3.3: the `still_needed` number is returned for "more than still needed" but not for `item_fully_pledged`.
- Req 3.4: the check is in a `BEGIN IMMEDIATE` transaction, but no test pledges two at once.
- Req 4.3: totals are pushed to every open client, but "within seconds" is not measured. The stream is in-process, so it works for one server instance only.
- Req 5.2: cash pledges are created as received and cannot be scanned (a scan returns "already"). They have no drop-off step.
- Req 6.4: the note is free text, so a name could be typed in.
- Req 7: some error codes have no BM or EN text. Program text is single language.
- No page to publish a program. Publishing is API only (`POST /api/programs`), and the seed is the only demo path.
- Receipt token is in the URL query and stored in plain text in the database.
- No rate limiting on pledges or scans.
- Not yet mounted in the T0 server. T1's own minimal `programs` routes are still to be merged (see README).
- The README mentions program updates and "Report this program". They are not in the requirements and not built.
