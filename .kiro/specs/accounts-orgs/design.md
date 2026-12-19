# Design: Accounts, roles and organisations (T1)

Written after the first version of the code, to document it and plan the remaining work.

Requirements: [requirements.md](requirements.md). Code: `server/accounts/`. Context: `docs/roles-and-flows.md`.

## Overview

The module answers two questions: who is this person, and what may they do for an organisation. It covers demo sign-in, organisations (NGO or mosque/surau) with admin and member roles, demo verification, "acting as" an organisation, the server check for money programs, and mosque team coordinators.

It is an Express router plus a SQLite store. It runs on its own for the demo, or mounts into the T0 server.

## Architecture

| File | Job |
|---|---|
| `router.js` | Express routes, the `auth(db)` middleware (`optional`, `required`) and one error wrapper. |
| `store.js` | All rules and SQL. Throws `AccessError(status, code, message)`. Also the helpers other tickets call. |
| `dev-server.js` | Stand-alone runner on port 3006 (`ACCOUNTS_DB` or in-memory, demo routes on). |
| `public/review.html` | Reviewer screen, titled "Review organisations (demo)". |
| `test/accounts.test.js` | 11 tests, run with `node --test`. |

- The router takes `{ db, now, demoRoutes }`. `now` lets T0 pass the demo clock. `db` is any SQLite handle with `prepare().run/get/all` and `exec` (`node:sqlite` is used in the tests). Needs Node 22.13 or newer.
- `ensureSchema` creates the tables if missing when the router is built.
- Every route that changes data calls a store function. The routes hold no rules.
- Helpers for other tickets: `actingAs`, `canPublish`, `isCoordinator`, `userFromToken`.
- SOS and check-in routes belong to T0. They must use `auth(db).optional`, never `required`. The test file has a stand-in `/api/sos` that shows this.

## Data model

SQLite tables, created in `store.ensureSchema`.

| Table | Main columns |
|---|---|
| `users` | `id`, `name`, `phone` (unique, digits only), `is_reviewer`, `created_at` |
| `sessions` | `token_hash` (SHA-256 of the token), `user_id`, `created_at` |
| `orgs` | `id`, `name`, `kind` (`ngo` or `mosque`), `status` (`none`, `under_review`, `verified`, `needs_info`), `reg_no`, `details`, `applied_at`, `reviewed_by`, `reviewed_at`, `review_note`, `created_by` |
| `memberships` | key (`org_id`, `user_id`), `role` (`admin` or `member`), `is_coordinator`, `joined_at` |
| `org_invites` | `code`, `org_id`, `role`, `created_by`, `expires_at`, `used_by`, `used_at` |
| `org_audit` | `org_id`, `at`, `actor`, `action`, `detail` |
| `programs` | `id`, `org_id`, `type` (`money`, `goods`, `volunteers`, `event`), `title`, `goal` (text), `place`, `starts_at`, `ends_at`, `posted_by` |

IDs are a prefix plus random text (`usr_`, `org_`, `prg_`). Times are numbers in milliseconds, from `now()`.

Output shapes:
- `Org` = `{ id, name, kind, status, tag, badge }`. `tag` is `verified_ngo`, `verified_mosque` or `community_group`. `badge` is `{ checked_by, checked_at, reg_no }` only when verified, otherwise `null`. If the reviewer's name is missing, `checked_by` falls back to "Sanad review team (demo)".
- A member also gets `my_role`, `is_coordinator`, `verification` (status, reg_no, details, applied_at, review_note) and `members` (id, name, role, is_coordinator).
- `Program` = the row plus `posted_as` (the organisation's name).

## API endpoints

Send `Authorization: Bearer <token>`. "Signed in" means `required`: a missing or bad token gives 401 `signed_out`.

| Method and path | Who | Result |
|---|---|---|
| `POST /api/auth/signin` `{ name, phone }` | anyone | `{ token, user }` |
| `POST /api/auth/signout` | anyone | `{ ok }`. Deletes the session for that token. |
| `GET /api/me` | signed in | `{ user, orgs (Org + role + is_coordinator), can_act_as, is_coordinator }` |
| `POST /api/orgs` `{ name, kind }` | signed in | 201, Org. Caller becomes admin. |
| `GET /api/orgs/:id` | anyone | Org. Members get the extra fields. |
| `POST /api/orgs/:id/invites` `{ role }` | admin | 201, `{ code, role, expires_at }`. Role defaults to `member`. |
| `POST /api/invites/:code/accept` | signed in | Org, with member fields |
| `POST /api/orgs/:id/members/:userId/role` `{ role }` | admin | Org |
| `DELETE /api/orgs/:id/members/:userId` | admin, or the person themself | `{ ok }` |
| `POST /api/orgs/:id/coordinators/:userId` `{ on }` | admin | Org. `on` defaults to true. |
| `POST /api/orgs/:id/verification` `{ reg_no, details }` | admin | Org, status `under_review` |
| `GET /api/review/orgs` | reviewer | `{ orgs }` with status `under_review` or `needs_info` |
| `POST /api/review/orgs/:id` `{ decision, note }` | reviewer | Org. `decision` is `verified` or `needs_info`. |
| `GET /api/orgs/:id/programs` | anyone | `{ programs }`, newest first |
| `POST /api/orgs/:id/programs` | signed in member | 201, Program |
| `POST /api/demo/reviewer` | signed in, only when `demoRoutes` is on | Makes the caller a reviewer. |
| `GET /review` | anyone | The reviewer screen |

## Rules

Sign-in
- A phone number is reduced to digits and must have 8 to 15 of them. The same number gives the same account.
- A name is needed only when the number is new (60 characters at most). For an existing number the name is ignored.
- Each sign-in makes a new random token. Only its SHA-256 hash is stored.
- There is no role at sign-up. A new user has no memberships.

Organisations and invites
- Kind must be `ngo` or `mosque`. The creator becomes admin.
- Only an admin makes invites. A code is 10 hex characters, one use, valid for 7 days (a demo choice).
- Accepting refuses: unknown code (404), used (409), expired (410), already a member (409).
- Demoting or removing the last admin is refused (409 `last_admin`). A member may remove themself, unless they are the last admin.

Verification
- Only an admin applies, with a registration number. Allowed from `none` or `needs_info`. Refused when already `under_review` or `verified` (409).
- Only a reviewer reviews, and only an org in `under_review` (409 otherwise).
- `needs_info` needs a note. `verified` stores `reviewed_by` and `reviewed_at`.
- Anything not `verified` shows `tag: community_group` and no badge.

Programs
- `canPublish(db, userId, orgId, type)` is the one place that decides. Order of checks: type, org exists, user is a member, then for `money` the org is verified and the user is admin.
- Goods, volunteers and event programs: any member.
- A program needs a title. A refused request inserts nothing.

Coordinators
- Only an admin, only in a verified mosque group, only for an existing member. `isCoordinator(db, userId, orgId?)` is true only while the group is still a verified mosque group.

Audit
- Create, invite, join, role change, removal, coordinator change, apply, review and program publish each write an `org_audit` row. No endpoint reads the audit table.

## Error handling

- Errors are `{ error, code }`. Statuses used: 400, 401, 403, 404, 409, 410. Unknown errors give 500 `server_error` with the text "Server error", and are logged.
- Refused-program codes: `bad_type` (400), `org_not_found` (404), `not_member` (403), `org_not_verified` (403), `not_admin` (403).
- Other codes in the store: `bad_phone`, `bad_name`, `bad_kind`, `bad_role`, `bad_reg_no`, `bad_decision`, `bad_title`, `note_needed`, `invite_not_found`, `invite_used`, `invite_expired`, `already_member`, `last_admin`, `not_mosque`, `not_verified`, `already_verified`, `under_review`, `not_under_review`, `not_reviewer`.
- The reviewer screen shows server errors in an alert box.

## Privacy

- Tokens are stored only as hashes.
- A non-member sees only `id`, `name`, `kind`, `status`, `tag` and `badge` of an organisation. The badge includes the registration number, as `docs/roles-and-flows.md` asks for the trust sheet.
- Members see the member list with names, roles and coordinator flags. Phone numbers are not in that list.
- Only the signed-in user gets their own phone number back (in `user`).
- The review queue shows registration number, details and the applicant's name to reviewers only.
- Program lists are public.
- The review screen escapes values before putting them in the page.

## Testing

`npm test` runs 11 tests in `test/accounts.test.js`. They start a real server on a free port and call it over HTTP with an in-memory database. They cover:
- SOS with no token, a good token and a bad token.
- Sign-in by phone, same account, sign-out, bad phone.
- Creator is admin, invite use, `can_act_as`, public view hides members.
- Invite expiry (advances the clock 8 days).
- Last-admin rule.
- Full verification cycle, including the note and the badge.
- "DONE WHEN": a money program from an unverified org is refused with `org_not_verified`, and no money row is written.
- Verified org: member, outsider, signed-out and bad type for money.
- Coordinators, including the NGO refusal.
- `actingAs` for members and non-members.
- Tokens stored hashed.

Test results: TODO verify (not run for this document). Other test files: TODO verify (only `accounts.test.js` was read).

## Gaps

Gaps against `requirements.md`:
- Req 3.5 and 4.3: the grey tag text, "Acting as {NGO}" and "Post as {NGO}" are app screens. The server gives `tag`, `orgs` and `can_act_as`, but this folder has no app code for them. TODO verify where the app lives.
- Req 3.6: only the reviewer screen carries "(demo)". The API does not label verification as demo, except the fallback name "Sanad review team (demo)".
- Req 2.5: the public view also returns `id` and `tag`, and `badge` includes `reg_no`. This is wider than "name, kind, status and badge". TODO decide whether `tag` and `id` are accepted.
- Req 2.3: an unknown invite code gives 404, not the used/expired refusal. This looks fine but is not in the requirement.

Gaps in the code that the requirements do not name:
- Sign-in has no SMS code (demo). Anyone who knows a phone number can sign in as that user.
- Sessions never expire. Signing out removes only the one token.
- No rate limit on sign-in or invite codes.
- `POST /api/demo/reviewer` lets any signed-in user become a reviewer. It exists only when `demoRoutes` is on. The README says to turn it off outside the demo.
- Re-applying after `needs_info` keeps the old `review_note`, `reviewed_by` and `reviewed_at` until the next review.
- A verified organisation cannot lose verification.
- `programs` has only the minimal columns. T14 adds the rest.
- The audit table has no read endpoint.
- Not mounted in the T0 server yet. TODO verify.
