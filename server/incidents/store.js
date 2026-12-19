// S5 + S6: one shared incident record for the Contact Inbox and the Coordinator View.
// Spec: final.md Appendix A, Req 1a, 7.4, 8.1, 8.2, 8.2a, 8.6, 9, 10, 11.
//
// Works with any SQLite handle that has the prepare().run/get/all API:
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// The S3 worker calls createAlert() when R1/R2 qualifies, and S2 calls it for
// "Get help now" and manual SOS. The worker also calls checkBackupContacts()
// on every tick. Both views then read and write the same row.

const { buildFacts, templateText } = require('./template');

const CONTACT_STEPS = ['acknowledged', 'checking', 'mosque_updated', 'safe', 'assistance_required'];
const FINAL_CONTACT_STEPS = new Set(['safe', 'assistance_required']);

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      episode_key TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('auto','manual')),
      priority TEXT NOT NULL DEFAULT 'high',
      reasons TEXT NOT NULL,
      facts TEXT NOT NULL,
      text_en TEXT NOT NULL,
      text_bm TEXT NOT NULL,
      text_source TEXT NOT NULL DEFAULT 'template',
      contact_name TEXT,
      backup_name TEXT,
      contact_status TEXT,
      contact_ack_at INTEGER,
      backup_notified_at INTEGER,
      coord_status TEXT NOT NULL DEFAULT 'new',
      verify TEXT NOT NULL DEFAULT '{}',
      volunteer TEXT,
      resolution_note TEXT,
      safety_confirmed_by TEXT,
      correction_sent_at INTEGER,
      trip_ended_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (trip_id, episode_key)
    );
    CREATE TABLE IF NOT EXISTS incident_timeline (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT
    );
    CREATE TABLE IF NOT EXISTS incident_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      kind TEXT NOT NULL,
      language_source TEXT NOT NULL,
      result TEXT NOT NULL
    );
  `);
  migrate(db);
}

// T7 columns on the same incident row (Req 9.6), added to tables made before T7.
const T7_COLUMNS = {
  volunteer_id: 'TEXT',
  task_status: 'TEXT',            // assigned → on_way → arrived → reported
  task_dangerous: 'INTEGER NOT NULL DEFAULT 0',
  task_report: 'TEXT',            // JSON { found, note }
  task_updated_at: 'INTEGER',
  outcome: 'TEXT',                // safe / helped / false_alarm, set on close
};

function migrate(db) {
  const have = new Set(db.prepare('PRAGMA table_info(incidents)').all().map(c => c.name));
  for (const [name, type] of Object.entries(T7_COLUMNS)) {
    if (!have.has(name)) db.exec(`ALTER TABLE incidents ADD COLUMN ${name} ${type}`);
  }
}

function json(v) { return JSON.stringify(v); }
function parse(v, fallback) { try { return v == null ? fallback : JSON.parse(v); } catch { return fallback; } }

function addTimeline(db, incidentId, at, actor, role, action, detail) {
  db.prepare(`INSERT INTO incident_timeline (incident_id, at, actor, role, action, detail)
              VALUES (?, ?, ?, ?, ?, ?)`).run(incidentId, at, actor, role, action, detail == null ? null : String(detail));
}

function deliver(db, incidentId, at, channel, recipient, kind, source) {
  // In-app channels only (Req 13.2). We write the row first, so a delivery is
  // only reported as "delivered" once it is in the shared record.
  db.prepare(`INSERT INTO incident_deliveries (incident_id, at, channel, recipient, kind, language_source, result)
              VALUES (?, ?, ?, ?, ?, ?, 'delivered')`).run(incidentId, at, channel, recipient, kind, source);
}

function newId(now) {
  return 'INC-' + new Date(now).toISOString().slice(2, 10).replace(/-/g, '') + '-' +
    Math.random().toString(36).slice(2, 6).toUpperCase();
}

/**
 * Create the alert for one incident, or append reasons if it exists (Req 7).
 * Idempotent on (tripId, episodeKey).
 *
 * input: { tripId, episodeKey?, kind: 'auto'|'manual', reasons: string[],
 *          driverName, contactName, backupName?, lastFix?: {lat, lng, accuracy_m, captured_at, address?},
 *          context?: {battery, signal} }
 * Returns { incident, created }.
 */
function createAlert(db, input, now) {
  const episodeKey = input.episodeKey || 'ep1';
  const existing = db.prepare('SELECT * FROM incidents WHERE trip_id = ? AND episode_key = ?')
    .get(input.tripId, episodeKey);

  if (existing) {
    const reasons = parse(existing.reasons, []);
    const added = (input.reasons || []).filter(r => !reasons.includes(r));
    if (added.length) {
      const all = reasons.concat(added);
      const facts = { ...parse(existing.facts, {}), reasons: all };
      const t = templateText(facts);
      db.prepare(`UPDATE incidents SET reasons = ?, facts = ?, text_en = ?, text_bm = ?, text_source = 'template', updated_at = ?
                  WHERE id = ?`).run(json(all), json(facts), t.en, t.bm, now, existing.id);
      for (const r of added) addTimeline(db, existing.id, now, 'server', 'system', 'reason_added', r);
    }
    return { incident: getIncident(db, existing.id, now), created: false };
  }

  const reasons = input.reasons && input.reasons.length ? input.reasons
    : [input.kind === 'manual' ? 'Help requested by driver' : 'Unknown'];
  const facts = buildFacts({ ...input, reasons }, now);
  const t = templateText(facts);
  const id = newId(now);

  db.prepare(`INSERT INTO incidents (id, trip_id, episode_key, kind, reasons, facts, text_en, text_bm,
              contact_name, backup_name, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, input.tripId, episodeKey, input.kind, json(reasons), json(facts), t.en, t.bm,
      input.contactName || 'Contact', input.backupName || null, now, now);

  addTimeline(db, id, now, 'server', 'system', 'alert_created', reasons.join('; '));
  // Req 8.2: template to the inbox AND the mosque queue at the same time, before any AI call.
  deliver(db, id, now, 'inbox', input.contactName || 'Contact', 'initial', 'template');
  deliver(db, id, now, 'coordinator_queue', 'Mosque team', 'initial', 'template');
  addTimeline(db, id, now, 'server', 'system', 'sent_to_contact_and_mosque', null);

  return { incident: getIncident(db, id, now), created: true };
}

/** Called by S7 when Nebius text is ready. Updates the same entry; no new notification. */
function setAiText(db, id, en, bm, now) {
  const r = db.prepare(`UPDATE incidents SET text_en = ?, text_bm = ?, text_source = 'ai', updated_at = ? WHERE id = ?`)
    .run(en, bm, now, id);
  if (r.changes) addTimeline(db, id, now, 'server', 'system', 'text_updated_ai', null);
  return r.changes > 0;
}

/** Worker hook (Req 1a): alert the backup if the default contact hasn't acknowledged in time. */
function checkBackupContacts(db, now, ackTimeoutS = 300) {
  const due = db.prepare(`SELECT id, backup_name FROM incidents
     WHERE backup_name IS NOT NULL AND contact_ack_at IS NULL AND backup_notified_at IS NULL
       AND coord_status != 'resolved' AND created_at <= ?`).all(now - ackTimeoutS * 1000);
  for (const row of due) {
    db.prepare('UPDATE incidents SET backup_notified_at = ?, updated_at = ? WHERE id = ?').run(now, now, row.id);
    deliver(db, row.id, now, 'inbox', row.backup_name, 'backup', 'template');
    addTimeline(db, row.id, now, 'server', 'system', 'backup_notified', row.backup_name);
  }
  return due.length;
}

/** Late "I'm safe" (Req 11): exactly one correction, no new incident. */
function recordLateSafe(db, tripId, now) {
  const rows = db.prepare(`SELECT id, correction_sent_at, contact_name FROM incidents
                           WHERE trip_id = ? AND coord_status != 'resolved'`).all(tripId);
  for (const row of rows) {
    if (row.correction_sent_at) continue;
    db.prepare('UPDATE incidents SET correction_sent_at = ?, updated_at = ? WHERE id = ?').run(now, now, row.id);
    addTimeline(db, row.id, now, 'driver', 'driver', 'driver_said_safe', null);
    deliver(db, row.id, now, 'inbox', row.contact_name || 'Contact', 'correction', 'template');
    deliver(db, row.id, now, 'coordinator_queue', 'Mosque team', 'correction', 'template');
  }
  return rows.length;
}

/** Req 7.4: End Trip keeps open alerts open. Only adds a timeline line. */
function recordTripEnded(db, tripId, now) {
  const rows = db.prepare(`SELECT id FROM incidents WHERE trip_id = ? AND trip_ended_at IS NULL AND coord_status != 'resolved'`).all(tripId);
  for (const row of rows) {
    db.prepare('UPDATE incidents SET trip_ended_at = ?, updated_at = ? WHERE id = ?').run(now, now, row.id);
    addTimeline(db, row.id, now, 'driver', 'driver', 'trip_ended', 'Monitoring stopped. Alert stays open.');
  }
}

/** Updates the last-known fix (e.g. a later heartbeat). Never closes the alert (Req 9.5). */
function updateLastFix(db, tripId, fix, now) {
  const rows = db.prepare(`SELECT id, facts FROM incidents WHERE trip_id = ? AND coord_status != 'resolved'`).all(tripId);
  for (const row of rows) {
    const facts = parse(row.facts, {});
    facts.last_fix = { ...fix };
    db.prepare('UPDATE incidents SET facts = ?, updated_at = ? WHERE id = ?').run(json(facts), now, row.id);
  }
}

function setContactStatus(db, id, status, actor, now) {
  if (!CONTACT_STEPS.includes(status)) throw httpError(400, 'Unknown status');
  const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
  if (!row) throw httpError(404, 'Not found');
  if (row.coord_status === 'resolved') throw httpError(409, 'Case is closed');
  const cur = row.contact_status ? CONTACT_STEPS.indexOf(row.contact_status) : -1;
  if (FINAL_CONTACT_STEPS.has(row.contact_status)) throw httpError(409, 'Already marked ' + row.contact_status);
  const next = CONTACT_STEPS.indexOf(status);
  // Steps go in order. Safe / Assistance Required can be picked once acknowledged.
  const ok = FINAL_CONTACT_STEPS.has(status) ? cur >= 0 : next === cur + 1;
  if (!ok) throw httpError(409, 'Do the steps in order');

  const ackAt = status === 'acknowledged' ? now : row.contact_ack_at;
  const confirmedBy = status === 'safe' ? actor : row.safety_confirmed_by;
  db.prepare(`UPDATE incidents SET contact_status = ?, contact_ack_at = ?, safety_confirmed_by = ?, updated_at = ? WHERE id = ?`)
    .run(status, ackAt, confirmedBy, now, id);
  addTimeline(db, id, now, actor, 'contact', 'contact_' + status, null);
  return getIncident(db, id, now);
}

function clean(s) { return typeof s === 'string' ? s.trim().slice(0, 500) : ''; }

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

function rowToIncident(db, row, now) {
  const facts = parse(row.facts, {});
  const fix = facts.last_fix || null;
  return {
    id: row.id,
    trip_id: row.trip_id,
    kind: row.kind,
    label: row.kind === 'auto' ? 'auto_unconfirmed' : 'driver_requested',
    priority: row.priority,
    reasons: parse(row.reasons, []),
    facts,
    last_fix: fix ? { ...fix, age_s: fix.captured_at ? Math.max(0, Math.round((now - fix.captured_at) / 1000)) : null } : null,
    text: { en: row.text_en, bm: row.text_bm, source: row.text_source },
    contact: { name: row.contact_name, status: row.contact_status, ack_at: row.contact_ack_at },
    backup: { name: row.backup_name, notified_at: row.backup_notified_at },
    coordinator: {
      status: row.coord_status,
      verify: parse(row.verify, {}),
      volunteer: row.volunteer,
      volunteer_id: row.volunteer_id,
      task: taskOf(row),
      outcome: row.outcome,
      note: row.resolution_note,
    },
    safety_confirmed_by: row.safety_confirmed_by,
    correction_sent_at: row.correction_sent_at,
    trip_ended_at: row.trip_ended_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    timeline: db.prepare('SELECT at, actor, role, action, detail FROM incident_timeline WHERE incident_id = ? ORDER BY at, id')
      .all(row.id).map(r => ({ ...r })),
    deliveries: db.prepare('SELECT at, channel, recipient, kind, language_source, result FROM incident_deliveries WHERE incident_id = ? ORDER BY id')
      .all(row.id).map(r => ({ ...r })),
  };
}

function taskOf(row) {
  if (!row.task_status) return null;
  return {
    status: row.task_status,
    dangerous: !!row.task_dangerous,
    report: parse(row.task_report, null),
    updated_at: row.task_updated_at,
  };
}

function getIncident(db, id, now) {
  const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
  return row ? rowToIncident(db, row, now) : null;
}

function listIncidents(db, now) {
  return db.prepare('SELECT * FROM incidents ORDER BY created_at DESC').all().map(r => rowToIncident(db, r, now));
}

module.exports = {
  ensureSchema, createAlert, setAiText, checkBackupContacts, recordLateSafe, recordTripEnded,
  updateLastFix, setContactStatus, getIncident, listIncidents, httpError, addTimeline, parse,
  CONTACT_STEPS,
};
