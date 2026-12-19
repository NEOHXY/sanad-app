// T2 · Safety profile: trusted contacts, medical ID, consent.
// Spec: issue #11, docs/roles-and-flows.md "### T2".
//
// Uses T1 (server/accounts) for users, sign-in and roles; it does not add its own auth.
// Works with better-sqlite3 or node:sqlite DatabaseSync (prepare().run/get/all and exec()).
//
// Rules this file enforces:
// - Two contact slots: default and backup. A contact gets alerts only after they accept.
// - Medical ID (blood type, allergies, conditions, medicines) goes only to the owner and to a
//   responder from a verified organisation who is assigned to the owner's case, and only when
//   the owner turned on "attach health needs".
// - The coordinator view never carries medical fields, and needs "share with mosque team".
// - Anyone else gets 403.

const crypto = require('crypto');
const accounts = require('../accounts/store');

const { AccessError } = accounts;
const fail = (status, code, message) => { throw new AccessError(status, code, message); };

const SLOTS = ['default', 'backup'];
const BLOOD_TYPES = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown'];
const CONSENTS = ['share_with_mosque_team', 'share_place_in_checkin', 'attach_health_needs'];
const MEDICAL_FIELDS = ['blood_type', 'allergies', 'conditions', 'medicines'];

function ensureSchema(db) {
  accounts.ensureSchema(db); // users, sessions, orgs, memberships (idempotent)
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile_contacts (
      owner_id TEXT NOT NULL,
      slot TEXT NOT NULL CHECK (slot IN ('default','backup')),
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','accepted','declined')),
      invite_code TEXT NOT NULL UNIQUE,
      contact_user_id TEXT,
      invited_at INTEGER NOT NULL,
      answered_at INTEGER,
      PRIMARY KEY (owner_id, slot)
    );
    CREATE TABLE IF NOT EXISTS profile_medical (
      owner_id TEXT PRIMARY KEY,
      blood_type TEXT NOT NULL DEFAULT '',
      allergies TEXT NOT NULL DEFAULT '',
      conditions TEXT NOT NULL DEFAULT '',
      medicines TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profile_consent (
      owner_id TEXT PRIMARY KEY,
      share_with_mosque_team INTEGER NOT NULL DEFAULT 0,
      share_place_in_checkin INTEGER NOT NULL DEFAULT 0,
      attach_health_needs INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profile_case_responders (
      owner_id TEXT NOT NULL,
      responder_id TEXT NOT NULL,
      case_ref TEXT NOT NULL,
      assigned_by TEXT NOT NULL,
      assigned_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, responder_id)
    );
  `);
}

// ---------- helpers ----------

function clean(s, max = 300) {
  return typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}
function normPhone(p) {
  const d = String(p ?? '').replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : '';
}
function requireUser(db, userId) {
  return (userId && accounts.getUser(db, userId)) || fail(404, 'user_not_found', 'No such person');
}
/** A responder is a member of an organisation that is verified right now. */
function isVerifiedResponder(db, userId) {
  return !!db.prepare(`SELECT 1 FROM memberships m JOIN orgs o ON o.id = m.org_id
    WHERE m.user_id = ? AND o.status = 'verified' LIMIT 1`).get(userId);
}
function assignment(db, ownerId, responderId) {
  return db.prepare('SELECT case_ref, assigned_at FROM profile_case_responders WHERE owner_id = ? AND responder_id = ?')
    .get(ownerId, responderId) || null;
}

function contacts(db, ownerId, { withCodes = false } = {}) {
  const rows = db.prepare('SELECT * FROM profile_contacts WHERE owner_id = ?').all(ownerId);
  const out = { default: null, backup: null };
  for (const r of rows) {
    out[r.slot] = {
      name: r.name, phone: r.phone, status: r.status,
      gets_alerts: r.status === 'accepted',
      invited_at: r.invited_at, answered_at: r.answered_at,
      ...(withCodes && r.status === 'invited' ? { invite_code: r.invite_code } : {}),
    };
  }
  return out;
}
function medical(db, ownerId) {
  const m = db.prepare('SELECT * FROM profile_medical WHERE owner_id = ?').get(ownerId);
  return m
    ? { blood_type: m.blood_type, allergies: m.allergies, conditions: m.conditions, medicines: m.medicines, updated_at: m.updated_at }
    : { blood_type: '', allergies: '', conditions: '', medicines: '', updated_at: null };
}
function consent(db, ownerId) {
  const c = db.prepare('SELECT * FROM profile_consent WHERE owner_id = ?').get(ownerId);
  const out = {};
  for (const k of CONSENTS) out[k] = !!(c && c[k]);
  return out;
}

// ---------- owner ----------

function ownProfile(db, userId) {
  const user = requireUser(db, userId);
  return {
    user: { id: user.id, name: user.name },
    contacts: contacts(db, userId, { withCodes: true }),
    medical: medical(db, userId),
    consent: consent(db, userId),
  };
}

/** Set a contact slot. A new or changed contact starts as "invited" and gets no alerts yet. */
function setContact(db, ownerId, slot, { name, phone }, now) {
  requireUser(db, ownerId);
  if (!SLOTS.includes(slot)) fail(400, 'bad_slot', 'Slot is default or backup');
  const n = clean(name, 60);
  const p = normPhone(phone);
  if (!n) fail(400, 'bad_name', 'Enter the contact\'s name');
  if (!p) fail(400, 'bad_phone', 'Enter the contact\'s phone number');
  const other = db.prepare('SELECT phone FROM profile_contacts WHERE owner_id = ? AND slot != ?').get(ownerId, slot);
  if (other && other.phone === p) fail(409, 'same_contact', 'Default and backup must be different people');
  const code = crypto.randomBytes(9).toString('base64url');
  db.prepare(`INSERT INTO profile_contacts (owner_id, slot, name, phone, status, invite_code, contact_user_id, invited_at, answered_at)
    VALUES (?, ?, ?, ?, 'invited', ?, NULL, ?, NULL)
    ON CONFLICT(owner_id, slot) DO UPDATE SET name = excluded.name, phone = excluded.phone, status = 'invited',
      invite_code = excluded.invite_code, contact_user_id = NULL, invited_at = excluded.invited_at, answered_at = NULL`)
    .run(ownerId, slot, n, p, code, now);
  return ownProfile(db, ownerId);
}

function removeContact(db, ownerId, slot) {
  if (!SLOTS.includes(slot)) fail(400, 'bad_slot', 'Slot is default or backup');
  db.prepare('DELETE FROM profile_contacts WHERE owner_id = ? AND slot = ?').run(ownerId, slot);
  return ownProfile(db, ownerId);
}

/** The invited person answers. They must be signed in, and their phone must match the invite. */
function answerInvite(db, userId, code, accept, now) {
  const user = requireUser(db, userId);
  const row = db.prepare('SELECT * FROM profile_contacts WHERE invite_code = ?').get(String(code || ''));
  if (!row) fail(404, 'invite_not_found', 'No such invite');
  if (row.owner_id === userId) fail(400, 'own_invite', 'You can\'t be your own contact');
  if (row.phone !== user.phone) fail(403, 'not_invitee', 'This invite was sent to another phone number');
  if (row.status !== 'invited') fail(409, 'already_answered', 'This invite was already answered');
  db.prepare('UPDATE profile_contacts SET status = ?, contact_user_id = ?, answered_at = ? WHERE owner_id = ? AND slot = ?')
    .run(accept ? 'accepted' : 'declined', userId, now, row.owner_id, row.slot);
  const owner = accounts.getUser(db, row.owner_id);
  return { owner: { id: owner.id, name: owner.name }, slot: row.slot, status: accept ? 'accepted' : 'declined' };
}

function setMedical(db, ownerId, body, now) {
  requireUser(db, ownerId);
  const cur = medical(db, ownerId);
  const next = { ...cur };
  if (body.blood_type !== undefined) {
    if (!BLOOD_TYPES.includes(body.blood_type)) fail(400, 'bad_blood_type', 'Unknown blood type');
    next.blood_type = body.blood_type;
  }
  for (const k of ['allergies', 'conditions', 'medicines']) if (body[k] !== undefined) next[k] = clean(body[k]);
  db.prepare(`INSERT INTO profile_medical (owner_id, blood_type, allergies, conditions, medicines, updated_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(owner_id) DO UPDATE SET blood_type = excluded.blood_type,
    allergies = excluded.allergies, conditions = excluded.conditions, medicines = excluded.medicines, updated_at = excluded.updated_at`)
    .run(ownerId, next.blood_type, next.allergies, next.conditions, next.medicines, now);
  return ownProfile(db, ownerId);
}

function setConsent(db, ownerId, body, now) {
  requireUser(db, ownerId);
  const next = consent(db, ownerId);
  for (const k of CONSENTS) {
    if (body[k] === undefined) continue;
    if (typeof body[k] !== 'boolean') fail(400, 'bad_consent', `${k} must be true or false`);
    next[k] = body[k];
  }
  db.prepare(`INSERT INTO profile_consent (owner_id, share_with_mosque_team, share_place_in_checkin, attach_health_needs, updated_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(owner_id) DO UPDATE SET share_with_mosque_team = excluded.share_with_mosque_team,
    share_place_in_checkin = excluded.share_place_in_checkin, attach_health_needs = excluded.attach_health_needs, updated_at = excluded.updated_at`)
    .run(ownerId, +next.share_with_mosque_team, +next.share_place_in_checkin, +next.attach_health_needs, now);
  return ownProfile(db, ownerId);
}

// ---------- others ----------

/**
 * Coordinator view: who to call and what the person agreed to. Never medical fields.
 * Needs a verified mosque coordinator (T1) and the owner's "share with mosque team".
 */
function coordinatorView(db, viewerId, ownerId) {
  const owner = requireUser(db, ownerId);
  if (!accounts.isCoordinator(db, viewerId)) fail(403, 'not_coordinator', 'Only a mosque team coordinator can see this');
  const c = consent(db, ownerId);
  if (!c.share_with_mosque_team) fail(403, 'no_consent', 'This person has not agreed to share with the mosque team');
  const all = contacts(db, ownerId);
  const accepted = {};
  for (const s of SLOTS) accepted[s] = all[s] && all[s].gets_alerts ? { name: all[s].name, phone: all[s].phone } : null;
  return {
    user: { id: owner.id, name: owner.name },
    contacts: accepted,
    consent: c,
    // Only says whether a responder will see health needs; the needs themselves stay out.
    health_needs_shared_with_responder: c.attach_health_needs,
  };
}

/** A coordinator puts a responder from a verified organisation on this person's case. */
function assignResponder(db, coordinatorId, ownerId, { responder_id, case_ref }, now) {
  requireUser(db, ownerId);
  if (!accounts.isCoordinator(db, coordinatorId)) fail(403, 'not_coordinator', 'Only a mosque team coordinator can assign');
  requireUser(db, responder_id);
  if (!isVerifiedResponder(db, responder_id)) fail(400, 'not_verified_responder', 'That person is not in a verified organisation');
  const ref = clean(case_ref, 60);
  if (!ref) fail(400, 'bad_case_ref', 'Give the case (incident) ID');
  db.prepare(`INSERT INTO profile_case_responders (owner_id, responder_id, case_ref, assigned_by, assigned_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(owner_id, responder_id) DO UPDATE SET case_ref = excluded.case_ref,
    assigned_by = excluded.assigned_by, assigned_at = excluded.assigned_at`)
    .run(ownerId, responder_id, ref, coordinatorId, now);
  return { owner_id: ownerId, responder_id, case_ref: ref, assigned_at: now };
}

function unassignResponder(db, coordinatorId, ownerId, responderId) {
  if (!accounts.isCoordinator(db, coordinatorId)) fail(403, 'not_coordinator', 'Only a mosque team coordinator can unassign');
  db.prepare('DELETE FROM profile_case_responders WHERE owner_id = ? AND responder_id = ?').run(ownerId, responderId);
  return { ok: true };
}

/**
 * GET a profile by id. Owner: everything. Assigned verified responder: contacts, plus medical
 * only if the owner turned on "attach health needs". Anyone else: 403.
 */
function viewProfile(db, viewerId, ownerId) {
  if (viewerId && viewerId === ownerId) return { view: 'owner', ...ownProfile(db, ownerId) };
  const owner = requireUser(db, ownerId);
  const a = viewerId && assignment(db, ownerId, viewerId);
  if (!a || !isVerifiedResponder(db, viewerId)) fail(403, 'forbidden', 'You can\'t see this profile');
  const c = consent(db, ownerId);
  const all = contacts(db, ownerId);
  const accepted = {};
  for (const s of SLOTS) accepted[s] = all[s] && all[s].gets_alerts ? { name: all[s].name, phone: all[s].phone } : null;
  return {
    view: 'responder',
    case_ref: a.case_ref,
    user: { id: owner.id, name: owner.name },
    contacts: accepted,
    medical: c.attach_health_needs ? medical(db, ownerId) : null,
  };
}

/** For SOS / check-in (T4–T6, T10): who may be alerted. Only contacts who accepted. */
function alertContacts(db, ownerId) {
  return db.prepare(`SELECT slot, name, phone FROM profile_contacts
    WHERE owner_id = ? AND status = 'accepted' ORDER BY CASE slot WHEN 'default' THEN 0 ELSE 1 END`).all(ownerId)
    .map(r => ({ slot: r.slot, name: r.name, phone: r.phone }));
}

module.exports = {
  SLOTS, BLOOD_TYPES, CONSENTS, MEDICAL_FIELDS,
  ensureSchema, ownProfile, setContact, removeContact, answerInvite, setMedical, setConsent,
  coordinatorView, assignResponder, unassignResponder, viewProfile, alertContacts, isVerifiedResponder,
  consent, medical, // read-only, for T10/T11 (check-in place consent, health for the org on the case)
};
