# Accounts, roles and organisations (T1)

Who someone is, and what they may do. Spec: issue #10, [docs/roles-and-flows.md](../../docs/roles-and-flows.md), Kiro spec `.kiro/specs/accounts-orgs/`.

## Run on its own (until the T0 server is up)

```
cd server/accounts
npm install
npm start          # http://localhost:3006/review  (reviewer screen, demo)
npm test           # 11 tests
```

Needs Node 22.13 or newer (built-in SQLite).

## Mount in the T0 server

```js
const accounts = require('./accounts/router');
app.use(accounts({ db, now: () => clock.now() }));        // add demoRoutes: true for the demo
const { optional, required } = accounts.auth(db);          // sets req.user (or null)
app.post('/api/sos', optional, ...);                       // SOS and check-in NEVER use `required`
```

`db` is any SQLite handle with `prepare().run/get/all` and `exec` (better-sqlite3 or `node:sqlite`). Tables are created if missing.

## Helpers for other tickets (`require('./accounts/store')`)

| Call | Use |
|---|---|
| `actingAs(db, userId, orgId)` | Throws 403 unless the user is in the org. Use for any "Post as {NGO}" route. |
| `canPublish(db, userId, orgId, type)` | `{ ok, reason }`. Money needs a verified org and an admin. |
| `isCoordinator(db, userId, orgId?)` | True for a coordinator of a verified mosque group. For S6 verify / assign / close. |
| `userFromToken(db, token)` | The signed-in user, or null. |

## Rules the server enforces

- Sign-in is a demo: name + phone, no SMS code. A token goes back; only its hash is stored. SOS and check-in never wait for it.
- One account; everyone starts public. Making an organisation makes you its admin.
- Kinds: `ngo` and `mosque` (mosque or surau). Roles: `admin` and `member`. An org always keeps one admin.
- Members join by invite code from an admin (one use, 7 days; a demo choice).
- Verification: `none` → `under_review` → `verified`, or `needs_info` with a note → apply again. Only reviewers review. Until verified, the org shows `tag: community_group`, never a badge.
- **Money programs:** only an admin of a verified org. Goods, volunteer and event programs: any member.
- **Mosque team coordinators:** named by an admin of a verified mosque group, from its members.

## Endpoints

Send `Authorization: Bearer <token>`.

- `POST /api/auth/signin` `{ name, phone }` → `{ token, user }`. Same phone, same account.
- `POST /api/auth/signout`
- `GET /api/me` → `{ user, orgs: [Org + role, is_coordinator], can_act_as: [orgId], is_coordinator }`. NGO mode uses `orgs` for "Acting as {name}".
- `POST /api/orgs` `{ name, kind }` → Org (you are admin)
- `GET /api/orgs/:id` → Org. Members also get `my_role`, `verification` and `members`.
- `POST /api/orgs/:id/invites` `{ role }` → `{ code, role, expires_at }` (admin)
- `POST /api/invites/:code/accept`
- `POST /api/orgs/:id/members/:userId/role` `{ role }` (admin)
- `DELETE /api/orgs/:id/members/:userId` (admin, or yourself)
- `POST /api/orgs/:id/coordinators/:userId` `{ on }` (admin of a verified mosque group)
- `POST /api/orgs/:id/verification` `{ reg_no, details }` (admin)
- `GET /api/review/orgs`, `POST /api/review/orgs/:id` `{ decision: verified|needs_info, note }` (reviewer)
- `GET /api/orgs/:id/programs`, `POST /api/orgs/:id/programs` `{ type, title, goal, place, starts_at, ends_at }` → Program with `posted_as`
- Demo only (`demoRoutes: true`): `POST /api/demo/reviewer` makes the signed-in user a reviewer. Turn it off outside the demo.
- `GET /review`: the reviewer screen, marked "(demo)".

`Org` = `{ id, name, kind, status, tag: verified_ngo|verified_mosque|community_group, badge: { checked_by, checked_at, reg_no } | null }`. The badge sheet says what it means (the organisation is real and registered) and what it doesn't (not a promise about how money is spent).

Errors: `{ error, code }` with 400 / 401 / 403 / 404 / 409 / 410. Codes for a refused program: `org_not_verified`, `not_admin`, `not_member`, `bad_type`.

## Tables

`users`, `sessions` (hashed tokens), `orgs` (status and review fields), `memberships` (`role`, `is_coordinator`), `org_invites`, `org_audit` (every change), `programs` (minimal; T0 and the program tickets can add columns).
