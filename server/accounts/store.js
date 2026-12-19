// T1 · Accounts, roles and organisations.
// Spec: issue #10, docs/roles-and-flows.md (Roles, Trust, "Rules to keep").
//
// Works with any SQLite handle that has the prepare().run/get/all API and exec():
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// Rules this file enforces (the app only shows them):
// - One account. Everyone starts as public. No role picker.
// - An organisation is an NGO or a mosque/surau group. Inside it: admin or member.
// - Verification: none -> under_review -> verified | needs_info (-> under_review again).
// - Only a verified organisation's admin can publish a money program.
// - Only an admin of a verified mosque group can name mosque team coordinators.
// - Sign-in never gates SOS or check-in: those routes use auth.optional (see router.js).

const crypto = require('crypto');

const ORG_KINDS = ['ngo', 'mosque'];
const ROLES = ['admin', 'member'];
const PROGRAM_TYPES = ['money', 'goods', 'volunteers', 'event'];
const STATUSES = ['none', 'under_review', 'verified', 'needs_info'];
const INVITE_TTL_MS = 7 * 24 * 3600 * 1000; // Demo choice, not a policy.

class AccessError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new AccessError(status, code, message); };

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      is_reviewer INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orgs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('ngo','mosque')),
      status TEXT NOT NULL DEFAULT 'none'
        CHECK (status IN ('none','under_review','verified','needs_info')),
      reg_no TEXT,
      details TEXT,
      applied_at INTEGER,
      reviewed_by TEXT,
      reviewed_at INTEGER,
      review_note TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS memberships (
      org_id TEXT NOT NULL REFERENCES orgs(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      role TEXT NOT NULL CHECK (role IN ('admin','member')),
      is_coordinator INTEGER NOT NULL DEFAULT 0,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (org_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS org_invites (
      code TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES orgs(id),
      role TEXT NOT NULL CHECK (role IN ('admin','member')),
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_by TEXT,
      used_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS org_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT
    );
    CREATE TABLE IF NOT EXISTS programs (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES orgs(id),
      type TEXT NOT NULL CHECK (type IN ('money','goods','volunteers','event')),
      title TEXT NOT NULL,
      goal TEXT,
      place TEXT,
      starts_at INTEGER,
      ends_at INTEGER,
      posted_by TEXT NOT NULL REFERENCES users(id),
      created_at INTEGER NOT NULL
    );
  `);
}

// ---------- helpers ----------

const id = (prefix) => prefix + '_' + crypto.randomBytes(9).toString('base64url');
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');
function clean(s, max = 100) {
  return typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}
/** Malaysian-style phone, digits only. Demo sign-in keys on it. */
function normPhone(p) {
  const d = String(p ?? '').replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : '';
}
function audit(db, orgId, at, actor, action, detail) {
  db.prepare('INSERT INTO org_audit (org_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)')
    .run(orgId, at, actor, action, detail == null ? null : String(detail));
}

function getUser(db, userId) {
  const u = db.prepare('SELECT id, name, phone, is_reviewer, created_at FROM users WHERE id = ?').get(userId);
  return u ? { ...u, is_reviewer: !!u.is_reviewer } : null;
}
function getOrgRow(db, orgId) {
  return db.prepare('SELECT * FROM orgs WHERE id = ?').get(orgId) || fail(404, 'org_not_found', 'No such organisation');
}
function membership(db, orgId, userId) {
  if (!userId) return null;
  const m = db.prepare('SELECT role, is_coordinator FROM memberships WHERE org_id = ? AND user_id = ?').get(orgId, userId);
  return m ? { role: m.role, is_coordinator: !!m.is_coordinator } : null;
}
function requireAdmin(db, orgId, userId) {
  const m = membership(db, orgId, userId);
  if (!m) fail(403, 'not_member', 'You are not part of this organisation');
  if (m.role !== 'admin') fail(403, 'not_admin', 'Only an admin can do this');
  return m;
}

/** What the public may see about an organisation, plus the trust sheet. */
function publicOrg(o) {
  const verified = o.status === 'verified';
  return {
    id: o.id,
    name: o.name,
    kind: o.kind,
    status: o.status,
    // The app shows a grey "Community group" tag for anything not verified, never the badge.
    tag: verified ? (o.kind === 'ngo' ? 'verified_ngo' : 'verified_mosque') : 'community_group',
    badge: verified
      ? { checked_by: o.reviewed_by_name || 'Sanad review team (demo)', checked_at: o.reviewed_at, reg_no: o.reg_no }
      : null,
  };
}
function orgWithReviewer(db, orgId) {
  return db.prepare(`SELECT o.*, u.name AS reviewed_by_name FROM orgs o
    LEFT JOIN users u ON u.id = o.reviewed_by WHERE o.id = ?`).get(orgId) || fail(404, 'org_not_found', 'No such organisation');
}

// ---------- sign-in (demo: no SMS code) ----------

function signIn(db, { name, phone }, now) {
  const p = normPhone(phone);
  if (!p) fail(400, 'bad_phone', 'Enter a phone number');
  let user = db.prepare('SELECT id FROM users WHERE phone = ?').get(p);
  if (!user) {
    const n = clean(name, 60);
    if (!n) fail(400, 'bad_name', 'Enter your name');
    user = { id: id('usr') };
    db.prepare('INSERT INTO users (id, name, phone, created_at) VALUES (?, ?, ?, ?)').run(user.id, n, p, now);
  }
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)').run(hash(token), user.id, now);
  return { token, user: getUser(db, user.id) };
}

function signOut(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token));
}

function userFromToken(db, token) {
  if (!token || typeof token !== 'string') return null;
  const s = db.prepare('SELECT user_id FROM sessions WHERE token_hash = ?').get(hash(token));
  return s ? getUser(db, s.user_id) : null;
}

/** Demo only: make someone a reviewer for the "(demo)" reviewer screen. */
function makeReviewer(db, userId) {
  db.prepare('UPDATE users SET is_reviewer = 1 WHERE id = ?').run(userId);
  return getUser(db, userId);
}

// ---------- me ----------

function me(db, userId) {
  const user = getUser(db, userId) || fail(401, 'signed_out', 'Sign in first');
  const orgs = db.prepare(`SELECT o.id, m.role, m.is_coordinator FROM memberships m
    JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY m.joined_at`).all(userId)
    .map(r => ({ ...publicOrg(orgWithReviewer(db, r.id)), role: r.role, is_coordinator: !!r.is_coordinator }));
  return {
    user,
    // NGO mode: the app shows "Acting as {name}" for one of these.
    orgs,
    can_act_as: orgs.map(o => o.id),
    is_coordinator: orgs.some(o => o.is_coordinator),
  };
}

// ---------- organisations ----------

function createOrg(db, userId, { name, kind }, now) {
  const n = clean(name, 80);
  if (!n) fail(400, 'bad_name', 'Enter a name');
  if (!ORG_KINDS.includes(kind)) fail(400, 'bad_kind', 'Kind must be ngo or mosque');
  const orgId = id('org');
  db.prepare(`INSERT INTO orgs (id, name, kind, created_by, created_at) VALUES (?, ?, ?, ?, ?)`).run(orgId, n, kind, userId, now);
  db.prepare(`INSERT INTO memberships (org_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)`).run(orgId, userId, now);
  audit(db, orgId, now, userId, 'created', kind);
  return getOrg(db, orgId, userId);
}

/** Public fields for anyone; members also get their role and the member list. */
function getOrg(db, orgId, userId) {
  const o = orgWithReviewer(db, orgId);
  const out = publicOrg(o);
  const m = membership(db, orgId, userId);
  if (m) {
    out.my_role = m.role;
    out.is_coordinator = m.is_coordinator;
    out.verification = { status: o.status, reg_no: o.reg_no, details: o.details, applied_at: o.applied_at, review_note: o.review_note };
    out.members = db.prepare(`SELECT u.id, u.name, m.role, m.is_coordinator FROM memberships m
      JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY m.joined_at`).all(orgId)
      .map(r => ({ id: r.id, name: r.name, role: r.role, is_coordinator: !!r.is_coordinator }));
  }
  return out;
}

/** Throws unless userId may act for orgId ("Acting as {NGO}"). For T0 routes. */
function actingAs(db, userId, orgId) {
  getOrgRow(db, orgId);
  return membership(db, orgId, userId) || fail(403, 'not_member', 'You are not part of this organisation');
}

// ---------- invites and roles ----------

function createInvite(db, actorId, orgId, role, now) {
  getOrgRow(db, orgId);
  requireAdmin(db, orgId, actorId);
  const r = role || 'member';
  if (!ROLES.includes(r)) fail(400, 'bad_role', 'Role must be admin or member');
  const code = crypto.randomBytes(5).toString('hex').toUpperCase();
  db.prepare(`INSERT INTO org_invites (code, org_id, role, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(code, orgId, r, actorId, now, now + INVITE_TTL_MS);
  audit(db, orgId, now, actorId, 'invite_created', r);
  return { code, role: r, expires_at: now + INVITE_TTL_MS };
}

function acceptInvite(db, userId, code, now) {
  const inv = db.prepare('SELECT * FROM org_invites WHERE code = ?').get(String(code || '').toUpperCase());
  if (!inv) fail(404, 'invite_not_found', 'This invite code is not valid');
  if (inv.used_by) fail(409, 'invite_used', 'This invite was already used');
  if (inv.expires_at < now) fail(410, 'invite_expired', 'This invite has expired');
  if (membership(db, inv.org_id, userId)) fail(409, 'already_member', 'You are already in this organisation');
  db.prepare(`INSERT INTO memberships (org_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)`).run(inv.org_id, userId, inv.role, now);
  db.prepare('UPDATE org_invites SET used_by = ?, used_at = ? WHERE code = ?').run(userId, now, inv.code);
  audit(db, inv.org_id, now, userId, 'joined', inv.role);
  return getOrg(db, inv.org_id, userId);
}

function adminCount(db, orgId) {
  return Number(db.prepare(`SELECT COUNT(*) AS n FROM memberships WHERE org_id = ? AND role = 'admin'`).get(orgId).n);
}

function setRole(db, actorId, orgId, targetId, role, now) {
  getOrgRow(db, orgId);
  requireAdmin(db, orgId, actorId);
  if (!ROLES.includes(role)) fail(400, 'bad_role', 'Role must be admin or member');
  const m = membership(db, orgId, targetId) || fail(404, 'not_member', 'That person is not in this organisation');
  if (m.role === 'admin' && role === 'member' && adminCount(db, orgId) <= 1) {
    fail(409, 'last_admin', 'An organisation needs at least one admin');
  }
  db.prepare('UPDATE memberships SET role = ? WHERE org_id = ? AND user_id = ?').run(role, orgId, targetId);
  audit(db, orgId, now, actorId, 'role_set', `${targetId}:${role}`);
  return getOrg(db, orgId, actorId);
}

function removeMember(db, actorId, orgId, targetId, now) {
  getOrgRow(db, orgId);
  if (actorId !== targetId) requireAdmin(db, orgId, actorId);
  const m = membership(db, orgId, targetId) || fail(404, 'not_member', 'That person is not in this organisation');
  if (m.role === 'admin' && adminCount(db, orgId) <= 1) fail(409, 'last_admin', 'An organisation needs at least one admin');
  db.prepare('DELETE FROM memberships WHERE org_id = ? AND user_id = ?').run(orgId, targetId);
  audit(db, orgId, now, actorId, 'removed', targetId);
}

// ---------- mosque team coordinators ----------

function setCoordinator(db, actorId, orgId, targetId, on, now) {
  const o = getOrgRow(db, orgId);
  requireAdmin(db, orgId, actorId);
  if (o.kind !== 'mosque') fail(409, 'not_mosque', 'Only a mosque or surau group names coordinators');
  if (o.status !== 'verified') fail(409, 'not_verified', 'The group must be verified first');
  membership(db, orgId, targetId) || fail(404, 'not_member', 'That person is not in this organisation');
  db.prepare('UPDATE memberships SET is_coordinator = ? WHERE org_id = ? AND user_id = ?').run(on ? 1 : 0, orgId, targetId);
  audit(db, orgId, now, actorId, on ? 'coordinator_named' : 'coordinator_removed', targetId);
  return getOrg(db, orgId, actorId);
}

/**
 * For S6 and T0: may this user verify alerts, assign volunteers and close cases?
 * Needs coordinator status in a mosque group that is still verified.
 */
function isCoordinator(db, userId, orgId) {
  if (!userId) return false;
  const row = db.prepare(`SELECT 1 FROM memberships m JOIN orgs o ON o.id = m.org_id
    WHERE m.user_id = ? AND m.is_coordinator = 1 AND o.kind = 'mosque' AND o.status = 'verified'
    ${orgId ? 'AND o.id = ?' : ''} LIMIT 1`).get(...(orgId ? [userId, orgId] : [userId]));
  return !!row;
}

// ---------- verification (demo review) ----------

function applyForVerification(db, actorId, orgId, { reg_no, details }, now) {
  const o = getOrgRow(db, orgId);
  requireAdmin(db, orgId, actorId);
  if (o.status === 'verified') fail(409, 'already_verified', 'Already verified');
  if (o.status === 'under_review') fail(409, 'under_review', 'Already under review');
  const reg = clean(reg_no, 40);
  if (!reg) fail(400, 'bad_reg_no', 'Enter the registration number');
  db.prepare(`UPDATE orgs SET status = 'under_review', reg_no = ?, details = ?, applied_at = ? WHERE id = ?`)
    .run(reg, clean(details, 500) || null, now, orgId);
  audit(db, orgId, now, actorId, 'applied', reg);
  return getOrg(db, orgId, actorId);
}

function requireReviewer(db, userId) {
  const u = getUser(db, userId);
  if (!u || !u.is_reviewer) fail(403, 'not_reviewer', 'Only a reviewer can do this');
  return u;
}

function reviewQueue(db, reviewerId) {
  requireReviewer(db, reviewerId);
  return db.prepare(`SELECT o.id, o.name, o.kind, o.status, o.reg_no, o.details, o.applied_at, o.review_note,
      u.name AS applied_by FROM orgs o JOIN users u ON u.id = o.created_by
    WHERE o.status IN ('under_review','needs_info') ORDER BY o.applied_at`).all();
}

function review(db, reviewerId, orgId, { decision, note }, now) {
  requireReviewer(db, reviewerId);
  const o = getOrgRow(db, orgId);
  if (o.status !== 'under_review') fail(409, 'not_under_review', 'This organisation is not waiting for review');
  if (!['verified', 'needs_info'].includes(decision)) fail(400, 'bad_decision', 'Decision must be verified or needs_info');
  const n = clean(note, 300);
  if (decision === 'needs_info' && !n) fail(400, 'note_needed', 'Say what is missing');
  db.prepare(`UPDATE orgs SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?`)
    .run(decision, reviewerId, now, n || null, orgId);
  audit(db, orgId, now, reviewerId, 'reviewed', decision);
  return publicOrg(orgWithReviewer(db, orgId));
}

// ---------- programs: the server-side publish check ----------

/** { ok, reason } — the one place that decides who may post a program as an organisation. */
function canPublish(db, userId, orgId, type) {
  if (!PROGRAM_TYPES.includes(type)) return { ok: false, status: 400, reason: 'bad_type' };
  const o = db.prepare('SELECT status FROM orgs WHERE id = ?').get(orgId);
  if (!o) return { ok: false, status: 404, reason: 'org_not_found' };
  const m = membership(db, orgId, userId);
  if (!m) return { ok: false, status: 403, reason: 'not_member' };
  if (type === 'money') {
    if (o.status !== 'verified') return { ok: false, status: 403, reason: 'org_not_verified' };
    if (m.role !== 'admin') return { ok: false, status: 403, reason: 'not_admin' };
  }
  return { ok: true };
}

const PUBLISH_MESSAGES = {
  bad_type: 'Type must be money, goods, volunteers or event',
  org_not_found: 'No such organisation',
  not_member: 'You are not part of this organisation',
  org_not_verified: 'Money programs need a verified organisation',
  not_admin: 'Only an admin can publish a money program',
};

function publishProgram(db, userId, orgId, input, now) {
  const b = input || {};
  const check = canPublish(db, userId, orgId, b.type);
  if (!check.ok) fail(check.status, check.reason, PUBLISH_MESSAGES[check.reason]);
  const title = clean(b.title, 120);
  if (!title) fail(400, 'bad_title', 'Enter a title');
  const time = (v) => (Number.isFinite(v) ? v : null);
  const pid = id('prg');
  db.prepare(`INSERT INTO programs (id, org_id, type, title, goal, place, starts_at, ends_at, posted_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(pid, orgId, b.type, title, clean(String(b.goal ?? ''), 60) || null, clean(b.place, 120) || null,
      time(b.starts_at), time(b.ends_at), userId, now);
  audit(db, orgId, now, userId, 'program_published', `${pid}:${b.type}`);
  return getProgram(db, pid);
}

function getProgram(db, pid) {
  const p = db.prepare(`SELECT p.*, o.name AS org_name FROM programs p JOIN orgs o ON o.id = p.org_id WHERE p.id = ?`).get(pid);
  return p ? { ...p, posted_as: p.org_name } : null;
}

function listPrograms(db, orgId) {
  return db.prepare(`SELECT p.*, o.name AS org_name FROM programs p JOIN orgs o ON o.id = p.org_id
    WHERE p.org_id = ? ORDER BY p.created_at DESC`).all(orgId).map(p => ({ ...p, posted_as: p.org_name }));
}

module.exports = {
  ORG_KINDS, ROLES, PROGRAM_TYPES, STATUSES, AccessError,
  ensureSchema, signIn, signOut, userFromToken, makeReviewer, getUser, me,
  createOrg, getOrg, actingAs, createInvite, acceptInvite, setRole, removeMember,
  setCoordinator, isCoordinator, applyForVerification, reviewQueue, review,
  canPublish, publishProgram, getProgram, listPrograms,
};
