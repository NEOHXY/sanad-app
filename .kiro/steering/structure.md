# Structure — SANAD repo

**Updated:** 19 December 2026

## Top-level folders

```
sanad-app/
├── .kiro/               Kiro specs, steering docs and hooks
├── docs/                Design notes (roles-and-flows.md, etc.)
├── server/              All running code: one Express app, one SQLite file
├── final.md             Team plan and hackathon spec (Appendix A = requirements.md)
└── README.md            Project overview
```

## `.kiro/`

```
.kiro/
├── specs/
│   └── crash-sos/
│       ├── requirements.md   Agreed requirements. Do not edit without team agreement.
│       ├── design.md         Architecture, components, data models, integration.
│       └── tasks.md          Numbered checkbox tasks grouped by ticket S1–S8.
├── steering/
│   ├── product.md            What SANAD is, who uses it, safety rules.
│   ├── tech.md               Stack, testing, Nebius, secrets.
│   └── structure.md          This file. Folders and what lives where.
├── hooks/
│   ├── post-edit-server-test.json   The hook, in Kiro's format: PostToolUse on write → server tests.
│   └── post-edit-server-test.md     What the hook does and why.
└── agents/
    └── sanad-default.json           Agent profile with the same test hook (older form).

Other specs (accounts-orgs, activity-push, aid-delivered, allocate, programs-giving, request-aid,
safe-routes, volunteer-tasks, zakat) sit next to crash-sos, each with requirements, design and tasks.
```

## `server/`

```
server/
├── src/
│   ├── index.js          Entry point. Loads env, starts server, worker and S7 AI rewrite.
│   ├── app.js            Express app. Mounts S2, S5, S6 and S4 routers; health, config
│   │                     and demo clock endpoints.
│   ├── db.js             Opens SQLite (WAL, FK on). Calls trips.ensureSchema() which also
│   │                     creates the incidents tables. Lists the seven tables in TABLES.
│   ├── config.js         Ten config keys with defaults and env overrides.
│   ├── clock.js          Demo clock. All code reads time through clock.now().
│   ├── worker.js         S3 worker. tick() reads S2 trip tables and raises alerts via
│   │                     the S5 incidents store. startWorker().
│   ├── rules.js          Pure rule functions. evaluate(), evaluateR1(), evaluateR2().
│   ├── aiText.js         S7 Nebius rewrite. createAiText(), validate(), factsForModel().
│   │                     Runs after template delivery; keeps template on any failure.
│   └── nebius.js         S7 Nebius client (OpenAI-compatible). createNebiusClient().
├── trips/                S2 · trips API
│   ├── router.js         Express router. POST /api/trips, heartbeats, impact, cancel,
│   │                     help, end.
│   ├── store.js          Store functions: startTrip, addHeartbeat, addImpact, cancel,
│   │                     help, endTrip, listActiveTrips, getEvidence, ensureSchema, etc.
│   ├── dev-server.js     Standalone dev entry point (S2 only, for local development).
│   ├── package.json      name: sanad-trips
│   └── README.md
├── incidents/            S5/S6 · shared incident record, Contact Inbox, Coordinator View
│   ├── router.js         S5 Contact Inbox. GET /inbox, GET/POST /api/inbox/incidents.
│   ├── coordinator.js    S6 Coordinator View. GET /coordinator,
│   │                     GET/POST /api/coordinator/incidents/:id/*.
│   ├── store.js          Shared store: createAlert, setAiText, checkBackupContacts,
│   │                     recordLateSafe, recordTripEnded, updateLastFix, ensureSchema.
│   ├── template.js       Fixed EN/BM alert template. buildFacts(), templateText().
│   ├── public/           Static assets for the inbox and coordinator pages.
│   ├── dev-server.js     Standalone dev entry point (S5/S6 only).
│   ├── package.json      name: sanad-incidents
│   └── README.md
├── simulator/            S4 · web driver simulator at /simulator/
│   ├── public/
│   │   ├── index.html    Simulator page. Header always shows "Simulator" label.
│   │   ├── logic.js      Trip state machine; calls the trips API endpoints.
│   │   ├── simulator.js  UI rendering and EN/BM i18n.
│   │   └── simulator.css
│   ├── test/             Simulator-side tests (npm test from server/simulator/).
│   ├── package.json
│   └── README.md
├── test/
│   ├── s1.test.js        Four S1 tests (config, tables, clock, server endpoints).
│   ├── flow.test.js      Eight end-to-end tests: S1 server mounts S2/S5/S6; R1, R2,
│   │                     control case; R1+R2 on one event; help + late safe; mosque
│   │                     resolve; End Trip + backup contact.
│   └── s7.test.js        Nine S7 tests: template before AI; success; no key; timeout;
│                         HTTP error; forbidden wording; manual SOS; stale update; scan.
├── public/
│   ├── index.html        Static landing page.
│   └── clock-badge.js    Demo clock label helper for the browser.
├── .env.example          Documents env vars. Never contains real values.
├── package.json          name: sanad-server, scripts: start, test.
└── data/                 Created at runtime. Contains sanad.db. Git-ignored.
```

Tables created on startup (`server/trips/store.js` → `server/incidents/store.js`):
`trips`, `trip_heartbeats`, `trip_impacts`, `trip_actions`, `incidents`, `incident_timeline`, `incident_deliveries`.

The worker (`server/src/worker.js`) reads from the `trips` module tables and writes through the `incidents` module store. `server/src/db.js` does not define its own schema; it delegates entirely to `trips.ensureSchema(db)`.

## Other modules in `server/`

Each folder has `router.js`, `store.js`, a `README.md`, a `test/` folder and, for pages, `public/`.

| Folder | Ticket | Mounted in `src/app.js` |
|---|---|---|
| `outreach/` | T6 (with T18 push routes): push outside the app, 999 script card | yes |
| `profile/` | T2: trusted contacts, medical ID, consent | yes |
| `accounts/` | T1: sign-in, organisations, verification | yes |
| `warnings/` | T9: flood warnings | yes |
| `checkin/` | T10: flood check-in, family board | yes |
| `responder/` | T11: responder map | yes |
| `hazards/` | T23: hazard reports | yes |
| `programs/` | T14: programs, pledges, QR receipts | yes |
| `share/` | T16: share cards at `/p/<id>` | yes |
| `relay/` | T19: offline SOS by QR | yes |
| `incidents/volunteer.js`, `incidents/roles.js` | T7: volunteer tasks (roles.js is a demo list of volunteers) | yes |
| `activity/` | T18: Activity list and push switches | no, runs on its own |
| `aid/` | T24: request aid, NGO review | no, runs on its own |
| `aid-delivered/` | T13: delivered, received | no, runs on its own |
| `allocate/` | T12: stock against need | no, runs on its own |
| `saferoute/` | T21: official centres, safe routes | no, runs on its own |
| `zakat/` | T15: Zakat and Sadaqah links | no, runs on its own |

A module that is not mounted has its own `dev-server.js` and README, and its own tests are not part of `npm test`. The one exception is `server/test/aid-together.test.js`, which runs `aid/` and `aid-delivered/` on one database. The `programs` table name is used by both `programs/` and `allocate/`, so `allocate/` cannot share a database with `programs/` until that is resolved.

## What lives where — quick reference

| Thing | Where |
|---|---|
| Agreed requirements | `.kiro/specs/crash-sos/requirements.md` |
| Architecture and data models | `.kiro/specs/crash-sos/design.md` |
| Numbered tasks and tick-off status | `.kiro/specs/crash-sos/tasks.md` |
| Product safety rules | `.kiro/steering/product.md` |
| Stack and coding rules | `.kiro/steering/tech.md` |
| Repo layout | `.kiro/steering/structure.md` (this file) |
| Post-edit test hook | `.kiro/hooks/post-edit-server-test.md` |
| Team plan and ticket descriptions | `final.md` |
| Role and flow design notes | `docs/roles-and-flows.md` |
| Running server | `server/` |
| Env vars (git-ignored) | `server/.env` |
| Env var documentation | `server/.env.example` |
