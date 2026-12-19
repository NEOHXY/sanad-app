# Responder map (T11)

Need help, safe and resources on one map, with a list sorted by urgency and an Assign button (UI 2.3). Built on T10 check-ins (`server/checkin`), T9 warnings (`server/warnings`) and T1 accounts. Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) "### T11".

**Advice only. Follow Bomba and APM.**

## Run

Mounted in `server/src/app.js`. `npm start`, then open `/responder`. **Demo responder** seeds two demo places and signs in as the fictional verified sender. **Public view** shows what anyone gets. Use `/checkin` in other browsers to make answers. Tests: `npm test` (`server/responder/test/responder.test.js`).

## Who sees what

- **Verified responder** (a signed-in member of a verified T1 organisation, the same rule as T10):
  - names and exact places of each person's latest answer that has a shared place
  - health only on a need their own organisation has taken ("on the case", the T2 rule): what was typed with the answer, plus the person's T2 medical ID while "attach health needs" is on. Everyone else sees `has_health_info: true|false` only.
  - resources: relief centres, supply points, and offers from "safe and can help"
- **Public** (`GET /api/responder/public`, no sign-in):
  - counts per ~1 km cell (0.01° grid; the cell's bounds, never a person's place)
  - counts under 3 show as `"fewer than 3"`
  - relief centres (public facilities) and active warnings
  - no names, no exact places, no health
- Every responder route refuses the public: 401 signed out, 403 signed in but not a verified responder. The tests call each route directly as signed out, as a plain account and as a device, and check that no name, exact place or health need comes back.

## API

- `GET /api/responder/public` → `{ advice, note, areas: [{ bounds, need_help, safe, can_help }], centres, warnings }`
- `GET /api/responder/map?warning_id=` → `{ advice, needs, safe, resources, warnings }`
  - `needs` are sorted by: done last, then urgency (`now`, `today`, `can_wait`), then waiting longest. Each has `waiting_ms` and `assigned: { org_name, status } | null`.
- `GET /api/responder/near?lat=&lng=&radius_m=5000&kind=` → `{ advice, pins }`, nearest first, each with `distance_m` (haversine, on the server). `kind`: `need_help | safe | offer | relief_centre | supply_point`. The point is not stored.
- `POST /api/responder/needs/:checkinId/assign` `{ org_id? }` → the assignment
  - If another org holds it: 409 "Assigned to {org}".
  - `/release` and `/done` work only for the org that holds it.
  - Answering again makes a new check-in id, so the old assignment no longer matches.
- `POST /api/responder/places` `{ kind: 'relief_centre'|'supply_point', name, lat, lng, area?, status?, source_name? }` → 201
  - A demo org gets the source "SANAD demo data (demo)". A real org must name its official source (which sources we may use: TODO verify).
- `POST /api/responder/places/:id/status` `{ status: 'open'|'full'|'closed' }`
- Demo only: `POST /api/demo/responder/seed` adds a relief centre and a supply point, both "(demo)".

## Notes for other tickets

- **T12 allocate** has its own `relief_centres` (id, name, area) with no place. T11 keeps lat/lng in `responder_places`; T12 can call its `addCentre({ id, name, area })` with a T11 place id.
- **Merge risk:** `server/accounts/store.js` and `server/allocate/store.js` both `CREATE TABLE IF NOT EXISTS programs` with different columns. On one database, whichever runs first wins. This must be settled before both are mounted. T11 does not call allocate's `ensureSchema` for this reason.

## Cut

- No clustering of pins, no route to the person (T21 does advisory routes on its own grid).
- No live push; the page refreshes every 15 s.
