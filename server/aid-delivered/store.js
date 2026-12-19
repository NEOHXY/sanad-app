// T13 · Aid delivered. Close the loop when help arrives.
// Spec: docs/roles-and-flows.md T13, issue #22.
//
// A case closes only when the person taps "Received", or when an NGO member
// closes it with a reason. Marking "Delivered" never closes a case.
//
// Works with any SQLite handle that has the prepare().run/get/all API:
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// T12 (Allocate) is built in another branch. Until it lands, cases come in
// through openCase() and allocateCase(); T12's allocate step should call those.

const crypto = require('crypto');

// Case flow:
//   open (need, no help yet) -> allocated (T12) -> delivered (helper) -> received (closed by person)
//   "Nothing came" from allocated or delivered -> not_received (needs help again)
//   NGO close with a reason from any open state -> closed
const STATUSES = ['open', 'allocated', 'delivered', 'not_received', 'received', 'closed'];
const CLOSED = new Set(['received', 'closed']);
// A case with no help for this long shows on the "waiting" view.
// Demo assumption, not validated: TODO verify with an NGO.
const NO_HELP_S = 6 * 60 * 60;

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS aid_cases (
      id TEXT PRIMARY KEY,
      need_ref TEXT UNIQUE,
      area TEXT NOT NULL,
      person TEXT NOT NULL,
      household INTEGER,
      items TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'open',
      ngo TEXT,
      helper TEXT,
      receipt_code TEXT,
      waiting_since INTEGER NOT NULL,
      allocated_at INTEGER,
      delivered_at INTEGER,
      received_at INTEGER,
      closed_at INTEGER,
      closed_by TEXT,
      close_reason TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS aid_case_timeline (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT
    );
  `);
}

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
function clean(s, max = 100) { return typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : ''; }
function parse(v, fb) { try { return v == null ? fb : JSON.parse(v); } catch { return fb; } }

function newId(now) {
  return 'AID-' + new Date(now).toISOString().slice(2, 10).replace(/-/g, '') + '-' +
    crypto.randomBytes(3).toString('hex').toUpperCase();
}

// Six characters, no 0/O or 1/I, easy to read out loud.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function receiptCode() {
  const b = crypto.randomBytes(6);
  return Array.from(b, x => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

function addTimeline(db, caseId, at, actor, role, action, detail) {
  db.prepare(`INSERT INTO aid_case_timeline (case_id, at, actor, role, action, detail) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(caseId, at, actor, role, action, detail == null ? null : String(detail));
}

function row(db, id) {
  const r = db.prepare('SELECT * FROM aid_cases WHERE id = ?').get(id);
  if (!r) throw httpError(404, 'Not found');
  return r;
}

function getCase(db, id, now) {
  const r = db.prepare('SELECT * FROM aid_cases WHERE id = ?').get(id);
  if (!r) return null;
  const timeline = db.prepare('SELECT at, actor, role, action, detail FROM aid_case_timeline WHERE case_id = ? ORDER BY at, id').all(id);
  return {
    id: r.id,
    need_ref: r.need_ref,
    area: r.area,
    person: r.person,
    household: r.household,
    items: parse(r.items, []),
    status: r.status,
    closed: CLOSED.has(r.status),
    ngo: r.ngo,
    helper: r.helper,
    receipt_code: r.receipt_code,
    waiting_since: r.waiting_since,
    waiting_s: CLOSED.has(r.status) || r.status === 'delivered' ? null : Math.max(0, Math.round((now - r.waiting_since) / 1000)),
    allocated_at: r.allocated_at,
    delivered_at: r.delivered_at,
    received_at: r.received_at,
    closed_at: r.closed_at,
    closed_by: r.closed_by,
    close_reason: r.close_reason,
    created_at: r.created_at,
    updated_at: r.updated_at,
    timeline,
  };
}

function listCases(db, now) {
  return db.prepare('SELECT id FROM aid_cases ORDER BY created_at DESC').all().map(r => getCase(db, r.id, now));
}

/**
 * A need with no help yet (from a flood check-in or aid request, T10 / T24).
 * Idempotent on needRef.
 * input: { needRef?, area, person, household?, items?: [{ item, qty }] }
 */
function openCase(db, input, now) {
  const area = clean(input.area, 80);
  const person = clean(input.person, 80);
  if (!area || !person) throw httpError(400, 'Area and person are needed');
  const needRef = clean(input.needRef, 80) || null;
  if (needRef) {
    const ex = db.prepare('SELECT id FROM aid_cases WHERE need_ref = ?').get(needRef);
    if (ex) return { case: getCase(db, ex.id, now), created: false };
  }
  const id = newId(now);
  const household = Number.isInteger(input.household) && input.household > 0 ? input.household : null;
  db.prepare(`INSERT INTO aid_cases (id, need_ref, area, person, household, items, waiting_since, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, needRef, area, person, household, JSON.stringify(cleanItems(input.items)), now, now, now);
  addTimeline(db, id, now, 'server', 'system', 'case_opened', area);
  return { case: getCase(db, id, now), created: true };
}

function cleanItems(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 20).map(i => ({ item: clean(i && i.item, 40), qty: Number.isInteger(i && i.qty) && i.qty > 0 ? i.qty : 1 }))
    .filter(i => i.item);
}

/**
 * T12 hook: the coordinator allocated stock to this case. Stub until T12 lands.
 * Can be called again after "Nothing came" to send help again.
 * input: { ngo, helper, items?, actor? }
 */
function allocateCase(db, id, input, now) {
  const r = row(db, id);
  if (CLOSED.has(r.status)) throw httpError(409, 'Case is closed');
  if (r.status === 'delivered') throw httpError(409, 'Waiting for the person to confirm');
  const ngo = clean(input.ngo, 80);
  const helper = clean(input.helper, 80);
  if (!ngo || !helper) throw httpError(400, 'Name the NGO and the helper');
  const items = input.items ? JSON.stringify(cleanItems(input.items)) : r.items;
  db.prepare(`UPDATE aid_cases SET status = 'allocated', ngo = ?, helper = ?, items = ?, allocated_at = ?, updated_at = ? WHERE id = ?`)
    .run(ngo, helper, items, now, now, id);
  addTimeline(db, id, now, clean(input.actor, 80) || ngo, 'ngo', 'allocated', helper);
  return getCase(db, id, now);
}

/** Helper hands the aid over. Makes a receipt code the person sees. Does NOT close the case. */
function markDelivered(db, id, actor, now) {
  const r = row(db, id);
  if (CLOSED.has(r.status)) throw httpError(409, 'Case is closed');
  if (r.status !== 'allocated') throw httpError(409, r.status === 'delivered' ? 'Already marked delivered' : 'Allocate help first');
  const code = receiptCode();
  const who = clean(actor, 80) || r.helper || 'Helper';
  db.prepare(`UPDATE aid_cases SET status = 'delivered', receipt_code = ?, delivered_at = ?, updated_at = ? WHERE id = ?`)
    .run(code, now, now, id);
  addTimeline(db, id, now, who, 'helper', 'delivered', code);
  return getCase(db, id, now);
}

/** The person confirms. The only way, besides an NGO close, that a case closes. */
function markReceived(db, id, actor, code, now) {
  const r = row(db, id);
  if (CLOSED.has(r.status)) throw httpError(409, 'Case is closed');
  if (r.status !== 'delivered') throw httpError(409, 'Nothing marked delivered yet');
  if (code != null && clean(String(code), 12).toUpperCase() !== r.receipt_code) throw httpError(400, 'Code does not match');
  db.prepare(`UPDATE aid_cases SET status = 'received', received_at = ?, closed_at = ?, closed_by = ?, updated_at = ? WHERE id = ?`)
    .run(now, now, clean(actor, 80) || r.person, now, id);
  addTimeline(db, id, now, clean(actor, 80) || r.person, 'person', 'received', r.receipt_code);
  return getCase(db, id, now);
}

/** The person says nothing came. The case stays open and waits for help again. */
function markNotReceived(db, id, actor, note, now) {
  const r = row(db, id);
  if (CLOSED.has(r.status)) throw httpError(409, 'Case is closed');
  if (!['allocated', 'delivered'].includes(r.status)) throw httpError(409, 'No help was sent yet');
  db.prepare(`UPDATE aid_cases SET status = 'not_received', receipt_code = NULL, waiting_since = ?, updated_at = ? WHERE id = ?`)
    .run(now, now, id);
  addTimeline(db, id, now, clean(actor, 80) || r.person, 'person', 'not_received', clean(note, 300) || null);
  return getCase(db, id, now);
}

/** An NGO member closes the case. A reason is required. */
function closeByNgo(db, id, actor, reason, now) {
  const r = row(db, id);
  if (CLOSED.has(r.status)) throw httpError(409, 'Case is closed');
  const why = clean(reason, 300);
  if (!why) throw httpError(400, 'Add a reason');
  const who = clean(actor, 80);
  if (!who) throw httpError(400, 'Name who is closing');
  db.prepare(`UPDATE aid_cases SET status = 'closed', closed_at = ?, closed_by = ?, close_reason = ?, updated_at = ? WHERE id = ?`)
    .run(now, who, why, now, id);
  addTimeline(db, id, now, who, 'ngo', 'closed_by_ngo', why);
  return getCase(db, id, now);
}

/**
 * Areas with open cases that had no help for noHelpS seconds.
 * "No help" = open, allocated but not handed over, or "Nothing came".
 * Area totals only: no names, no case details (same rule as the public map, T11).
 */
function waitingAreas(db, now, noHelpS = NO_HELP_S) {
  const cutoff = now - noHelpS * 1000;
  return db.prepare(`SELECT area, COUNT(*) AS cases, MIN(waiting_since) AS oldest
      FROM aid_cases
      WHERE status IN ('open', 'allocated', 'not_received') AND waiting_since <= ?
      GROUP BY area ORDER BY oldest ASC`).all(cutoff)
    .map(r => ({ area: r.area, cases: Number(r.cases), longest_wait_s: Math.round((now - Number(r.oldest)) / 1000) }));
}

module.exports = {
  ensureSchema, openCase, allocateCase, markDelivered, markReceived, markNotReceived, closeByNgo,
  getCase, listCases, waitingAreas, httpError, STATUSES, NO_HELP_S,
};
