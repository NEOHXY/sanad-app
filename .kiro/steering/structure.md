# Structure — SANAD repo

**Updated:** 19 December 2026

## Top-level folders

```
sanad-app/
├── .kiro/               Kiro specs, steering docs and hooks
├── docs/                Design notes (roles-and-flows.md, etc.)
├── server/              The only running code today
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
│   └── post-edit-server-test.md   Run server tests after edits under server/.
└── agents/              Reserved for future Kiro agent configs.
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
