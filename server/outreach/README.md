# Outreach: alerts outside the app, and 999 (T6)

Grows the S5 inbox so an alert reaches people with the app closed, shows the driver an honest help status, and gives the family a script for 999. Ticket: issue #15, `docs/roles-and-flows.md` "### T6". Builds on S5 (`server/incidents`) and T18 (`server/activity`); it does not copy them.

## Mounted in the S1 server

```js
app.use(require('../outreach/router')({ db, now }));
```

This also mounts the T18 routes (device tokens, off switches, Activity list), since a phone has to register its token before a push can reach it. If `server/activity/router` is ever mounted on its own, pass `withActivity: false`.

**No push service is chosen yet** (TODO decide, see "Open questions"). Without a `sender`, the router uses T18's `memorySender()`: it records what each phone would get and nothing leaves the machine. Replies say `demo_sender: true`. Plug FCM in by passing `sender` (`async send({ token, platform, title, body, data })`, throws on failure).

## Hooks (`require('../outreach/store')`)

| Call | What it does |
|---|---|
| `alertOutside(db, incidentId, { recipients, driver? }, now, sender)` | T18 `pushAlert` to each person, then one `incident_deliveries` row per person with `channel: 'push'` and the real result (`sent`, `failed`, `no_device`, `off`), and one `push_alert` timeline line. Again = no new push, no new row. |
| `helpStatus(db, incidentId, lang)` | Driver steps (UI 1.6): sent → received → contact and mosque notified → someone responding. "This does not mean help is on the way yet" until a volunteer is assigned. |
| `call999Card(db, incidentId, now, { lang, actor })` | Lines for the person to read out: who, manual or auto ("a crash has NOT been confirmed"), reasons, last known spot with accuracy and age, coordinates. Plus `tel: 'tel:999'` for the person to tap. One `call_999_card_opened` timeline line. |
| `logCall(db, incidentId, { actor, result, note }, now)` | Family call log (UI 1.8): `answered`, `no_answer`, `busy`. "She is safe" / "needs help" stay on S5 `setContactStatus`. |

`recipients` = `[{ personId, role: 'contact'|'mosque', lang?: 'en'|'bm' }]`.

## 999

SANAD never calls 999 and never sends anything to it. The server only returns text and a `tel:` link; the person taps it themself. A test reads this module's code for any call, SMS or network library and any `999` that is not the link or the script, and runs every route to check nothing sent mentions 999. Nobody calls 999 while testing.

## Endpoints

- `GET /outreach?incident=<id>`: demo page (help status, 999 card, call log, "send alert outside the app").
- `POST /api/outreach/incidents/:id/alert` `{ recipients?, driver? }` → `{ incident_id, recipients: [{ personId, role, result }], demo_sender }`. Demo people (`contact-demo`, `mosque-demo`, `driver-demo`) if left out.
- `GET /api/outreach/incidents/:id/status?lang=en|bm`
- `GET /api/outreach/incidents/:id/call-999?lang=en|bm&as=<name>`
- `GET|POST /api/outreach/incidents/:id/calls` `{ actor, result, note? }`
- `GET /api/demo/outreach/push-sent`: what the demo sender "delivered".
- From T18: `POST /api/push/:person/devices` `{ token }`, `PUT /api/push/:person/prefs`, `GET /activity?as=<person>`.

Until T1 (accounts), people are named in the URL or body. Demo only; put behind sign-in before real use.

## Tests

`node --test outreach/test/*.test.js` (8 tests; also in `npm test`).

## Not done here

- A real push service (FCM): TODO decide. So "reaches a phone with the app closed" is proven up to the sender, not on a real phone.
- Calling `alertOutside` automatically when the S3 worker creates an alert: the incident row has names, not person IDs, until T1. For now the route or the caller passes recipients.
- SMS / WhatsApp fallback: no provider configured.
- The Flutter side: notification permission and sending the token.
