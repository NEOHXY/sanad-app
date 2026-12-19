# Flood warnings (T9)

A verified organisation (or the fictional demo sender) warns an area. Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) "### T9", issue #18.

**Advice only. Follow Bomba and APM.** Every warning carries this text (EN and BM) in `advice`.

## Run

Mounted in `server/src/app.js`, so `npm start` at the repo root, then open `http://localhost:<port>/warnings`. Tests: `npm test` at the repo root (`server/warnings/test/warnings.test.js`).

## Rules

- **Who may post:** a signed-in admin of a **verified** organisation (T1, `server/accounts`). Signed out → 401; not a member, a plain member, or an unverified org → 403 (`not_member`, `not_admin`, `org_not_verified`). The check is `store.canPublish`.
- **Area:** a circle `{ lat, lng, radius_m }` (up to 50 km). A phone outside it never gets the warning.
- **Ends by itself** at `ends_at` (demo clock); at most 72 hours (demo cap). An admin of the posting org can end it early.
- **Signed by the sender:** `signed_by` names the org; `signature.digest` is a SHA-256 of the content, so `store.verify(db, id)` can tell if a stored warning was changed. T20 replaces this with a real signature.
- **Source:** a sender whose name has "(demo)" gets the source `SANAD demo data (demo)`. Any other sender must name its official source (`source_name`, optional `https://` `source_url`). Which official sources we may use is **TODO verify**. None are listed here, and no figures are made up.
- **Levels** `watch | warning | danger` are SANAD's own labels, not an official scale.
- Closed roads and advisory routes are lines of `[lat, lng]` points. They are advice only.

## API for T10 (flood check-in) and the app

Reading never needs sign-in.

- `GET /api/warnings` → `{ advice, now, warnings: [Warning] }`: every warning in force now, newest first.
- `GET /api/warnings/at?lat=&lng=` → `{ advice, now, warnings: [Warning] }`: warnings in force whose area covers the point, most severe first. The point is not stored. Bad lat/lng → 400.
- `GET /api/warnings/:id` → `Warning` (also after it ended; see `active`).

In-process (same db): `require('../warnings/store')`, then `listActive(db, now)` and `activeAt(db, lat, lng, now)`, which return the same shapes.

```
Warning = {
  id, type: 'flood', level: 'watch'|'warning'|'danger', title, message,
  area: { shape: 'circle', lat, lng, radius_m },
  closed_roads: [{ name, points: [[lat, lng], ...] }],
  routes:       [{ name, points: [[lat, lng], ...] }],
  advice: { en, bm }, source: { name, url }, demo,
  signed_by: { org_id, org_name }, signature: { alg, digest },
  starts_at, ends_at, ended_early, active
}
```

## Posting

- `POST /api/warnings` (Bearer token from T1 `/api/auth/signin`) `{ org_id, level, title, message?, area: { lat, lng, radius_m }, ends_at, starts_at?, closed_roads?, routes?, source_name?, source_url? }` → 201 `Warning`
- `POST /api/warnings/:id/end` (admin of that org) → `Warning`
- Demo only (`demoRoutes: true`): `POST /api/demo/warnings` posts the same body as the fictional verified sender "Flood Watch Kampung Sungai (demo)", which is set up through T1's own apply-and-review flow. `POST /api/demo/warnings/seed` adds one demo warning.

## Page

`/warnings`: EN/BM, Leaflet + OpenStreetMap tiles. Shows the warnings in force with their area, closed roads (red dashes) and advisory routes (green). Tap the map to check whether a place is covered. A form posts as the demo sender.

## Cut / later

- **Push to saved areas:** not built. The app polls `GET /api/warnings/at` with the user's saved area and shows the banner. Push waits on the app's notification setup.
- Areas are circles only (no polygons).
- No link yet to T21 safe routes (`server/saferoute`). Its risk areas use a fictional grid in metres, not lat/lng.
- No real official source; no real signature (T20).
