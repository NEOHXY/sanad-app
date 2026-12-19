// T24: request aid, and a verified NGO reviews it (UI 2.5 to 2.7).
// Spec: GitHub issue #33, docs/roles-and-flows.md (T24), final.md section 6 (2.5-2.7) and section 8.
//
// Status: submitted → in_review → more_info → in_review → approved → delivered.
//         in_review → rejected (final).
// A person decides every step. No AI is called here: the AI never decides who gets aid.
//
// Works with any SQLite handle that has the prepare().run/get/all API
// (better-sqlite3, or Node's built-in node:sqlite DatabaseSync).

const CATEGORIES = ['food', 'shelter', 'medical', 'cash', 'cleanup', 'other'];
const STATUSES = ['submitted', 'in_review', 'more_info', 'approved', 'rejected', 'delivered'];
const CHECKS = ['identity', 'in_area', 'need_matches', 'not_duplicate'];
const REVIEW_ORG_TYPES = new Set(['ngo', 'mosque']);
// "Never share passwords or PINs." We refuse text that looks like one is being shared.
const SECRET_RE = /\b(password|passcode|kata\s*laluan|pin|otp|tac)\b/i;

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS aid_requests (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      description_source TEXT NOT NULL DEFAULT 'typed' CHECK (description_source IN ('typed','voice')),
      household_size INTEGER NOT NULL,
      area TEXT,
      status TEXT NOT NULL DEFAULT 'submitted',
      reviewer_org_id TEXT,
      reviewer_org_name TEXT,
      checks TEXT NOT NULL DEFAULT '{}',
      medical_referral TEXT,
      takaful_guidance TEXT,
      info_request TEXT,
      decision_note TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS aid_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      added_by TEXT NOT NULL,
      label TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS aid_timeline (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT
    );
  `);
}

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
function parse(v, fallback) { try { return v == null ? fallback : JSON.parse(v); } catch { return fallback; } }
function clean(s, max = 1000) { return typeof s === 'string' ? s.trim().slice(0, max) : ''; }

function newId(now) {
  return 'AID-' + new Date(now).toISOString().slice(2, 10).replace(/-/g, '') + '-' +
    Math.random().toString(36).slice(2, 6).toUpperCase();
}

function addTimeline(db, id, at, actor, role, action, detail) {
  db.prepare(`INSERT INTO aid_timeline (request_id, at, actor, role, action, detail) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(id, at, actor, role, action, detail == null || detail === '' ? null : String(detail));
}

function noSecrets(...texts) {
  for (const t of texts) {
    if (t && SECRET_RE.test(t)) throw httpError(400, 'Never share passwords or PINs.');
  }
}

function cleanDocs(list) {
  if (!Array.isArray(list)) return [];
  return list.map(d => clean(d, 80)).filter(Boolean).slice(0, 10);
}

/** Who may see and review aid requests: a member or admin of a verified NGO or mosque (T1). */
function canReview(user) {
  return !!(user && user.org && user.org.verified && REVIEW_ORG_TYPES.has(user.org.type) &&
    (user.role === 'admin' || user.role === 'member'));
}

function requireUser(user) { if (!user) throw httpError(401, 'Sign in first'); }
function requireReviewer(user) {
  requireUser(user);
  if (!canReview(user)) throw httpError(403, 'Only a verified NGO can see aid requests');
}

function getRow(db, id) {
  const row = db.prepare('SELECT * FROM aid_requests WHERE id = ?').get(id);
  if (!row) throw httpError(404, 'Not found');
  return row;
}

/** UI 2.5: the person asks for aid. Private: only they and verified NGOs can read it. */
function createRequest(db, user, input, now) {
  requireUser(user);
  const category = clean(input.category, 20);
  if (!CATEGORIES.includes(category)) throw httpError(400, 'Pick a category');
  const description = clean(input.description);
  if (!description) throw httpError(400, 'Say what you need');
  const size = Number(input.household_size);
  if (!Number.isInteger(size) || size < 1 || size > 30) throw httpError(400, 'Household size must be 1 to 30');
  const source = input.description_source === 'voice' ? 'voice' : 'typed';
  const area = clean(input.area, 120) || null;
  const docs = cleanDocs(input.documents);
  noSecrets(description, area, ...docs);

  const id = newId(now);
  db.prepare(`INSERT INTO aid_requests (id, requester_id, requester_name, category, description, description_source,
              household_size, area, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, user.id, user.name, category, description, source, size, area, now, now);
  for (const d of docs) db.prepare('INSERT INTO aid_documents (request_id, at, added_by, label) VALUES (?, ?, ?, ?)').run(id, now, user.name, d);
  addTimeline(db, id, now, user.name, 'requester', 'submitted', null);
  return forRequester(db, getRow(db, id));
}

/** The person adds documents or answers "more info". Answering moves the request back to In review. */
function addInfo(db, user, id, input, now) {
  requireUser(user);
  const row = getRow(db, id);
  if (row.requester_id !== user.id) throw httpError(404, 'Not found');
  if (!['submitted', 'in_review', 'more_info'].includes(row.status)) throw httpError(409, 'This request is closed');
  const text = clean(input.text);
  const docs = cleanDocs(input.documents);
  if (!text && !docs.length) throw httpError(400, 'Add a note or a document');
  noSecrets(text, ...docs);

  for (const d of docs) db.prepare('INSERT INTO aid_documents (request_id, at, added_by, label) VALUES (?, ?, ?, ?)').run(id, now, user.name, d);
  addTimeline(db, id, now, user.name, 'requester', 'info_added', [text, docs.length ? 'Documents: ' + docs.join(', ') : ''].filter(Boolean).join(' · '));
  if (row.status === 'more_info') {
    db.prepare(`UPDATE aid_requests SET status = 'in_review', updated_at = ? WHERE id = ?`).run(now, id);
    addTimeline(db, id, now, 'SANAD', 'system', 'in_review', null);
  } else {
    db.prepare('UPDATE aid_requests SET updated_at = ? WHERE id = ?').run(now, id);
  }
  return forRequester(db, getRow(db, id));
}

function listForRequester(db, user) {
  requireUser(user);
  return db.prepare('SELECT * FROM aid_requests WHERE requester_id = ? ORDER BY created_at DESC').all(user.id)
    .map(r => forRequester(db, r));
}

function getForRequester(db, user, id) {
  requireUser(user);
  const row = getRow(db, id);
  if (row.requester_id !== user.id) throw httpError(404, 'Not found');
  return forRequester(db, row);
}

// ---- NGO side (UI 2.6) ----

function reviewerRow(db, user, id) {
  requireReviewer(user);
  const row = getRow(db, id);
  if (row.reviewer_org_id && row.reviewer_org_id !== user.org.id) throw httpError(404, 'Not found');
  return row;
}

/** Open requests nobody has picked up yet, plus the ones this NGO is handling. */
function listForReviewer(db, user) {
  requireReviewer(user);
  return db.prepare(`SELECT * FROM aid_requests WHERE reviewer_org_id IS NULL OR reviewer_org_id = ?
                     ORDER BY CASE status WHEN 'submitted' THEN 0 WHEN 'in_review' THEN 1 WHEN 'more_info' THEN 2
                     WHEN 'approved' THEN 3 ELSE 4 END, created_at`).all(user.org.id)
    .map(r => forReviewer(db, r));
}

function getForReviewer(db, user, id) { return forReviewer(db, reviewerRow(db, user, id)); }

function move(db, row, user, to, now, action, detail, extra = {}) {
  const sets = ['status = ?', 'updated_at = ?'];
  const vals = [to, now];
  for (const [k, v] of Object.entries(extra)) { sets.push(`${k} = ?`); vals.push(v); }
  db.prepare(`UPDATE aid_requests SET ${sets.join(', ')} WHERE id = ?`).run(...vals, row.id);
  addTimeline(db, row.id, now, user.name, 'ngo', action || to, detail);
}

function startReview(db, user, id, now) {
  const row = reviewerRow(db, user, id);
  if (row.status !== 'submitted') throw httpError(409, 'Already picked up');
  move(db, row, user, 'in_review', now, 'in_review', user.org.name,
    { reviewer_org_id: user.org.id, reviewer_org_name: user.org.name });
  return getForReviewer(db, user, id);
}

/** Save checks, medical referral and Takaful guidance while reviewing. No status change. */
function saveReview(db, user, id, input, now) {
  const row = reviewerRow(db, user, id);
  if (row.status !== 'in_review') throw httpError(409, 'Start the review first');
  const checks = { ...parse(row.checks, {}) };
  if (input.checks && typeof input.checks === 'object') {
    for (const k of CHECKS) if (k in input.checks) checks[k] = !!input.checks[k];
  }
  const med = 'medical_referral' in input ? clean(input.medical_referral, 300) || null : row.medical_referral;
  const tak = 'takaful_guidance' in input ? clean(input.takaful_guidance, 300) || null : row.takaful_guidance;
  noSecrets(med, tak);
  db.prepare(`UPDATE aid_requests SET checks = ?, medical_referral = ?, takaful_guidance = ?, updated_at = ? WHERE id = ?`)
    .run(JSON.stringify(checks), med, tak, now, id);
  if (med !== row.medical_referral && med) addTimeline(db, id, now, user.name, 'ngo', 'medical_referral', med);
  if (tak !== row.takaful_guidance && tak) addTimeline(db, id, now, user.name, 'ngo', 'takaful_guidance', tak);
  const done = CHECKS.filter(k => checks[k]).length;
  addTimeline(db, id, now, user.name, 'ngo', 'checks_saved', `${done}/${CHECKS.length}`);
  return getForReviewer(db, user, id);
}

function askMoreInfo(db, user, id, message, now) {
  const row = reviewerRow(db, user, id);
  if (row.status !== 'in_review') throw httpError(409, 'Only while in review');
  const msg = clean(message, 500);
  if (!msg) throw httpError(400, 'Say what you need from them');
  noSecrets(msg);
  move(db, row, user, 'more_info', now, 'more_info', msg, { info_request: msg });
  return getForReviewer(db, user, id);
}

function approve(db, user, id, note, now) {
  const row = reviewerRow(db, user, id);
  if (row.status !== 'in_review') throw httpError(409, 'Only while in review');
  const checks = parse(row.checks, {});
  const missing = CHECKS.filter(k => !checks[k]);
  if (missing.length) throw httpError(409, 'Tick every check first');
  const n = clean(note, 500) || null;
  noSecrets(n);
  move(db, row, user, 'approved', now, 'approved', n, { decision_note: n });
  return getForReviewer(db, user, id);
}

function reject(db, user, id, reason, now) {
  const row = reviewerRow(db, user, id);
  if (row.status !== 'in_review') throw httpError(409, 'Only while in review');
  const r = clean(reason, 500);
  if (!r) throw httpError(400, 'Give a reason');
  noSecrets(r);
  move(db, row, user, 'rejected', now, 'rejected', r, { decision_note: r });
  return getForReviewer(db, user, id);
}

function markDelivered(db, user, id, note, now) {
  const row = reviewerRow(db, user, id);
  if (row.status !== 'approved') throw httpError(409, 'Approve it first');
  const n = clean(note, 300) || null;
  noSecrets(n);
  move(db, row, user, 'delivered', now, 'delivered', n);
  return getForReviewer(db, user, id);
}

// ---- Shapes ----

function docs(db, id) {
  return db.prepare('SELECT at, added_by, label FROM aid_documents WHERE request_id = ? ORDER BY id').all(id).map(r => ({ ...r }));
}
function timeline(db, id) {
  return db.prepare('SELECT at, actor, role, action, detail FROM aid_timeline WHERE request_id = ? ORDER BY at, id').all(id).map(r => ({ ...r }));
}

const STATUS_ACTIONS = new Set(['submitted', 'in_review', 'more_info', 'approved', 'rejected', 'delivered',
  'info_added', 'medical_referral', 'takaful_guidance']);

/** What the person sees (UI 2.7): every status change, the ask for more info, the decision and any guidance. */
function forRequester(db, row) {
  return {
    id: row.id,
    category: row.category,
    description: row.description,
    description_source: row.description_source,
    household_size: row.household_size,
    area: row.area,
    status: row.status,
    reviewer_org: row.reviewer_org_name,
    info_request: row.status === 'more_info' ? row.info_request : null,
    decision_note: ['approved', 'rejected', 'delivered'].includes(row.status) ? row.decision_note : null,
    medical_referral: row.medical_referral,
    takaful_guidance: row.takaful_guidance,
    documents: docs(db, row.id),
    created_at: row.created_at,
    updated_at: row.updated_at,
    // Internal check ticks stay with the NGO; the person sees each step and who took it.
    timeline: timeline(db, row.id).filter(t => STATUS_ACTIONS.has(t.action)),
  };
}

function forReviewer(db, row) {
  return {
    id: row.id,
    requester_name: row.requester_name,
    category: row.category,
    description: row.description,
    description_source: row.description_source,
    household_size: row.household_size,
    area: row.area,
    status: row.status,
    reviewer_org: row.reviewer_org_name,
    checks: parse(row.checks, {}),
    medical_referral: row.medical_referral,
    takaful_guidance: row.takaful_guidance,
    info_request: row.info_request,
    decision_note: row.decision_note,
    documents: docs(db, row.id),
    created_at: row.created_at,
    updated_at: row.updated_at,
    timeline: timeline(db, row.id),
  };
}

module.exports = {
  ensureSchema, canReview, createRequest, addInfo, listForRequester, getForRequester,
  listForReviewer, getForReviewer, startReview, saveReview, askMoreInfo, approve, reject, markDelivered,
  httpError, CATEGORIES, STATUSES, CHECKS,
};
