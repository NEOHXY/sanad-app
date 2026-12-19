// T18: push notifications. Three kinds, each with its own off switch.
// One event never notifies twice: (person_id, event_key) is unique.
//
// The push service is still an open question (docs/roles-and-flows.md, "Open
// questions"), so sending goes through a `sender` with one method:
//   async send({ token, platform, title, body, data }) -> void (throw on failure)
// memorySender() below is for tests and the demo. Plug FCM in here once chosen.

const KINDS = ['alert', 'warning', 'status'];

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_prefs (
      person_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      enabled INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (person_id, kind)
    );
    CREATE TABLE IF NOT EXISTS push_devices (
      token TEXT PRIMARY KEY,
      person_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      event_key TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      result TEXT NOT NULL DEFAULT 'pending',
      UNIQUE (person_id, event_key)
    );
    CREATE TABLE IF NOT EXISTS push_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      token TEXT NOT NULL,
      at INTEGER NOT NULL,
      result TEXT NOT NULL,
      error TEXT
    );
  `);
}

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

function checkKind(kind) {
  if (!KINDS.includes(kind)) throw httpError(400, 'Unknown kind');
}

/** Every kind is on until the person turns it off. */
function getPrefs(db, personId) {
  const out = Object.fromEntries(KINDS.map(k => [k, true]));
  for (const r of db.prepare('SELECT kind, enabled FROM push_prefs WHERE person_id = ?').all(personId)) {
    if (KINDS.includes(r.kind)) out[r.kind] = !!r.enabled;
  }
  return out;
}

function setPref(db, personId, kind, enabled, now) {
  checkKind(kind);
  if (typeof enabled !== 'boolean') throw httpError(400, 'enabled must be true or false');
  db.prepare(`INSERT INTO push_prefs (person_id, kind, enabled, updated_at) VALUES (?, ?, ?, ?)
              ON CONFLICT (person_id, kind) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`)
    .run(personId, kind, enabled ? 1 : 0, now);
  return getPrefs(db, personId);
}

/** A phone's push token. A token belongs to one person; signing in on the phone moves it. */
function registerDevice(db, { personId, token, platform = 'android' }, now) {
  if (!personId || !token) throw httpError(400, 'personId and token are needed');
  db.prepare(`INSERT INTO push_devices (token, person_id, platform, created_at) VALUES (?, ?, ?, ?)
              ON CONFLICT (token) DO UPDATE SET person_id = excluded.person_id, platform = excluded.platform`)
    .run(String(token), String(personId), String(platform), now);
}

function removeDevice(db, token) {
  db.prepare('DELETE FROM push_devices WHERE token = ?').run(String(token));
}

/**
 * Send one push to one person.
 * Returns { status } where status is:
 *   'duplicate'  this event was already handled for this person; nothing sent
 *   'off'        the person turned this kind off; recorded, nothing sent
 *   'no_device'  no phone registered; recorded, nothing sent
 *   'sent'       at least one phone accepted it
 *   'failed'     every phone failed; recorded as failed, never as sent
 */
async function notify(db, { personId, kind, eventKey, title, body, data = {} }, now, sender) {
  checkKind(kind);
  if (!personId || !eventKey) throw httpError(400, 'personId and eventKey are needed');
  const enabled = getPrefs(db, personId)[kind];

  // Claim the event before any await, so two callers can't both send it.
  const ins = db.prepare(`INSERT OR IGNORE INTO push_events (person_id, kind, event_key, title, body, data, created_at, result)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(personId, kind, eventKey, title, body, JSON.stringify(data), now, enabled ? 'pending' : 'off');
  if (!ins.changes) return { status: 'duplicate' };
  const eventId = Number(ins.lastInsertRowid);
  if (!enabled) return { status: 'off' };

  const devices = db.prepare('SELECT token, platform FROM push_devices WHERE person_id = ?').all(personId);
  if (!devices.length || !sender) return finish(db, eventId, 'no_device');

  let ok = 0;
  for (const d of devices) {
    try {
      await sender.send({ token: d.token, platform: d.platform, title, body, data: { ...data, kind, event_key: eventKey } });
      ok++;
      attempt(db, eventId, d.token, now, 'sent', null);
    } catch (e) {
      attempt(db, eventId, d.token, now, 'failed', String(e && e.message || e).slice(0, 200));
    }
  }
  return finish(db, eventId, ok ? 'sent' : 'failed');
}

function attempt(db, eventId, token, at, result, error) {
  db.prepare('INSERT INTO push_attempts (event_id, token, at, result, error) VALUES (?, ?, ?, ?, ?)')
    .run(eventId, token, at, result, error);
}

function finish(db, eventId, result) {
  db.prepare('UPDATE push_events SET result = ? WHERE id = ?').run(result, eventId);
  return { status: result };
}

function listEvents(db, personId, limit = 50) {
  return db.prepare(`SELECT kind, event_key, title, body, created_at, result FROM push_events
                     WHERE person_id = ? ORDER BY id DESC LIMIT ?`).all(personId, limit).map(r => ({ ...r }));
}

/** Keeps what it "sent" in memory. For tests and the demo only. */
function memorySender({ failTokens = [] } = {}) {
  const sent = [];
  return {
    sent,
    async send(msg) {
      if (failTokens.includes(msg.token)) throw new Error('device rejected (test)');
      sent.push(msg);
    },
  };
}

module.exports = {
  KINDS, ensureSchema, getPrefs, setPref, registerDevice, removeDevice, notify, listEvents, memorySender, httpError,
};
