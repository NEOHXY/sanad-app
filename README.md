# Sanad (سند)

**When your phone goes silent, your community checks on you.**

A community crisis-response app for Malaysia. Anyone can report an incident, give or volunteer, and mosques and verified NGOs run the response.

Built at Conf Muslim Hack 2026, track "Community-Led Crisis Response".

## What we built today: Crash SOS

A driver starts a monitored trip. The phone sends a heartbeat to our server every few seconds. If something looks wrong, the **server** (not the phone) alerts the driver's family and the mosque volunteer team at the same time. So the alert still goes out if the phone is smashed or switched off.

Two rules raise an alert:

- **R1, possible impact.** The phone reports a hard jolt, and the driver doesn't tap "I'm safe" within 30 seconds.
- **R2, abnormal motion, then silence.** The driver was going fast, then stopped sharply, then the phone went quiet for 60 seconds.

Going quiet after normal driving raises **no** alert. That is the control case.

The alert never says "crash". It says what the server knows: the last place it heard from the phone, how accurate that fix was, and how old it is. A person decides what happens next: the family checks, then the mosque team verifies, sends a volunteer and closes the case.

## What is live, what is simulated, what is roadmap

> TODO before the repo goes public: tick each "Live" row only after its test in [docs/submission/demo-tests.md](docs/submission/demo-tests.md) passes. Move anything that didn't make it to "Roadmap".

| Part | Status | Where |
|---|---|---|
| Server: trips, heartbeats, impact event, worker every 10 s, rules R1 and R2, one alert per incident, demo clock | Live | `server/` (S1 to S3) |
| Web driver simulator (speed, impact, sharp stop, battery, signal, "close app", End trip) | Live, labelled "Simulator" | `server/` (S4) |
| Contact Inbox for the family: alert, last known spot on a street map, status steps, timeline | Live | `server/incidents/` (S5) |
| Coordinator view for the mosque team: acknowledge, four checks, assign a volunteer, close the case | Live | `server/incidents/` (S6) |
| Alert text in English and Malay: fixed template first, then a Nebius rewrite of the same entry; template stays if Nebius fails | Live | S7 |
| Sensor readings, speed, time | **Simulated.** The simulator sends them; times can run on a "Simulated time" clock | |
| People, places and phone numbers | **Made up.** No real person is contacted | |
| SOS photo and voice note, recovery support, insurance helper, flood warning and check-in, responder map, allocation, programs, share cards, giving with QR receipts, zakat | **Clickable UI prototype** only ([SANAD UI v2](https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi)) | |
| Flutter driver app on the same endpoints, push alerts, SMS, offline SOS by QR, accounts and roles, real phone sensors | **Roadmap** | [docs/roles-and-flows.md](docs/roles-and-flows.md) |
| Payments, zakat collection, insurance claims, linking to 999 | **Not built.** Out of scope | |

## The hard limit

**If the phone dies or loses signal before any abnormal reading reaches the server, Sanad sends no alert.** Silence after normal driving looks the same as a tunnel or a flat battery, so the rules don't alert on silence alone. The trip must also be started while online.

Other limits:

- Sanad does not detect crashes. It reports a jolt or a sharp stop, then silence. A crash is never confirmed by the system.
- Sanad never calls 999 by itself. It gives a one-tap call and a script to read to the operator.
- The thresholds (4 g, 20 and 40 km/h, 30 s, 60 s) are demo guesses. They have not been tested on real driving.
- Nebius only rewrites the wording, from fixed facts. It never judges how bad it is. If it fails or is slow, the template stays.
- Tried only with the web simulator, not on real phones, real roads or with real users.
- The map tiles come from OpenStreetMap and need internet.

## Run it

Needs Node.js 22.13 or newer.

```
cd server
npm install
npm start
npm test
```

TODO: fill in the server port and the page links once S1 to S4 are merged. The inbox and coordinator pages run on their own as shown in [server/incidents/README.md](server/incidents/README.md) (`/inbox`, `/coordinator`).

**Nebius key.** Set it as an environment variable on the server (TODO: name the variable from S7). It is never sent to the browser and is not in this repo. Without a key, the template text is used.

## How we built it

Work in this repo started on 19 Dec 2026, at the event.

- **[Kiro](https://kiro.dev):** Crash SOS started as a Kiro spec (requirements, design, tasks) in `.kiro/specs/crash-sos/`. TODO: check the folder is committed.
- **[Nebius Token Factory](https://nebius.com/services/token-factory):** an open model rewrites each alert in English and Malay from the alert's facts only. The key stays on the server.
- **Node.js, Express, SQLite, HTML and JavaScript:** the server, the worker, the simulator and the two web views.
- **[Mobbin](https://mobbin.com):** UI research for the SOS, countdown and map screens. TODO: keep this line only if we used it.

The full plan, with the spec in Appendix A: [final.md](final.md). Who can do what, and the backlog: [docs/roles-and-flows.md](docs/roles-and-flows.md).

## Privacy

- All demo data is made up.
- The exact place shows only to the trip's contact and the mosque team on the case. The coordinator view shows no names, no medical info and no alert text, only the case, the reasons, the last known spot and the timeline.
- Nebius gets the alert's facts: the driver's demo name, the reasons, the time, the accuracy and the age of the fix. TODO verify against S7.

## Earlier prototype

Before the event, we built an offline prototype of the same idea with Claude Code: [NEOHXY/sanad](https://github.com/NEOHXY/sanad). It is not part of this entry. This repo is a fresh build; the idea and the look carry over, and no code is copied in.

## Licence

Not chosen yet.
