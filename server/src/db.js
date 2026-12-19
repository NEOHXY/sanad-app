'use strict';
// SQLite schema shared by S2–S7. Times are integer milliseconds from the demo clock.
// S2 writes journeys, heartbeats, impact_events, cancellations, help_requests.
// S3 (worker) writes alert_episodes and incident_timeline.
// S5/S6 read and write the same alert_episodes row (one shared record, Req 9.6).
// S5/S7 write delivery_attempts (Req 8.6).

const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS journeys (
  id                  TEXT PRIMARY KEY,
  receipt_id          TEXT NOT NULL UNIQUE,
  driver_name         TEXT NOT NULL,
  contact_id          TEXT NOT NULL,
  contact_name        TEXT NOT NULL,
  backup_contact_id   TEXT,
  backup_contact_name TEXT,
  share_with_mosque   INTEGER NOT NULL DEFAULT 0 CHECK (share_with_mosque IN (0,1)),
  mosque_team_id      TEXT,
  destination         TEXT,
  arrival_deadline    INTEGER,           -- stored only, not evaluated in this MVP (Req 1.2)
  grace_period_s      INTEGER,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  started_at          INTEGER NOT NULL,
  ended_at            INTEGER
);

CREATE TABLE IF NOT EXISTS heartbeats (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id         TEXT NOT NULL REFERENCES journeys(id),
  seq             INTEGER NOT NULL,
  captured_at     INTEGER,
  received_at     INTEGER NOT NULL,     -- server receipt time (Req 2.2)
  lat             REAL,                  -- NULL when unavailable, never substituted (Req 2.3)
  lng             REAL,
  accuracy_m      REAL,
  speed_kmh       REAL,
  heading         REAL,
  peak_g          REAL,
  battery_pct     REAL,
  signal_quality  TEXT,
  abrupt_slowdown INTEGER NOT NULL DEFAULT 0 CHECK (abrupt_slowdown IN (0,1)),
  is_live         INTEGER NOT NULL DEFAULT 1 CHECK (is_live IN (0,1)), -- 0 = stale seq, audit only (Req 2.4)
  resolved_at     INTEGER                -- set when a cancellation resolves this evidence (Req 5.3)
);
CREATE INDEX IF NOT EXISTS idx_hb_trip_live ON heartbeats(trip_id, is_live, seq);

CREATE TABLE IF NOT EXISTS impact_events (
  id          TEXT PRIMARY KEY,          -- client event id, makes retries idempotent
  trip_id     TEXT NOT NULL REFERENCES journeys(id),
  captured_at INTEGER,
  received_at INTEGER NOT NULL,
  peak_g      REAL,
  speed_kmh   REAL,
  lat         REAL,
  lng         REAL,
  accuracy_m  REAL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_impact_trip ON impact_events(trip_id, received_at);

CREATE TABLE IF NOT EXISTS cancellations (
  id              TEXT PRIMARY KEY,      -- client id, idempotent
  trip_id         TEXT NOT NULL REFERENCES journeys(id),
  impact_event_id TEXT REFERENCES impact_events(id),
  captured_at     INTEGER,
  received_at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS help_requests (
  id          TEXT PRIMARY KEY,          -- client id, idempotent
  trip_id     TEXT NOT NULL REFERENCES journeys(id),
  kind        TEXT NOT NULL CHECK (kind IN ('get_help_now','manual_sos')),
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_episodes (
  id              TEXT PRIMARY KEY,
  incident_id     TEXT NOT NULL UNIQUE,  -- e.g. INC-0419, shared across inbox, coordinator, QR relay
  trip_id         TEXT NOT NULL REFERENCES journeys(id),
  origin          TEXT NOT NULL CHECK (origin IN ('auto','driver')),  -- "Auto alert · unconfirmed" vs "Help requested by driver"
  priority        TEXT NOT NULL DEFAULT 'high',
  reasons         TEXT NOT NULL DEFAULT '[]',   -- JSON array, e.g. ["R1","R2"]
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  contact_status  TEXT,                  -- acknowledged / checking / mosque_updated
  safety_status   TEXT,                  -- safe / assistance_required (separate from ack, Req 9.3)
  verified_at     INTEGER,
  assigned_volunteer TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  resolved_at     INTEGER,
  resolution_note TEXT,
  correction_sent INTEGER NOT NULL DEFAULT 0,
  message_en      TEXT,
  message_ms      TEXT,
  message_source  TEXT CHECK (message_source IN ('template','ai'))
);
CREATE INDEX IF NOT EXISTS idx_alert_trip ON alert_episodes(trip_id, status);

CREATE TABLE IF NOT EXISTS incident_timeline (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  episode_id TEXT NOT NULL REFERENCES alert_episodes(id),
  at         INTEGER NOT NULL,
  actor      TEXT NOT NULL,              -- system / driver / contact / coordinator / volunteer
  action     TEXT NOT NULL,
  detail     TEXT
);
CREATE INDEX IF NOT EXISTS idx_timeline_ep ON incident_timeline(episode_id, at);

CREATE TABLE IF NOT EXISTS delivery_attempts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  episode_id TEXT NOT NULL REFERENCES alert_episodes(id),
  recipient  TEXT NOT NULL,              -- contact id or mosque team id
  channel    TEXT NOT NULL,              -- inbox / coordinator_queue
  kind       TEXT NOT NULL CHECK (kind IN ('initial','correction','ai_update','backup_contact')),
  source     TEXT NOT NULL CHECK (source IN ('template','ai')),
  result     TEXT NOT NULL,              -- delivered / failed
  error      TEXT,
  at         INTEGER NOT NULL,
  UNIQUE (episode_id, recipient, kind, source)   -- retries never notify twice (Req 7.3)
);
`;

const TABLES = ['journeys', 'heartbeats', 'impact_events', 'cancellations', 'help_requests',
  'alert_episodes', 'incident_timeline', 'delivery_attempts'];

function openDb(file = path.join(__dirname, '..', 'data', 'sanad.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

function listTables(db) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all().map((r) => r.name);
}

module.exports = { openDb, listTables, TABLES, SCHEMA };
