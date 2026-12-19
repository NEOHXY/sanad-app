# T19 · Offline SOS by QR relay, and SMS

With no signal, the SOS is saved on the phone and shown as a QR code. A passer-by
scans it and uploads it when they get signal. The SOS ID stops duplicates.
"Send by SMS" opens the phone's messages app with the text filled in; the person
presses send. The server never sends SMS and never calls 999.

This is not a second incident system: an upload goes through the manual SOS path
(`trips/store.help` → `incidents/store.createAlert`), so it creates the trip's
alert, or joins the trip's open one.

## Offline SOS payload (the QR text)

Compact JSON, about 120–200 bytes, so it fits a QR code at error level M.

```json
{"v":1,"k":"sos","id":"SOS-A1B2C3D4E5","t":"TRIP-1A2B3C4D","at":1797656280000,"f":[2.2741,102.2486,15,1797656275000],"n":"Hurt leg (demo)"}
```

| Key | Required | Meaning |
|-----|----------|---------|
| `v` | yes | Format version, always `1` |
| `k` | yes | Kind, always `"sos"` |
| `id` | yes | SOS ID made on the phone (`SOS-` + 10 hex). 6–40 chars of `A-Z a-z 0-9 -` |
| `t` | yes | Trip ID from the trip receipt |
| `at` | yes | When the SOS was made, epoch ms (at most 5 min in the future) |
| `f` | no | Last fix: `[lat, lng, accuracy_m, captured_at_ms]` |
| `n` | no | Short note from the driver, at most 200 chars kept |

Not signed: a QR seen by a passer-by can be copied, so the server treats it as
a request for help on a known trip, and the trip must exist.

## API

`POST /api/relay/sos`

```json
{ "payload": "<the QR text, or the same object>", "relayed_by": "passer-by (demo)" }
```

- `201 { incident_id, received_at, duplicate }`. `duplicate: true` when this SOS ID
  was already uploaded for the trip (by anyone): same incident, nothing new is made.
- `400 { error }` for a bad payload (`bad_payload`, `bad_payload_version`, `bad_sos_id`,
  `bad_trip_id`, `bad_time`, `bad_fix`, `bad_note`, `bad_json`).
- `404 { error: "trip_not_found" }` when the trip does not exist.

Timeline entries on the incident (role `relay`, actor = `relayed_by`):
`sos_arrived_by_relay` on the first upload, `relay_duplicate_ignored` on repeats.
If the payload's fix is newer than the server's last fix, it becomes the incident's
last fix (`last_fix_from_relay`).

## Page

`/relay.html`: driver side "Make QR" (works offline; the QR library
`qrcode-generator` is an npm dependency served from `/relay-assets/qrcode.js`, no CDN;
the payload is kept in `localStorage` until sent) and "Send by SMS" (`sms:` link);
passer-by side "Upload" (paste the scanned text for the demo).

## Tests

`server/test/relay.test.js`: duplicate upload → one incident, relay in the timeline,
joins a "Get help now" incident, bad payloads → 400, page and QR library served.
