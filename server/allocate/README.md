# Allocate (T12)

Relief-centre stock against need, a suggested plan, and shortages posted to donors (UI 2.4). Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) T12. In today's video this is still the clickable prototype; this module is the backend and a plain web view for after the Crash SOS build.

## Run on its own (until the T0 server is up)

```
cd server/allocate
npm install
npm start          # http://localhost:3012/allocate and /give (fictional demo data)
npm test           # 6 tests
```

Needs Node 22.13 or newer (built-in SQLite).

## Mount in the T0 server

```js
app.use(require('./allocate/router')({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));
```

## What it does

- **Stock** per relief centre (`relief_stock`, `CHECK (qty >= 0)`).
- **Needs** from flood check-ins (`relief_needs`): area, urgency, a health-need flag, people, items asked. Only the area is kept, never the exact place or which health need.
- **Suggested plan** from clear rules, in this order: urgency, health need, number of people, time waiting. Each line shows its reasons. Items come from a centre in the same area first, then the one with most stock. What can't be met is totalled as shortages. Nothing moves until a coordinator taps Allocate.
- **Allocate**: all lines or none. Each line is `UPDATE ... SET qty = qty - ? WHERE qty >= ?`, so stock never goes below zero. The first organisation to allocate takes the need; others see "Taken by {NGO}" and get 409.
- **Post to donors**: a shortage becomes a goods row in `programs`, which shows in Give (`GET /api/give/programs`). Posting the same item again raises the goal of the same program.

## Stubs until other tickets land

| Ticket | Stub here | Swap in |
|---|---|---|
| T1 accounts | `orgs.js`: the `org` field, checked against three demo organisations | pass `orgOf(body)` to the router, reading the session |
| T10 check-in | `store.addNeed(db, {...}, now)`; demo route `POST /api/demo/allocate/checkin` | T10 calls `addNeed` on each "I need help" |
| T11 map | `store.addCentre`, `store.setStock`, `seedDemo` | T11 relief centres |
| T14 programs | `programs` table, `GET /api/give/programs` | T14 owns the table and pledges (`given_qty`) |
| T16 share card | `/share/:id` reads the numbers when opened | T16 card image and public link |

## Endpoints

- `GET /api/allocate?org=` → `{ centres, needs, plan: { lines, shortages }, programs }`
- `POST /api/allocate/needs/:id/allocate` `{ org, actor, lines?: [{ centre_id, item, qty }] }`. No lines = take the suggested lines.
- `POST /api/allocate/centres/:id/stock` `{ org, item, qty }` sets a count (0 or more).
- `POST /api/allocate/shortages` `{ org, actor, item, qty, area? }` → 201 new, 200 updated.
- `GET /api/give/programs`, `GET /api/give/programs/:id`: public, no names or needs.

Items: `food_pack`, `water`, `blanket`, `hygiene_kit`. All names are fictional and marked (demo).
