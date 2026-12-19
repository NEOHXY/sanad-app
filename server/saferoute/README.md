# Safe routes (T21)

Official relief-centre lists and risk areas, and a route that avoids confirmed hazards. Every answer says **"Advice only. Follow the authorities."** Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) T21. Not in today's Crash SOS video; this is the backend and a plain web view for later.

## Run on its own (until the T0 server is up)

```
cd server/saferoute
npm install
npm start          # http://localhost:3021/saferoute (fictional town and demo data)
npm test           # 12 tests
```

Needs Node 22.13 or newer (built-in SQLite).

## Mount in the T0 server

```js
app.use(require('./saferoute/router')({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));
```

## What it does

- **Official centre list.** Only an authority can post it. Each centre shows its source, when the source was checked, and open, full or closed. Verified organisations can set a centre open, full or closed.
- **Risk areas.** Flood zone, road closed, landslide. Anyone can report one; it shows "Reported" until a verified organisation confirms it. An authority's report is confirmed at once. Hazards end at their end time or when a verified organisation clears them.
- **Route.** Tap your place; the route goes by street to the nearest open centre, or to the one you pick.
  - A confirmed hazard closes every street it touches (circle radius + 20 m), or the one closed road.
  - A reported hazard does not close streets. If the route passes one, it says "Reported on this route, not confirmed".
  - The answer says what the route goes around, and the shortest street distance with nothing closed.
  - If no path avoids the confirmed hazards, there is no route. It never draws one through.
  - If your place is inside a risk area, it says so.
- **Privacy.** The start point is used for that one answer and never stored.

## Limits (say these out loud)

- The town is fictional: a 1 km street grid, no real map. Real tiles and address lookup wait for the map decision (open question in the spec).
- No real official source yet. Which sources we may use is TODO verify. All demo names end in "(demo)".
- The route knows only what has been reported. No water depth, no traffic, no travel time.

## Stubs until other tickets land

| Ticket | Stub here | Swap in |
|---|---|---|
| T1 accounts | `orgs.js`: the `org` field, checked against four demo organisations (one authority) | pass `orgOf(body)` to the router, reading the session |
| T9 warnings | `reportHazard` with an authority org | T9 calls it with the warning's risk map |
| T11 map | the fictional grid in `town.js` | real map nodes and centres |
| T20 signatures | `sources` show who posted, not a signature | T20 signs the official list |
| T23 hazard reports | `POST /api/saferoute/hazards` with no org | T23 owns reports and confirms |

## Endpoints

- `GET /api/saferoute/map` → `{ advice, town, centres, hazards, sources, data_as_of }`
- `GET /api/saferoute/route?x=&y=&to=` → `{ advice, start: { in_hazard }, route: { centre_id, points, length_m, shortest_m, avoided, reported_on_route } | null, reason? }`. `reason` is `no_safe_route` or `no_open_centre`.
- `POST /api/saferoute/hazards` `{ org?, kind, shape: 'circle', x, y, r }` or `{ org?, kind, shape: 'road', a, b }`, optional `ends_at`, `note`
- `POST /api/saferoute/hazards/:id/confirm` `{ org }`, `POST /api/saferoute/hazards/:id/clear` `{ org }`: verified only
- `POST /api/saferoute/centres/:id/status` `{ org, status }`: verified only
- `POST /api/saferoute/official/centres` `{ org, centres: [{ id?, name, area, node, status? }], source_name?, source_url? }`: authority only; replaces that authority's list
