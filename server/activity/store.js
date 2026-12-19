// T18: Activity. What each person sent, gave or joined, with its status.
// Other tickets call track() when something changes; the Activity tab reads list().
// A status change pushes a "status" notification once (push.js does the de-duplication).

const push = require('./push');

const KINDS = ['sent', 'gave', 'joined'];

function ensureSchema(db) {
  push.ensureSchema(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('sent','gave','joined')),
      ref_type TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (person_id, ref_type, ref_id)
    );
    CREATE TABLE IF NOT EXISTS activity_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      at INTEGER NOT NULL,
      status TEXT NOT NULL
    );
  `);
}

const httpError = push.httpError;

/**
 * Add an item, or move it to a new status. Idempotent: the same status twice is one entry.
 * input: { personId, kind: 'sent'|'gave'|'joined', refType, refId, title, status }
 * Returns { item, created, changed }.
 */
function upsert(db, input, now) {
  const { personId, kind, refType, refId, title, status } = input;
  if (!personId || !refType || !refId || !status) throw httpError(400, 'personId, refType, refId and status are needed');
  if (!KINDS.includes(kind)) throw httpError(400, 'Unknown kind');

  const row = db.prepare('SELECT * FROM activity_items WHERE person_id = ? AND ref_type = ? AND ref_id = ?')
    .get(personId, refType, String(refId));
  if (!row) {
    const r = db.prepare(`INSERT INTO activity_items (person_id, kind, ref_type, ref_id, title, status, created_at, updated_at)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(personId, kind, refType, String(refId), title || refType, status, now, now);
    const id = Number(r.lastInsertRowid);
    db.prepare('INSERT INTO activity_history (item_id, at, status) VALUES (?, ?, ?)').run(id, now, status);
    return { item: get(db, id), created: true, changed: true };
  }
  if (row.status === status && (!title || row.title === title)) return { item: get(db, row.id), created: false, changed: false };
  const changed = row.status !== status;
  db.prepare('UPDATE activity_items SET status = ?, title = ?, updated_at = ? WHERE id = ?')
    .run(status, title || row.title, now, row.id);
  if (changed) db.prepare('INSERT INTO activity_history (item_id, at, status) VALUES (?, ?, ?)').run(row.id, now, status);
  return { item: get(db, row.id), created: false, changed };
}

/**
 * upsert() plus one "status" push when the status moves on.
 * statusText: optional (status) => { title, body } for the push. Without it, no push.
 */
async function track(db, input, now, sender, statusText) {
  const res = upsert(db, input, now);
  let pushed = null;
  if (res.changed && !res.created && statusText) {
    const msg = statusText(input.status, res.item);
    if (msg) {
      pushed = await push.notify(db, {
        personId: input.personId, kind: 'status',
        eventKey: `${input.refType}:${input.refId}:status:${input.status}`,
        title: msg.title, body: msg.body,
        data: { ref_type: input.refType, ref_id: String(input.refId), status: input.status },
      }, now, sender);
    }
  }
  return { ...res, pushed };
}

function rowToItem(db, row) {
  return {
    id: row.id, kind: row.kind, ref_type: row.ref_type, ref_id: row.ref_id,
    title: row.title, status: row.status, created_at: row.created_at, updated_at: row.updated_at,
    history: db.prepare('SELECT at, status FROM activity_history WHERE item_id = ? ORDER BY id').all(row.id).map(r => ({ ...r })),
  };
}

function get(db, id) {
  const row = db.prepare('SELECT * FROM activity_items WHERE id = ?').get(id);
  return row ? rowToItem(db, row) : null;
}

/** The Activity tab: newest change first. kind filters to sent / gave / joined. */
function list(db, personId, { kind } = {}) {
  if (kind && !KINDS.includes(kind)) throw httpError(400, 'Unknown kind');
  const rows = kind
    ? db.prepare('SELECT * FROM activity_items WHERE person_id = ? AND kind = ? ORDER BY updated_at DESC, id DESC').all(personId, kind)
    : db.prepare('SELECT * FROM activity_items WHERE person_id = ? ORDER BY updated_at DESC, id DESC').all(personId);
  return rows.map(r => rowToItem(db, r));
}

module.exports = { KINDS, ensureSchema, upsert, track, list, get };
