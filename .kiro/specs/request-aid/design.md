# Design: Request aid and NGO review (T24)

Written after the first version of the code, to document it and plan the remaining work.

## Overview

A person asks for aid, and a verified NGO reviews it. The code is in `server/aid`. It is an Express router plus a store on SQLite, and two plain web pages. No AI is called anywhere in it.

Status flow: Submitted → In review → More info → In review → Approved → Delivered. In review can also end in Not approved.

## Architecture

| File | Role |
|---|---|
| `router.js` | Express router factory `aidRouter({ db, now, auth, demoRoutes })`. Creates the schema, serves pages and the JSON API. Turns errors into `{ error }` with the error's status. |
| `store.js` | All rules and SQL. Takes `db`, `user` and `now` as arguments. |
| `auth-stub.js` | Stand-in for T1. Picks a demo user from the `x-sanad-user` header or `?as=`. |
| `dev-server.js` | Runs the router alone on port 3024 (or `PORT`). Uses `node:sqlite`, in memory unless `AID_DB` is set. |
| `public/request.html`, `public/review.html`, `public/aid.js`, `public/aid.css` | Pages for UI 2.5/2.7 (person) and 2.6 (reviewer). EN/BM text lives in `aid.js`. |
| `test/store.test.js`, `test/router.test.js` | Node test runner tests. |

Runtime: Node 22.13 or newer, `express` 4. The store works with any SQLite handle that has `exec` and `prepare().run/get/all`.

The host passes `now` (a clock function), so a demo clock can drive the timestamps. All times are epoch milliseconds.

## Data model

`aid_requests`: `id` (`AID-YYMMDD-XXXX`), `requester_id`, `requester_name`, `category`, `description`, `description_source` (`typed` or `voice`), `household_size`, `area`, `status`, `reviewer_org_id`, `reviewer_org_name`, `checks` (JSON), `medical_referral`, `takaful_guidance`, `info_request`, `decision_note`, `created_at`, `updated_at`.

`aid_documents`: `request_id`, `at`, `added_by`, `label`. Names only, no files.

`aid_timeline`: `request_id`, `at`, `actor`, `role` (`requester`, `ngo`, `system`), `action`, `detail`.

The `status` column has no CHECK constraint. The code keeps it valid.

## API endpoints

Pages: `GET /aid`, `GET /aid/review`, static files under `/aid-assets`.

| Endpoint | Who | Result |
|---|---|---|
| `GET /api/aid/me` | anyone | user, `can_review`, categories, check names |
| `POST /api/aid/requests` | person | 201 with the new request |
| `GET /api/aid/requests`, `GET /api/aid/requests/:id` | person (own only) | requester view |
| `POST /api/aid/requests/:id/info` | person (own only) | answer or add documents |
| `GET /api/aid/review`, `GET /api/aid/review/:id` | reviewer | reviewer view |
| `POST /api/aid/review/:id/start` | reviewer | Submitted → In review |
| `POST /api/aid/review/:id/save` | reviewer | checks, medical referral, Takaful guidance |
| `POST /api/aid/review/:id/more-info` `{message}` | reviewer | In review → More info |
| `POST /api/aid/review/:id/approve` `{note?}` | reviewer | In review → Approved |
| `POST /api/aid/review/:id/reject` `{reason}` | reviewer | In review → Not approved |
| `POST /api/aid/review/:id/delivered` `{note?}` | reviewer | Approved → Delivered |
| `GET /api/aid/demo/users` | only with `demoRoutes` and the stub | demo people |

The pages poll every 3 seconds.

## Rules

- Categories: food, shelter, medical, cash, cleanup, other. Household size: whole number 1 to 30.
- Text is trimmed and cut: description 1000, area 120, document name 80 (at most 10 documents), more-info message and decision text 500, referral and guidance 300, delivered note 300.
- Reviewer: `org.verified`, `org.type` is `ngo` or `mosque`, and role is `admin` or `member`.
- Secrets filter: the regex `password|passcode|kata laluan|pin|otp|tac` (whole words, any case) rejects text with 400 "Never share passwords or PINs."
- Allowed moves (anything else gives 409):
  - start: Submitted only. It sets the reviewing organisation.
  - save, more-info, approve, reject: In review only.
  - approve also needs all four checks true.
  - delivered: Approved only.
  - person's reply: Submitted, In review or More info. From More info it goes back to In review and adds a system timeline entry.
- Approve in the review page first saves the ticks, then approves.
- No AI. A person makes every decision.

## Error handling

Errors carry a status: 400 bad input or secret text, 401 not signed in, 403 not a reviewer, 404 not found or not yours or another NGO's, 409 wrong status or checks missing. Anything else gives 500 "Server error" and is logged. Pages show the message under the form.

## Privacy

- A person reads only their own requests (404 otherwise).
- Reviewers can read all unclaimed requests, including the requester's name, until one organisation starts the review. After that only that organisation reads it.
- The requester view leaves out internal check ticks and `checks_saved` timeline entries. It shows status changes, info added, referral, guidance, the question (only while More info) and the decision note (only when Approved, Not approved or Delivered).
- Demo data is fictional.

## Testing

`npm test` runs `node --test "test/*.test.js"`. Tests in `test/store.test.js` cover: the full flow with every status seen by the person, reject needs a reason and is final, approve needs all checks, steps in order, privacy and 401/403/404, hiding from other NGOs, the secrets filter, and input checks. `test/router.test.js` runs the flow over HTTP with the demo users. Test results: TODO verify (not run for this document).

## Gaps

Things the requirements ask for that the code lacks or only partly does:

- Requirement 10: the real T1 auth is not connected. Only the stub exists.
- Requirement 1.5/1.6: voice uses the browser's speech recognition. Where the browser lacks it, the person types. Nothing on the server checks or stores audio.
- Requirement 5.3: documents are names only. There is no file upload (waits for T0 file storage).
- Requirement 3.2: the filter is a word list. It also blocks harmless uses of "pin" or "tac", and can miss other wording. TODO decide.
- Requirement 2.1: access is limited to NGOs and mosques. The ticket says "verified NGOs". TODO verify that mosques should review.
- Requirement 6.4: Not approved is final. There is no appeal or reopen.
- Requirement 8.2: the update is by polling every 3 seconds, not by push. T18 covers notifications.
- Requirement 8.6: the person sees the same Delivered status as the NGO set. The person's "Received" tap comes with T13.
- Requirement 9.2: phone layout is in `aid.css` and was not checked here. TODO verify.
- Not in the code: the dev server database is in memory by default, so data is lost on restart. Persistence needs T0.
- Not in the code: AI translation (T3) and any rate limit on requests.
