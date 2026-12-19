// S2: trips, heartbeats and impact events. Spec: final.md Appendix A, Req 1, 2, 3, 5.3, 7.4, 11.
//
// Works with any SQLite handle that has the prepare().run/get/all API:
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// Every write stores the server receipt time (now()). The client's own time is
// kept as captured_at. The S3 worker reads listActiveTrips() and getEvidence().

const crypto = require('crypto');
const incidents = require('../incidents/store');

const DEFAULT_CONFIG = Object.freeze({
  heartbeat_interval_s: 5,
  cancel_window_s: 30,
  impact_g_threshold: 4.0,
  impact_min_speed_kmh: 20,
});

const SIGNALS = new Set(['good', 'weak', 'none']);

function ensureSchema(db) {
  incidents.ensureSchema(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('active','ended')),
      driver_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      backup_name TEXT,
      consent_mosque INTEGER NOT NULL,
      destination TEXT,
      arrival_deadline INTEGER,
      grace_min INTEGER,
      config TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      last_seq INTEGER,
      last_received_at INTEGER,
      fix_lat REAL,
      fix_lng REAL,
      fix_accuracy_m REAL,
      fix_captured_at INTEGER,
      fix_received_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS trip_heartbeats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      captured_at INTEGER,
      received_at INTEGER NOT NULL,
      lat REAL,
      lng REAL,
      accuracy_m REAL,
      speed_kmh REAL,
      heading REAL,
      peak_g REAL,
      battery_pct REAL,
      signal TEXT,
      abrupt_slowdown INTEGER,
      live INTEGER NOT NULL,
      resolved_at INTEGER,
      resolved_by TEXT
    );
    CREATE INDEX IF NOT EXISTS trip_heartbeats_trip ON trip_heartbeats (trip_id, live, seq);
    CREATE TABLE IF NOT EXISTS trip_impacts (
      trip_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      captured_at INTEGER,
      received_at INTEGER NOT NULL,
      peak_g REAL,
      speed_kmh REAL,
      lat REAL,
      lng REAL,
      accuracy_m REAL,
      cancel_deadline INTEGER NOT NULL,
      resolved_at INTEGER,
      resolved_by TEXT,
      PRIMARY KEY (trip_id, event_id)
    );
    CREATE TABLE IF NOT EXISTS trip_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('cancel','help','end')),
      request_id TEXT NOT NULL,
      captured_at INTEGER,
      received_at INTEGER NOT NULL,
      detail TEXT,
      response TEXT NOT NULL,
      UNIQUE (trip_id, kind, request_id)
    );
  `);
}

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

// ---- input checks: a missing reading stays null, a wrong type is a 400 ----

function num(v, name) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  throw httpError(400, 'bad_' + name);
}
function int(v, name) {
  const n = num(v, name);
  if (n !== null && !Number.isInteger(n)) throw httpError(400, 'bad_' + name);
  return n;
}
function text(v, name, max = 200) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') throw httpError(400, 'bad_' + name);
  return v.trim().slice(0, max) || null;
}
function required(v, name, max) {
  const s = text(v, name, max);
  if (!s) throw httpError(400, 'missing_' + name);
  return s;
}
function bool(v, name) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v;
  throw httpError(400, 'bad_' + name);
}
function validFix(lat, lng) {
  return lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}
function ageS(now, capturedAt) {
  return capturedAt == null ? null : Math.max(0, Math.round((now - capturedAt) / 1000));
}

// ---- trips ----

function newTripId() { return 'TRIP-' + crypto.randomBytes(4).toString('hex').toUpperCase(); }

function tripRow(db, tripId) {
  const row = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId);
  if (!row) throw httpError(404, 'trip_not_found');
  return row;
}

function receipt(row) {
  return { trip_id: row.id, status: 'active', receipt_at: row.started_at, config: JSON.parse(row.config) };
}

/** POST /api/trips. Idempotent by request_id. Arrival fields are stored, never evaluated (Req 1.2). */
function startTrip(db, body, now, config = DEFAULT_CONFIG) {
  const requestId = required(body.request_id, 'request_id');
  const old = db.prepare('SELECT * FROM trips WHERE request_id = ?').get(requestId);
  if (old) return { receipt: receipt(old), created: false };

  const driver = required(body.driver_name, 'driver_name', 100);
  const contact = required(body.contact_name, 'contact_name', 100);
  const backup = text(body.backup_name, 'backup_name', 100);
  const consent = bool(body.consent_mosque, 'consent_mosque');
  if (consent === null) throw httpError(400, 'missing_consent_mosque');
  const destination = text(body.destination, 'destination');
  const deadline = int(body.arrival_deadline, 'arrival_deadline');
  const grace = num(body.grace_min, 'grace_min');

  const id = newTripId();
  db.prepare(`INSERT INTO trips (id, request_id, status, driver_name, contact_name, backup_name, consent_mosque,
              destination, arrival_deadline, grace_min, config, started_at)
              VALUES (?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, requestId, driver, contact, backup, consent ? 1 : 0, destination, deadline, grace,
      JSON.stringify({ ...config }), now);
  return { receipt: receipt(tripRow(db, id)), created: true };
}

function lastFix(row, now) {
  if (row.fix_lat === null || row.fix_lat === undefined) return null;
  return {
    lat: row.fix_lat,
    lng: row.fix_lng,
    accuracy_m: row.fix_accuracy_m,
    captured_at: row.fix_captured_at,
    received_at: row.fix_received_at,
    age_s: ageS(now, row.fix_captured_at),
  };
}

function openIncidentId(db, tripId) {
  const row = db.prepare(`SELECT id FROM incidents WHERE trip_id = ? AND coord_status != 'resolved'
                          ORDER BY created_at DESC LIMIT 1`).get(tripId);
  return row ? row.id : null;
}

/** GET /api/trips/:id */
function getTrip(db, tripId, now) {
  const row = tripRow(db, tripId);
  return {
    trip_id: row.id,
    status: row.status,
    driver_name: row.driver_name,
    contact_name: row.contact_name,
    backup_name: row.backup_name,
    consent_mosque: !!row.consent_mosque,
    started_at: row.started_at,
    ended_at: row.ended_at,
    last_seq: row.last_seq,
    last_received_at: row.last_received_at,
    last_fix: lastFix(row, now),
    open_incident_id: openIncidentId(db, tripId),
  };
}

/** GET /api/trips/:id/last-fix (Req 2.5). */
function getLastFix(db, tripId, now) {
  const fix = lastFix(tripRow(db, tripId), now);
  if (!fix) throw httpError(404, 'no_fix');
  return fix;
}

// ---- heartbeats (Req 2) ----

/** POST /api/trips/:id/heartbeats. Old or repeated seq is kept for audit only (Req 2.4). */
function addHeartbeat(db, tripId, body, now) {
  const trip = tripRow(db, tripId);
  if (trip.status === 'ended') throw httpError(409, 'trip_ended');

  const seq = int(body.seq, 'seq');
  if (seq === null) throw httpError(400, 'missing_seq');
  const signal = body.signal === undefined ? null : body.signal;
  if (signal !== null && !SIGNALS.has(signal)) throw httpError(400, 'bad_signal');
  const hb = {
    captured_at: int(body.captured_at, 'captured_at'),
    lat: num(body.lat, 'lat'),
    lng: num(body.lng, 'lng'),
    accuracy_m: num(body.accuracy_m, 'accuracy_m'),
    speed_kmh: num(body.speed_kmh, 'speed_kmh'),
    heading: num(body.heading, 'heading'),
    peak_g: num(body.peak_g, 'peak_g'),
    battery_pct: num(body.battery_pct, 'battery_pct'),
    signal,
    abrupt_slowdown: bool(body.abrupt_slowdown, 'abrupt_slowdown'),
  };

  const live = trip.last_seq === null || seq > trip.last_seq;
  db.prepare(`INSERT INTO trip_heartbeats (trip_id, seq, captured_at, received_at, lat, lng, accuracy_m, speed_kmh,
              heading, peak_g, battery_pct, signal, abrupt_slowdown, live)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(tripId, seq, hb.captured_at, now, hb.lat, hb.lng, hb.accuracy_m, hb.speed_kmh, hb.heading, hb.peak_g,
      hb.battery_pct, hb.signal, hb.abrupt_slowdown === null ? null : (hb.abrupt_slowdown ? 1 : 0), live ? 1 : 0);

  if (live) {
    db.prepare('UPDATE trips SET last_seq = ?, last_received_at = ? WHERE id = ?').run(seq, now, tripId);
    if (validFix(hb.lat, hb.lng)) {
      db.prepare(`UPDATE trips SET fix_lat = ?, fix_lng = ?, fix_accuracy_m = ?, fix_captured_at = ?, fix_received_at = ?
                  WHERE id = ?`).run(hb.lat, hb.lng, hb.accuracy_m, hb.captured_at, now, tripId);
      // A later spot moves the map on an open alert. It never closes it (Req 9.5).
      if (openIncidentId(db, tripId)) {
        incidents.updateLastFix(db, tripId,
          { lat: hb.lat, lng: hb.lng, accuracy_m: hb.accuracy_m, captured_at: hb.captured_at }, now);
      }
    }
  }
  return { received_at: now, seq, live };
}

// ---- impact events (Req 3.1) ----

/** POST /api/trips/:id/impact. Idempotent by event_id. Stored only; S3 applies R1. */
function addImpact(db, tripId, body, now) {
  const trip = tripRow(db, tripId);
  const eventId = required(body.event_id, 'event_id');
  const old = db.prepare('SELECT * FROM trip_impacts WHERE trip_id = ? AND event_id = ?').get(tripId, eventId);
  if (old) return { event_id: old.event_id, received_at: old.received_at, cancel_deadline: old.cancel_deadline };
  if (trip.status === 'ended') throw httpError(409, 'trip_ended');

  const ev = {
    captured_at: int(body.captured_at, 'captured_at'),
    peak_g: num(body.peak_g, 'peak_g'),
    speed_kmh: num(body.speed_kmh, 'speed_kmh'),
    lat: num(body.lat, 'lat'),
    lng: num(body.lng, 'lng'),
    accuracy_m: num(body.accuracy_m, 'accuracy_m'),
  };
  const cfg = JSON.parse(trip.config);
  // R1 counts the window from the server receipt (Req 5.1).
  const deadline = now + cfg.cancel_window_s * 1000;
  db.prepare(`INSERT INTO trip_impacts (trip_id, event_id, captured_at, received_at, peak_g, speed_kmh, lat, lng,
              accuracy_m, cancel_deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(tripId, eventId, ev.captured_at, now, ev.peak_g, ev.speed_kmh, ev.lat, ev.lng, ev.accuracy_m, deadline);
  return { event_id: eventId, received_at: now, cancel_deadline: deadline };
}

/**
 * Which alert episode a new alert on this trip belongs to (Req 7.1, 7.2).
 * Open alert: the same episode. Only closed ones: a new episode (freshKey). None: the default.
 */
function episodeKeyFor(db, tripId, freshKey) {
  const open = db.prepare(`SELECT episode_key FROM incidents WHERE trip_id = ? AND coord_status != 'resolved'
                           ORDER BY created_at DESC LIMIT 1`).get(tripId);
  if (open) return open.episode_key;
  const anyOld = db.prepare('SELECT 1 FROM incidents WHERE trip_id = ? LIMIT 1').get(tripId);
  return anyOld ? freshKey : undefined;
}

/**
 * Marks all evidence that reached the server at or before `at` as resolved.
 * The worker calls this when the mosque team closes a case, so the same
 * event can't open a new alert. New evidence after `at` is evaluated normally.
 */
function resolveEvidenceUpTo(db, tripId, at, by, now) {
  const a = db.prepare(`UPDATE trip_impacts SET resolved_at = ?, resolved_by = ?
      WHERE trip_id = ? AND resolved_at IS NULL AND received_at <= ?`).run(now, by, tripId, at).changes;
  const h = db.prepare(`UPDATE trip_heartbeats SET resolved_at = ?, resolved_by = ?
      WHERE trip_id = ? AND resolved_at IS NULL AND received_at <= ?`).run(now, by, tripId, at).changes;
  return Number(a) + Number(h);
}

// ---- driver actions: I'm safe, Get help now, End Trip ----

function priorAction(db, tripId, kind, requestId) {
  const row = db.prepare('SELECT response FROM trip_actions WHERE trip_id = ? AND kind = ? AND request_id = ?')
    .get(tripId, kind, requestId);
  return row ? JSON.parse(row.response) : null;
}

function saveAction(db, tripId, kind, requestId, capturedAt, now, detail, response) {
  db.prepare(`INSERT INTO trip_actions (trip_id, kind, request_id, captured_at, received_at, detail, response)
              VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(tripId, kind, requestId, capturedAt, now, detail == null ? null : JSON.stringify(detail), JSON.stringify(response));
}

/**
 * POST /api/trips/:id/cancel ("I'm safe"). Works in every trip state.
 * Resolves all abnormal evidence captured at or before the cancellation (Req 5.3):
 * impact events, and heartbeats with abrupt_slowdown or peak_g above the threshold.
 * If an alert already exists: exactly one correction (Req 11).
 */
function cancel(db, tripId, body, now) {
  const trip = tripRow(db, tripId);
  const requestId = required(body.request_id, 'request_id');
  const prior = priorAction(db, tripId, 'cancel', requestId);
  if (prior) return prior;

  const capturedAt = int(body.captured_at, 'captured_at');
  const cutoff = capturedAt === null ? now : capturedAt;
  const threshold = JSON.parse(trip.config).impact_g_threshold;

  // An impact with no client time is matched by when it reached the server.
  const impacts = db.prepare(`UPDATE trip_impacts SET resolved_at = ?, resolved_by = ?
      WHERE trip_id = ? AND resolved_at IS NULL AND COALESCE(captured_at, received_at) <= ?`)
    .run(now, requestId, tripId, cutoff).changes;
  const heartbeats = db.prepare(`UPDATE trip_heartbeats SET resolved_at = ?, resolved_by = ?
      WHERE trip_id = ? AND resolved_at IS NULL AND COALESCE(captured_at, received_at) <= ?
        AND (abrupt_slowdown = 1 OR peak_g > ?)`)
    .run(now, requestId, tripId, cutoff, threshold).changes;

  const hasIncident = !!db.prepare('SELECT 1 FROM incidents WHERE trip_id = ? LIMIT 1').get(tripId);
  if (hasIncident) incidents.recordLateSafe(db, tripId, now);

  const response = {
    acknowledged: true,
    received_at: now,
    late: hasIncident,
    resolved_evidence: { impact_events: Number(impacts), heartbeats: Number(heartbeats) },
  };
  saveAction(db, tripId, 'cancel', requestId, capturedAt, now, null, response);
  return response;
}

/**
 * POST /api/trips/:id/help ("Get help now" or manual SOS, Req 3.3, 3.4). Works in every trip state.
 * Creates the alert at once. Joins the trip's open alert if there is one (Req 7).
 */
function help(db, tripId, body, now) {
  const trip = tripRow(db, tripId);
  const requestId = required(body.request_id, 'request_id');
  const prior = priorAction(db, tripId, 'help', requestId);
  if (prior) return { ...prior, created: false };

  const source = body.source;
  if (source !== 'get_help_now' && source !== 'manual_sos') throw httpError(400, 'bad_source');
  const description = text(body.description, 'description', 500);

  const episodeKey = episodeKeyFor(db, tripId, 'help-' + requestId);

  const lastHb = db.prepare(`SELECT battery_pct, signal FROM trip_heartbeats WHERE trip_id = ? AND live = 1
                             ORDER BY seq DESC LIMIT 1`).get(tripId);
  const fix = lastFix(trip, now);
  const { incident, created } = incidents.createAlert(db, {
    tripId,
    episodeKey,
    kind: 'manual',
    reasons: [],
    driverName: trip.driver_name,
    contactName: trip.contact_name,
    backupName: trip.backup_name,
    lastFix: fix ? { lat: fix.lat, lng: fix.lng, accuracy_m: fix.accuracy_m, captured_at: fix.captured_at } : null,
    // Facts go to the contact only. The mosque view does not show them (Req 10.3).
    context: {
      source,
      description,
      battery_pct: lastHb ? lastHb.battery_pct : null,
      signal: lastHb ? lastHb.signal : null,
    },
  }, now);
  if (!created) {
    incidents.addTimeline(db, incident.id, now, 'driver', 'driver', 'driver_asked_for_help', source);
  }

  const response = { incident_id: incident.id, received_at: now };
  saveAction(db, tripId, 'help', requestId, null, now, { source, description }, response);
  return { ...response, created: true };
}

/** POST /api/trips/:id/end. Stops monitoring. An open alert stays open (Req 7.4). */
function endTrip(db, tripId, body, now) {
  const trip = tripRow(db, tripId);
  const requestId = required(body.request_id, 'request_id');
  const prior = priorAction(db, tripId, 'end', requestId);
  if (prior) return prior;

  let endedAt = trip.ended_at;
  if (trip.status !== 'ended') {
    endedAt = now;
    db.prepare(`UPDATE trips SET status = 'ended', ended_at = ? WHERE id = ?`).run(now, tripId);
    incidents.recordTripEnded(db, tripId, now);
  }
  const response = { status: 'ended', ended_at: endedAt };
  saveAction(db, tripId, 'end', requestId, null, now, null, response);
  return response;
}

// ---- for the S3 worker ----

/** Active trips, oldest first. */
function listActiveTrips(db) {
  return db.prepare(`SELECT * FROM trips WHERE status = 'active' ORDER BY started_at`).all()
    .map(r => ({ ...r, config: JSON.parse(r.config), consent_mosque: !!r.consent_mosque }));
}

function hbOut(r) {
  return { ...r, abrupt_slowdown: r.abrupt_slowdown === null ? null : !!r.abrupt_slowdown, live: !!r.live };
}

/**
 * Evidence for R1 and R2 on one trip. Uses server receipt times.
 * heartbeats: live heartbeats in seq order (audit-only ones are left out, Req 2.4).
 * impacts: impact events not resolved by "I'm safe".
 * slowdowns: live heartbeats with abrupt_slowdown, not resolved.
 * high_g: live heartbeats with peak_g above the threshold, not resolved.
 */
function getEvidence(db, tripId) {
  const trip = tripRow(db, tripId);
  const threshold = JSON.parse(trip.config).impact_g_threshold;
  const heartbeats = db.prepare(`SELECT * FROM trip_heartbeats WHERE trip_id = ? AND live = 1 ORDER BY seq`)
    .all(tripId).map(hbOut);
  return {
    trip_id: tripId,
    status: trip.status,
    last_received_at: trip.last_received_at,
    heartbeats,
    impacts: db.prepare(`SELECT * FROM trip_impacts WHERE trip_id = ? AND resolved_at IS NULL ORDER BY received_at`)
      .all(tripId).map(r => ({ ...r })),
    slowdowns: heartbeats.filter(h => h.abrupt_slowdown === true && h.resolved_at === null),
    high_g: heartbeats.filter(h => h.peak_g !== null && h.peak_g > threshold && h.resolved_at === null),
  };
}

/** Every heartbeat, live or audit-only, in arrival order. */
function listHeartbeats(db, tripId) {
  return db.prepare('SELECT * FROM trip_heartbeats WHERE trip_id = ? ORDER BY id').all(tripId).map(hbOut);
}

module.exports = {
  DEFAULT_CONFIG, ensureSchema, httpError,
  startTrip, getTrip, getLastFix, addHeartbeat, addImpact, cancel, help, endTrip,
  listActiveTrips, getEvidence, listHeartbeats, episodeKeyFor, resolveEvidenceUpTo,
};
