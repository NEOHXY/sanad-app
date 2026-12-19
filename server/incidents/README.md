# Incidents: shared record + Contact Inbox (S5)

One incident record that the Contact Inbox (S5) and the Coordinator View (S6) both read and write (Req 9.6). Spec: final.md Appendix A, Req 1a, 7.4, 8.1, 8.2, 8.8, 9, 11.

## Run on its own (until the S1 server is up)

```
cd server/incidents
npm install
npm start          # http://localhost:3005/inbox
npm test           # 11 tests
```

Add a fictional alert: `curl -X POST localhost:3005/api/demo/incidents -H "content-type: application/json" -d "{}"` (add `"kind":"manual"` for a manual SOS). Needs Node 22.13 or newer (built-in SQLite). The map tiles need internet.

## Mount in the S1 server

```js
const incidents = require('./incidents/router');
app.use(incidents({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));
```

`db` is any SQLite handle with `prepare().run/get/all` and `exec` (better-sqlite3 or `node:sqlite`). The router creates its own tables if missing.

## Hooks for S2 / S3 / S7 (`require('./incidents/store')`)

| Call | Who calls it | What it does |
|---|---|---|
| `createAlert(db, input, now)` | S3 on R1/R2, S2 on "Get help now" and manual SOS | One alert per `(tripId, episodeKey)`. A second rule only appends its reason. Writes the template to the inbox and the mosque queue at the same time. |
| `checkBackupContacts(db, now, 300)` | S3 worker, every tick | Alerts the backup contact if nobody acknowledged in 300 s. |
| `recordLateSafe(db, tripId, now)` | S2 on "I'm safe" after an alert | Exactly one correction. |
| `recordTripEnded(db, tripId, now)` | S2 on End Trip | Timeline line only. The alert stays open. |
| `updateLastFix(db, tripId, fix, now)` | S2 on heartbeat (optional) | Moves the last known spot. Never closes the alert. |
| `setAiText(db, id, en, bm, now)` | S7 when Nebius answers | Replaces the text in the same entry. No new delivery. |

`input` = `{ tripId, episodeKey?, kind: 'auto'|'manual', reasons: [], driverName, contactName, backupName?, lastFix?: { lat, lng, accuracy_m, captured_at, address? }, context? }`. Times are epoch ms.

## Tables

- `incidents`: one row per alert. Contact fields (`contact_status`, `contact_ack_at`, `backup_notified_at`, `safety_confirmed_by`) and coordinator fields (`coord_status` = new / acknowledged / verified / assigned / resolved, `verify` JSON, `volunteer`, `resolution_note`) live on the same row.
- `incident_timeline`: `(incident_id, at, actor, role, action, detail)`. Every change from every view.
- `incident_deliveries`: `(incident_id, at, channel, recipient, kind, language_source, result)`. `channel` is `inbox` or `coordinator_queue`.

## Endpoints

- `GET /inbox`: the page.
- `GET /api/inbox/incidents` → `{ now, simulated, incidents: [Incident] }`
- `POST /api/inbox/incidents/:id/status` `{ status, actor }`. Order: `acknowledged` → `checking` → `mosque_updated`; `safe` or `assistance_required` any time after `acknowledged`. 409 if out of order or the case is closed.
- Demo only (`demoRoutes: true`): `POST /api/demo/incidents`, `POST /api/demo/tick`.

`Incident` = `{ id, trip_id, kind, label: 'auto_unconfirmed'|'driver_requested', reasons, facts: { driver_name, reasons, last_update_myt, last_fix, map_link }, last_fix: { lat, lng, accuracy_m, captured_at, address, age_s } | null, text: { en, bm, source }, contact: { name, status, ack_at }, backup: { name, notified_at }, coordinator: { status, verify, volunteer, note }, safety_confirmed_by, correction_sent_at, trip_ended_at, created_at, updated_at, timeline: [], deliveries: [] }`.

S6 adds its own coordinator routes on the same tables, and strips anything beyond id, reasons, location, timeline and status from its reads (Req 10.3).
