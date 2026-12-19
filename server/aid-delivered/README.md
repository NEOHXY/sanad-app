# Aid delivered (T13)

Closes the loop when help arrives. Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) T13, issue #22.

- The helper taps **Delivered**. The server makes a six-letter receipt code.
- The person sees the code, checks it with the helper, and taps **Received** or **Nothing came**.
- A case closes only when the person taps Received, or when an NGO member closes it with a reason. Delivered alone never closes it.
- "Nothing came" keeps the case open, clears the code, and restarts the wait. The NGO can send help again.
- **Waiting for help** lists areas with open cases and no help for a set time (1, 3, 6 or 12 hours; default 6, a demo value, TODO verify with an NGO). Area totals only, no names.

## Run on its own

```
cd server/aid-delivered
npm install
npm start          # http://localhost:3013/aid
npm test           # 7 tests
```

Needs Node 22.13 or newer (built-in SQLite). "Add demo case" makes a fictional case. Each card links to the person's page (`/aid/case/:id`).

## Mount in the main server

```js
app.use(require('./aid-delivered/router')({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));
```

The router makes its own tables if missing (`aid_cases`, `aid_case_timeline`). It runs next to T24 (`server/aid`, which owns `/aid` and `/aid/review`) on the same database.

## Hooks for T12 (Allocate) and T10 / T24

T12 is built in another branch. Until it lands, the "Allocate (demo)" button sends a fictional helper. T12 should call:

| Call | Who | What it does |
|---|---|---|
| `openCase(db, { needRef?, area, person, household?, items? }, now)` | T10 check-in "I need help", T24 approved request | A need with no help yet. Idempotent on `needRef`. |
| `allocateCase(db, id, { ngo, helper, items?, actor? }, now)` | T12 Allocate | Help is on the way. Also used to send help again after "Nothing came". |

Or over HTTP: `POST /api/aid/cases/:id/allocate`.

## Endpoints

- `GET /aid/cases`: NGO and helper page. `?as=Name` sets who is acting.
- `GET /aid/case/:id`: the person's page.
- `GET /api/aid/cases` → `{ now, simulated, cases: [Case] }`
- `GET /api/aid/cases/:id` → `{ case }`
- `GET /api/aid/waiting?hours=6` → `{ no_help_s, areas: [{ area, cases, longest_wait_s }] }`
- `POST /api/aid/cases/:id/delivered` `{ actor }`: only from `allocated`.
- `POST /api/aid/cases/:id/received` `{ actor, code? }`: only from `delivered`. A wrong code is refused.
- `POST /api/aid/cases/:id/not-received` `{ actor, note? }`: from `allocated` or `delivered`.
- `POST /api/aid/cases/:id/close` `{ actor, reason }`: NGO close. Both are required.
- Demo only (`demoRoutes: true`): `POST /api/demo/aid/cases` `{ area?, person?, waitingHours?, allocate? }`.

Statuses: `open` → `allocated` → `delivered` → `received`; `not_received` after "Nothing came"; `closed` after an NGO close. 409 once a case is closed.

## Not done yet

- No sign-in. Anyone with a case ID can open the person's page. Real roles come with T1.
- Push notices for "Delivered" wait for T18.
