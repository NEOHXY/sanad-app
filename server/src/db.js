'use strict';
// SQLite database shared by S2–S7. Times are integer milliseconds from the demo clock.
// Each module creates its own tables:
//   server/trips      (S2) trips, trip_heartbeats, trip_impacts, trip_actions
//   server/incidents  (S5/S6) incidents, incident_timeline, incident_deliveries
// The worker (S3) reads the trip tables and writes alerts through the incidents store,
// so the Contact Inbox and the Coordinator View read the same record (Req 9.6).
// Table details: server/trips/README.md and server/incidents/README.md.

const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const trips = require('../trips/store');

const TABLES = ['trips', 'trip_heartbeats', 'trip_impacts', 'trip_actions',
  'incidents', 'incident_timeline', 'incident_deliveries'];

// A database file made by the first S1 schema has an incident_timeline table
// with other columns. Stop with a clear message instead of failing later.
function checkOldSchema(db, file) {
  const cols = db.prepare("SELECT name FROM pragma_table_info('incident_timeline')").all().map((r) => r.name);
  if (cols.length && !cols.includes('incident_id')) {
    throw new Error(`${file} was made with the old schema. Delete it (demo data only) and start again.`);
  }
}

function openDb(file = path.join(__dirname, '..', 'data', 'sanad.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  checkOldSchema(db, file);
  trips.ensureSchema(db);   // also creates the incidents tables
  return db;
}

function listTables(db) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all().map((r) => r.name);
}

module.exports = { openDb, listTables, TABLES };
