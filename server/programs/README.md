# Programs, giving and QR receipts (T14)

Fundraising, volunteering and charity programs; giving items or cash; and a QR receipt that follows the gift from pledge to drop-off to a family. UI 2.8, 2.10, 2.11. Spec: `.kiro/specs/programs-giving/requirements.md`.

**Payments and receipts are simulated and labelled.** No real money moves.

## Run on its own (until the T0 server is up)

```
cd server/programs
npm install
npm start          # http://localhost:3014/programs
npm test           # 10 tests
```

Needs Node 22.13 or newer (built-in SQLite). Then:

1. `/programs`: tap **Add demo programs**, pick a program, **Give**, pick an item, slide up to "still needed", **Pledge**. Open `/programs` on a second phone or tab: its bar moves at once.
2. The receipt page shows the QR and the pledge ID.
3. `/dropoff`: pick **Kasih Relief (demo) · member**, scan the QR (Chrome on Android) or paste the code, **Check**. The receipt now says received. Then **Mark given to a family**.

## Mount in the T0 server

```js
const programs = require('./programs/router');
app.use(programs({ db, now: () => clock.now(), getActor: req => accounts.actor(req) }));
```

`db` is any SQLite handle with `prepare().run/get/all` and `exec`. The router makes its own tables.

## Hook for T1 (accounts, roles and organisations)

Until T1 lands, `access.js` reads a demo actor from the `x-demo-actor` header (`kasih-admin`, `kasih-member`, `surau-admin`, `rimbun-admin`, `public`). T1 passes its own `getActor(req)` that returns:

```
{ id, name, orgs: [{ id, name, type: 'ngo'|'mosque'|'community', role: 'admin'|'member', verified }] }
```

or `null` if not signed in. Nothing else changes.

Once T1's `server/accounts` is on the same db, use the adapter in `access.js`:

```js
app.use(programs({ db, getActor: access.fromAccounts(db, require('./accounts/store')) }));
```

It reads T1's `Authorization: Bearer <token>` and its `me()` orgs. Refusal codes match T1: `not_member`, `not_admin`, `org_not_verified`.

**Merge note:** T1 also made a minimal `programs` table and `/api/orgs/:id/programs`. T14 keeps its own table, `giving_programs`, so the two don't clash on one db. When both are merged, T1's minimal program routes can go and "Post as {NGO}" can call `POST /api/programs` here.

The rules in `access.js` run on the server:

- A program that takes cash needs a **verified** organisation and an **admin** of it.
- Goods drives, volunteer calls and events need any member, so community groups can run them.
- Only the program's own organisation can scan at drop-off or mark a gift given.
- Giving and receipts need no sign-in.

## Hook for T16 (share cards)

`GET /api/programs/:id/card` gives what each card needs, read from the server at that moment:

- fundraising: `goal_sen`, `raised_sen`, `progress`, `items`, `photo_url`, `organiser`
- volunteering: `place`, `starts_at`, `ends_at`, `volunteers_needed`, `volunteers_joined`
- charity: `place`, `starts_at`, `ends_at`, `theme`, `details`

## Endpoints

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/programs?kind=` | anyone | List with totals |
| GET | `/api/programs/stream` | anyone | Server-Sent Events: `program` event with new totals on every change |
| GET | `/api/programs/:id` | anyone | One program |
| GET | `/api/programs/:id/card` | anyone | Share card data (T16) |
| POST | `/api/programs` | org member | `{ org_id, kind, title, summary?, purpose?, place?, starts_at?, ends_at?, photo_url?, goal_rm?, items?: [{key, needed, unit}], volunteers_needed?, theme?, details? }` |
| POST | `/api/programs/:id/pledges` | anyone | `{ kind: 'item', item_key, qty }` or `{ kind: 'cash', amount_rm }`, `giver_name?`. 409 with `still_needed` if too many. Returns the receipt, its token and `receipt_url` |
| POST | `/api/programs/:id/join` | anyone | Volunteer sign-up, once per person, up to the number needed |
| GET | `/api/receipts/:id?t=` | giver | The receipt. Needs the token |
| GET | `/api/receipts/:id/qr.svg?t=` | giver | The QR image |
| POST | `/api/dropoff/scan` | program's org | `{ code }`. Pledged → received. A second scan changes nothing |
| POST | `/api/dropoff/pledges/:id/given` | program's org | `{ note? }`. Received → given. No family names kept |
| GET | `/api/dropoff/programs/:id/pledges` | program's org | All pledges for the desk |
| POST | `/api/demo/programs/seed` | demo only | Three fictional programs |

Items: `rice`, `oil`, `blanket`, `hygiene_kit`, `water`. Money is stored in whole sen.

## How the numbers work

- Totals are sums over `pledges`. No total is stored or typed in.
- "Still needed" = needed − pledged. The check runs inside a write transaction, so two phones can't both take the last few.
- Cash is a demo payment: marked received at once, by "Simulated payment".
- The QR holds `SANAD1:<pledge ID>:<token>`. The token is random, so a guessed pledge ID can't be scanned or viewed.

## Tables

`giving_programs`, `program_items`, `pledges`, `pledge_events` (timeline), `program_signups`.

## Not here yet

- Program updates and **Report this program** (Trust section of docs/roles-and-flows.md).
- Real sign-in (T1) and the share image itself (T16).
