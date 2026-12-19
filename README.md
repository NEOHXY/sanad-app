# Sanad (سند)

A community crisis-response app for Android. Anyone can report an incident, give or volunteer, and verified NGOs run relief programs, all in one app.

Built at Conf Muslim Hack 2026, track "Community-Led Crisis Response".

## What we built today: Crash SOS

> When your phone goes silent, your community checks on you.

A driver starts a monitored trip. The phone sends a heartbeat to our server every few seconds. If something looks wrong, the **server**, not the phone, alerts the driver's family and the mosque volunteer team at the same time. So the alert can still go out after the phone stops working.

Two rules raise an alert:

- **R1, possible impact.** The phone reports a hard jolt, and nobody taps "I'm safe" within 30 seconds.
- **R2, sudden stop, then silence.** The car was going over 40 km/h, then stopped sharply, then the phone went quiet for 60 seconds.

Silence after normal driving raises **no** alert. That is the control case.

The alert never says "crash". It says what the server knows: the last place it heard from the phone, how accurate that was, and how old it is. People decide what happens next. The family checks first. The mosque team verifies, sends a volunteer and closes the case.

Today the phone is a web simulator, and all people and places are made up.

## What is live, simulated and roadmap

> **Draft.** Each row says `TODO verify` until its ticket is merged to `main` and its test passes. If a part doesn't pass, move it to Roadmap. Don't call anything live that we can't show.

| Part | Status | Ticket | Check |
|---|---|---|---|
| Server base: Express, SQLite, config, demo clock | Live | S1 | On `main` in `server/`. Joined with S2, S3, S5 and S6 on `claude/connect-s1-s2`. TODO verify: that branch merged |
| Trips, heartbeats, last location, impact event, "I'm safe", "Get help now", manual SOS, End Trip | Live | S2 | In PR #34. TODO verify: merged to `main` |
| Worker every 10 s, rules R1 and R2, one alert per incident | Live | S3 | On `main`; reads S2's trips on `claude/connect-s1-s2`, with end-to-end tests for R1, R2 and the control case. TODO verify: merged, and ★1 to ★4 pass in the simulator |
| Web driver simulator, labelled "Simulator" | Live | S4 | Built on `claude/s4-simulator-e61b0b`; 15 tests pass; opens at `/simulator/` on the joined server. TODO verify: merged to `main` |
| Contact Inbox for the family: alert, last known spot on a street map, status steps, timeline | Live | S5 | In PR #34. TODO verify: merged to `main` |
| Coordinator view for the mosque team: acknowledge, four checks, assign a volunteer, close the case | Live | S6 | TODO verify: merged, and ★5 passes |
| Alert text in English and Malay: template first, then a Nebius rewrite of the same entry; template kept if Nebius fails | Live | S7 | TODO verify: merged, and the logs hold one Nebius output and one fallback |
| Speed, jolt, sharp stop, battery and signal | **Simulated.** The simulator sends them | S4 | TODO verify: simulator shows the "Simulator" label |
| Waiting time in the demo | **Simulated.** The demo clock skips ahead, labelled "Simulated time" | S1 | TODO verify: label shows in every view |
| People, places and phone numbers | **Made up**, marked "(demo)". No real person is contacted | all | TODO verify: no real names or numbers in the data or the video |
| SOS photo and voice note, 999 script, recovery support, insurance helper, flood warning and check-in, responder map, allocation, programs, share card, giving, QR receipt, zakat, offline QR relay | **Clickable UI prototype** only: [SANAD UI v2](https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi) | none | TODO verify: link opens when logged out |
| Flutter app on the same endpoints, push alerts, SMS, Bluetooth or QR relay, arrival-time checks, real phone sensors | **Roadmap** ([backlog](docs/roles-and-flows.md)) | T-tickets | TODO verify: move here any row above that didn't pass |
| Payments, zakat collection, insurance claims, link to 999 | **Not built.** Out of scope | none | TODO verify: nothing in the demo suggests otherwise |

## The hard limit

**If the phone dies or loses signal before any abnormal reading reaches the server, no alert can be raised.**

The server only knows what reached it. Silence after normal driving looks the same as a tunnel or a flat battery, so silence alone raises nothing. The trip must also be started while the phone is online.

Other limits:

- Sanad does not detect crashes. It reports a jolt or a sharp stop, then silence. The system never confirms a crash.
- Sanad never calls 999 by itself.
- The thresholds (4 g, 20 and 40 km/h, 30 s, 60 s) are demo guesses. They have not been tested on real driving.
- We tried it only with the web simulator, not on real phones, real roads or with real users.
- The AI only rewrites the wording, from fixed facts. It never judges how bad things are. If it fails or is slow, the template stays.
- The map tiles and the address lookup come from OpenStreetMap and need internet.

## How to run it

You need Node.js 22.13 or newer.

**Everything together (S1 to S6).** One server runs the trips API, the worker with R1 and R2, the family inbox, the mosque view and the simulator. It is on branch `claude/connect-s1-s2` now, and reaches `main` once PR #34 and that branch are merged. TODO verify: both merged, and S4's simulator is in. From the repo root:

```
npm run setup
npm start
npm test
```

- http://localhost:3000. Simulator: `/simulator/`. Family inbox: `/inbox`. Mosque team: `/coordinator`. Demo clock: `/api/demo/clock`. Set `PORT` to change the port.
- Checked on 19 Dec 2026 with Node 24, on a copy of that branch with S4's simulator added: `npm test` ran 35 tests, all passing (one first run had one test file fail; it passed on every run after). All three pages open. An R1 run through the API worked: an impact with no "I'm safe", then the demo clock moved 40 s, then one alert showed in both the inbox and the mosque view, labelled unconfirmed.
- If a `server/data/sanad.db` from before the join is still there, delete it.

**Inbox and mosque view on their own (S5, S6).** A quick look without the rest:

```
cd server/incidents
npm install
npm start
```

- Family inbox: http://localhost:3005/inbox. Mosque team: http://localhost:3005/coordinator.
- Add a made-up alert from a second terminal: `curl -X POST localhost:3005/api/demo/incidents -H "content-type: application/json" -d "{}"`. In Windows PowerShell use `Invoke-RestMethod -Method Post -Uri http://localhost:3005/api/demo/incidents -ContentType application/json -Body '{}'`.
- More detail: [server/incidents/README.md](server/incidents/README.md).

**Nebius key (S7).** Copy `server/.env.example` to `server/.env`, and put the key in `NEBIUS_API_KEY` there, on the server only. `.gitignore` keeps `.env` out of git. Never commit the key. Without a key, alerts use the fixed template. TODO verify: S7 is merged and reads this file.

## Tools we used

Work in this repo started on 19 Dec 2026, at the event. We list only what we really used. A `TODO verify` line names the proof we still need. If the proof isn't there by submission, delete that tool.

- **Claude Code:** wrote the code for the trip API (S2), the web simulator (S4), the shared incident record and Contact Inbox (S5), and the Coordinator view (S6). Its branches start with `claude/`. It also drafted this README, the form answers and the video script. TODO verify: drop any part that isn't merged by submission.
- **Claude (claude.ai):** the clickable UI prototype, SANAD UI v2, is a Claude artifact. TODO verify: confirm with whoever made it.
- **[Kiro](https://kiro.dev):** we wrote the requirements first ([final.md](final.md) Appendix A). Kiro turned them into a design in `.kiro/specs/crash-sos/`, after the first code was built. TODO verify: `.kiro/` is committed on `main` (at 14:15 it was still uncommitted, with no `tasks.md`). Confirm Kiro made these files. Say "built with Kiro" only for code Kiro wrote.
- **[Nebius Token Factory](https://nebius.com/services/token-factory):** an open model rewrites each alert in English and Malay from the alert's facts only; the template stays if it fails. TODO verify: S7 is merged, and the logs hold one real Nebius output and one template fallback. Name the model.
- **[Mobbin](https://mobbin.com):** UI research for the countdown, family inbox and mosque screens. TODO verify: Mobbin links are pasted in issues #4, #5 and #6.
- **Node.js, Express, SQLite:** the server and the shared incident record.
- **HTML, JavaScript, Leaflet, OpenStreetMap:** the web pages and the street map.

The full plan, with the spec in Appendix A: [final.md](final.md). Who can do what, how each flow goes, and the backlog: [docs/roles-and-flows.md](docs/roles-and-flows.md).

## Earlier prototype

Before the event, we built a prototype of the same idea with Claude Code: [NEOHXY/sanad](https://github.com/NEOHXY/sanad). It is not part of this entry.

This repo is a fresh build. The idea and the look carry over; no code from the prototype is copied in.
