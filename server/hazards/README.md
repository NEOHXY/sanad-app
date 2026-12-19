# Hazard reports (T23)

Road flooded, bridge closed, landslide. Each shows **"Reported"** until a member of a **verified NGO** confirms it (**"Confirmed by {NGO}"**) or marks it cleared. Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) T23, issue #32.

Page: `GET /hazards` (EN/BM, Leaflet). Demo data is fictional and marked "(demo)".

## How it fits

- **No second hazard table.** Reports go into T21's `sr_hazards` (`server/saferoute/store.js`). Safe routes already close streets only for `confirmed` hazards, so a T23 report changes a route only once a verified NGO confirms it.
- **Who.** Sign-in and orgs are T1 (`server/accounts`). Reporting needs `Authorization: Bearer <token>`. Confirm and clear need `org_id` of an org the user belongs to, with `kind = ngo` and `status = verified`. A plain user, an unverified NGO, a verified mosque group, or someone outside the NGO gets 403.
- **Place.** Metres on T21's fictional town grid (`x` east, `y` south), drawn with Leaflet's simple CRS, not OSM tiles. Real map coordinates wait for the map decision (T11).
- **Duplicates.** A report of the same type within 100 m of an open hazard is merged into it (`reports` + 1, `merged: true`, HTTP 200). A different type within 150 m is kept and flagged in `near`.

Table `hz_reports (hazard_id, type, user_id, reports, demo, created_at)` keeps who reported it and the merged count.

## Mount

```js
app.use(require('../hazards/router')({ db, now, simulated }));   // seeds 3 demo hazards if sr_hazards is empty
```

The T1 accounts router (mounted in `server/src/app.js` with `demoRoutes: true`) gives `/api/auth/signin`, `/api/me` and the (demo) reviewer screen at `/review` to verify an NGO.

## Endpoints

- `GET /api/hazards` → `{ town, types, hazards: [{ id, type, status, label: { en, bm }, x, y, r, note, reported_by, confirmed_by, reports, near, demo }] }`
- `POST /api/hazards` `{ type: road_flooded|bridge_closed|landslide, x, y, note? }` (signed in) → `{ hazard, merged }`
- `POST /api/hazards/:id/confirm` `{ org_id }`: verified NGO member only
- `POST /api/hazards/:id/clear` `{ org_id }`: verified NGO member only

## Tests

`node --test hazards/test/*.test.js` (5 tests): sign-in gate, who may confirm, confirmed-only routing, merge/flag, demo seed.

## Not done

- No photo upload.
- Bridge closed is a 30 m circle, not a named bridge.
- T21's own `POST /api/saferoute/hazards/:id/confirm` still takes the T21 demo org stub; it should switch to this T1 check when saferoute is mounted.
