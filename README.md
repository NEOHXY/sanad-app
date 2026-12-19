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

> **Draft.** A part is **Live** only if it is mounted in `server/src/app.js` and its tests pass. Checked on `main` on 19 Dec 2026 with Node 24: `npm test` ran 139 tests (including accounts, programs and the simulator), all passing; every page below opened on one server. A row that says `TODO verify` still needs its proof. If a part stops passing, move it to Roadmap.

| Part | Status | Ticket | Check |
|---|---|---|---|
| Server base: Express, SQLite, config, demo clock | Live | S1 | On `main` in `server/`, joined with S2 to S6 |
| Trips, heartbeats, last location, impact event, "I'm safe", "Get help now", manual SOS, End Trip | Live | S2 | On `main` |
| Worker every 10 s, rules R1 and R2, one alert per incident | Live | S3 | On `main`, with end-to-end tests for R1, R2 and the control case. ★1 to ★4 passed in the simulator on 19 Dec |
| Web driver simulator, labelled "Simulator" | Live | S4 | On `main`; opens at `/simulator/` |
| Contact Inbox for the family: alert, last known spot on a street map, status steps, timeline | Live | S5 | On `main` |
| Coordinator view for the mosque team: acknowledge, four checks, assign a volunteer, close the case | Live | S6 | On `main`. ★5 passed in the simulator on 19 Dec |
| Volunteer tasks: on my way, arrived, report back, on the same incident record | Live | T7 | `/volunteer` |
| Accounts, roles and organisations; reviewer verifies an NGO | Live. **Sign-in is a demo:** name and phone, no SMS code. The reviewer switch is demo only | T1 | `/review`. Tests in `server/accounts` |
| Safety profile: trusted contacts, medical ID, consent | Live, behind the demo sign-in | T2 | `/profile` |
| Push alerts to the family and mosque team, driver help status, a script to read to the 999 operator, family call log | Live. **Push is simulated:** no push service is chosen, so a demo sender records what each phone would get and nothing leaves the machine. Sanad never calls 999: the card has a `tel:` link the person taps | T6 (with T18 Activity and push switches) | `/outreach`, `/activity` |
| Flood warnings from a verified organisation, with "Advice only. Follow Bomba and APM." | Live. Demo sender and demo data, marked "(demo)". Official sources: TODO verify | T9 | `/warnings` |
| Flood check-in: "I'm safe" or "I need help" with urgency and health needs, works offline and resends; responder map for verified responders | Live, with a demo responder | T10 | `/checkin` |
| Responder map: a verified responder sees and handles check-ins; the public, a plain account or another phone never gets a name, exact place or health | Live, with a demo responder | T11 | `/responder` |
| Programs, giving items, QR receipt from pledge to drop-off to a family | Live. **Payments are simulated** and labelled; no money moves. Who is acting comes from a demo header, not yet from T1 sign-in | T14 | `/programs`, `/receipt`, `/dropoff`. Tests in `server/programs` |
| Share card for a program, with the same figures as the app at that moment | Live | T16 | `/p/<program id>` |
| Offline SOS by QR relay: the phone shows a QR, a passer-by uploads it, the SOS ID stops duplicates | Live. "Send by SMS" only opens the phone's messages app; the server never sends SMS | T19 | `/relay.html` |
| Hazard reports: "Reported" until a verified NGO confirms or clears it | Live, on a made-up town grid, not real map coordinates | T23 | `/hazards` |
| Alert text in English and Malay: template first, then a Nebius rewrite of the same entry; template kept if Nebius fails | Live | S7 | Checked 19 Dec: INC-261219-TFVN got the template at once, then a Nebius rewrite (Qwen/Qwen3-30B-A3B-Instruct-2507) about 5 s later; INC-261219-5MHP kept the template when Nebius returned an error |
| Speed, jolt, sharp stop, battery and signal | **Simulated.** The simulator sends them | S4 | The simulator header shows the "Simulator" label, and each reading is tagged "Simulated" |
| Waiting time in the demo | **Simulated.** The demo clock skips ahead, labelled "Simulated time" | S1 | The badge appears when the demo clock is moved. Our ★ test run used real time |
| People, places and phone numbers | **Made up**, marked "(demo)". No real person is contacted | all | Demo data uses names marked "(demo)" |
| Request aid and NGO review (T24), aid delivered (T13), allocate (T12), safe routes (T21), zakat and sadaqah (T15) | **Built and tested on its own, not yet in the joined server.** Shown from the prototype in the demo | T24, T13, T12, T21, T15 | Each folder in `server/` has its own README and tests |
| SOS photo and voice note, recovery support, insurance helper, and the screens for the parts in the row above | **Clickable UI prototype** only: [SANAD UI v2](https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi) | none | TODO verify: link opens when logged out |
| Flutter app on the same endpoints, a real push service, real sign-in with an SMS code, Bluetooth relay, arrival-time checks, real phone sensors | **Roadmap** ([backlog](docs/roles-and-flows.md)) | T-tickets | |
| Real payments, zakat collection, insurance claims, an automatic call or link to 999 | **Not built.** Out of scope | none | The SOS button says it alerts the contact and mosque team, not emergency services. The 999 card only gives the person a script and a `tel:` link they tap themselves |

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

**Everything together.** One server runs the trips API, the worker with R1 and R2, and every Live page in the table above. From the repo root:

```
npm run setup
npm start
npm test
```

- Pages on http://localhost:3000 (set `PORT` to change it):
  - Crash SOS: simulator `/simulator/`, family inbox `/inbox`, mosque team `/coordinator`, volunteer `/volunteer`, help status and 999 card `/outreach?incident=<id>`, Activity `/activity?as=<person>`, offline QR relay `/relay.html`.
  - People: reviewer `/review`, safety profile `/profile`.
  - Floods: warnings `/warnings`, check-in `/checkin`, hazard reports `/hazards`.
  - Giving: programs `/programs`, receipt `/receipt`, drop-off `/dropoff`, share card `/p/<program id>`.
  - Demo clock: `/api/demo/clock`.
- Checked on `main` on 19 Dec 2026 with Node 24: `npm test` ran 139 tests, all passing. Every page above opened. Earlier, an R1 run through the API worked: an impact with no "I'm safe", then the demo clock moved 40 s, then one alert showed in both the inbox and the mosque view, labelled unconfirmed.
- If a test file fails as a whole with `Assertion failed: (env) != nullptr`, run `npm run setup` again: better-sqlite3 11 crashed at exit on Node 24, and `main` now uses 12.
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

**Nebius key (S7).** Copy `server/.env.example` to `server/.env`, and put the key in `NEBIUS_API_KEY` there, on the server only. `.gitignore` keeps `.env` out of git. Never commit the key. Without a key, alerts use the fixed template. `server/src/index.js` reads this file at start.

## Tools we used

Work in this repo started on 19 Dec 2026, at the event. We list only what we really used. A `TODO verify` line names the proof we still need. If the proof isn't there by submission, delete that tool.

- **Claude Code:** wrote the code for the trip API (S2), the web simulator (S4), the shared incident record and Contact Inbox (S5), the Coordinator view (S6), and the changes that join them to the S1 server and the S3 worker. It also wrote the modules for volunteer tasks (T7), accounts (T1), safety profile (T2), push alerts, help status and the 999 card (T6, with T18), flood warnings (T9), flood check-in (T10), responder map (T11), programs and QR receipts (T14), share cards (T16), offline QR relay (T19) and hazard reports (T23), with their tests. Its branches start with `claude/`. It also drafted this README, the form answers and the video script.
- **Claude (claude.ai):** the clickable UI prototype, SANAD UI v2, is a Claude artifact. TODO verify: confirm with whoever made it.
- **[Kiro](https://kiro.dev):** the Kiro spec for this project is **crash-sos**. We wrote the requirements first ([final.md](final.md) Appendix A, copied to [`.kiro/specs/crash-sos/requirements.md`](.kiro/specs/crash-sos/requirements.md)). Kiro turned them into a [design](.kiro/specs/crash-sos/design.md) and a [task list](.kiro/specs/crash-sos/tasks.md) after the first code was built, plus the steering docs ([product](.kiro/steering/product.md), [tech](.kiro/steering/tech.md), [structure](.kiro/steering/structure.md)). In the latest session, Kiro Web checked the spec, design, tasks and steering against the code on `main`. It ticked the tasks that are done, fixed steering text that was out of date (Node version, where tables are made, the list of modules and which are mounted), and added the test hook in Kiro's JSON format: [`.kiro/hooks/post-edit-server-test.json`](.kiro/hooks/post-edit-server-test.json), explained in [post-edit-server-test.md](.kiro/hooks/post-edit-server-test.md). The hook runs `npm --prefix server test` after the agent writes a file. Kiro did not write the app code. The other specs in [`.kiro/specs/`](.kiro/specs/) cover the modules after Crash SOS.
- **[Nebius Token Factory](https://nebius.com/services/token-factory):** an open model rewrites each alert in English and Malay from the alert's facts only; the template stays if it fails. Model: `Qwen/Qwen3-30B-A3B-Instruct-2507`. Checked on 19 Dec with one real rewrite and one template fallback. Logs: [docs/evidence/s7](docs/evidence/s7/SUMMARY.txt), made on a teammate's machine (Node 24) because better-sqlite3 failed to build on Node 26.
- **Node.js, Express, SQLite:** the server and the shared incident record.
- **HTML, JavaScript, Leaflet, OpenStreetMap:** the web pages and the street map.

The full plan, with the spec in Appendix A: [final.md](final.md). Who can do what, how each flow goes, and the backlog: [docs/roles-and-flows.md](docs/roles-and-flows.md).

## Earlier prototype

Before the event, we built a prototype of the same idea with Claude Code: [NEOHXY/sanad](https://github.com/NEOHXY/sanad). It is not part of this entry.

This repo is a fresh build. The idea and the look carry over; no code from the prototype is copied in.
