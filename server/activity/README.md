# Activity and push (T18)

Activity lists what each person sent, gave or joined, with its status. Push covers three kinds (alerts, warnings, status changes); each kind has an off switch, and one event never notifies twice. Ticket: issue #27.

## Run on its own

```
cd server/activity
npm install
npm start          # http://localhost:3006/activity?as=aina-demo
npm test           # 9 tests (also loads ../incidents/store, so run npm install there first)
```

Fill the demo list: `curl -X POST localhost:3006/api/demo/activity/aina-demo`. Move it on (sends status pushes): `curl -X POST localhost:3006/api/demo/activity/aina-demo/advance`. See what was "pushed": `curl localhost:3006/api/demo/push-sent`. The dev server uses an in-memory sender: nothing leaves the machine.

## Mount in the S1 server

```js
app.use(require('./activity/router')({ db, sender, now: () => clock.now() }));
```

`sender` is any object with `async send({ token, platform, title, body, data })` that throws on failure. **The push service is not chosen yet** (TODO decide, see "Open questions" in docs/roles-and-flows.md). Until then, pass `require('./activity/push').memorySender()` or `null` (events are then recorded as `no_device`).

## Hooks

| Call | Who calls it | What it does |
|---|---|---|
| `store.upsert(db, item, now)` | T10, T14, T24… | Add or move an Activity item. Same status twice is one entry. |
| `store.track(db, item, now, sender, statusText)` | same | `upsert` plus one "status" push when the status moves on. |
| `incidents.pushAlert(db, incidentId, recipients, now, sender)` | S3 / S2, after `createAlert` | Push to the family contact and the mosque team. Once per person per incident, even when R2 is added later. |
| `incidents.pushCorrection(...)` | S2, after `recordLateSafe` | One "says they are safe" push per person. |
| `incidents.syncDriver(db, incidentId, { personId, lang }, now, sender)` | after any incident change | Driver's Activity item: notified → seen → responding → closed. Pushes once per new status. |
| `incidents.pushWarning(db, warning, personIds, now, sender)` | T9 | One push per person per warning. |
| `push.registerDevice / setPref / getPrefs / notify` | the app | Tokens, off switches, low-level send. |

`recipients` = `[{ personId, role: 'contact'|'mosque', lang?: 'en'|'bm' }]`.

## Rules kept

- **No double notify:** `push_events` is unique on `(person_id, event_key)`, and the row is claimed before any send. Keys: `incident:<id>:alert`, `incident:<id>:correction`, `warning:<id>`, `<ref_type>:<ref_id>:status:<status>`.
- **Off switch:** each kind is on until turned off. A switched-off event is recorded as `off` and never sent later.
- **Honest delivery:** each phone gets a `push_attempts` row. An event is `sent` only if a phone accepted it, else `failed` or `no_device`.
- **Lock-screen safe:** push text has the driver's first name and "not confirmed", but no location, accuracy or health details. Those stay in the inbox.
- **Driver status:** "seen" says "This does not mean help is on the way yet" (UI 1.6). "Someone is responding" only after a volunteer is sent.

## Endpoints

- `GET /activity?as=<person>`: the page (EN/BM switch, All / Sent / Gave / Joined, three switches).
- `GET /api/activity/:person[?kind=sent|gave|joined]` → `{ now, items: [{ id, kind, ref_type, ref_id, title, status, created_at, updated_at, history }] }`
- `GET /api/push/:person/prefs` → `{ prefs: { alert, warning, status } }`
- `PUT /api/push/:person/prefs` `{ kind, enabled: true|false }`
- `POST /api/push/:person/devices` `{ token, platform? }` · `DELETE /api/push/devices/:token`
- `GET /api/push/:person/events`: what was sent, switched off or failed.

**Until T1 (accounts), the person is named in the URL.** That is for the demo only: anyone who knows an ID can read that list. Put these routes behind sign-in before real use.

## Tables

`activity_items`, `activity_history`, `push_prefs`, `push_devices`, `push_events`, `push_attempts`. All created if missing.

## Not done here

- A real push service (FCM or other): TODO decide.
- The Flutter side: asking for notification permission and sending the token (T4/T6).
- Push from the coordinator routes is not wired in automatically; the S1 server calls the hooks above.
