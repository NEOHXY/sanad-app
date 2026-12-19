'use strict';
// T10 · Flood check-in. Spec: docs/roles-and-flows.md "### T10".
// - "I'm safe" (optionally "and can help": boat, car, space, food) or "I need help"
//   (urgency, who is with you, health needs, water level).
// - Never waits for sign-in: a person is their T1 user id, or else a device id the phone makes once.
// - Place is kept only with consent: share_place on this answer, or (signed in) T2's "share my place in a
//   check-in" unless this answer says share_place: false. Health typed here only with share_health.
// - A signed-in person's T2 medical ID is never copied here; T11 reads it live for the org on the case,
//   only while T2's "attach health needs" is on.
// - Family see each other's last answer. No answer shows "No answer yet", never "Safe".
// - Offline: the phone keeps the answer and sends it later with the same client_id; a resend is not a new answer.
// - Exact place and health go only to verified responders (a member of a verified T1 organisation).
//   The public sees area totals only.
// Times are integer milliseconds from the demo clock.

const crypto = require('node:crypto');
const accounts = require('../accounts/store');
const warnings = require('../warnings/store');
const profile = require('../profile/store');

const STATUSES = ['safe', 'need_help'];
const URGENCY = ['now', 'today', 'can_wait'];
const WATER = ['none', 'ankle', 'knee', 'waist', 'chest', 'above_head'];
const HEALTH = ['asthma', 'diabetes', 'heart', 'mobility', 'pregnancy', 'dialysis', 'medicine', 'other'];
const OFFERS = ['boat', 'car', 'space', 'food', 'other'];
const WITH = ['adults', 'children', 'elderly', 'disabled'];
const NO_ANSWER = { en: 'No answer yet', bm: 'Belum menjawab' };
const MAX_LATE_MS = 7 * 24 * 3600 * 1000; // An offline answer older than this is refused (demo choice).

class CheckinError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new CheckinError(status, code, message); };
const clean = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const newId = (p) => p + '_' + crypto.randomBytes(9).toString('base64url');

function ensureSchema(db) {
  warnings.ensureSchema(db); // also T1's tables
  profile.ensureSchema(db);  // T2 contacts, medical ID, consent
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkins (
      id TEXT PRIMARY KEY,
      person TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      client_id TEXT,
      status TEXT NOT NULL CHECK (status IN ('safe','need_help')),
      urgency TEXT,
      with_json TEXT NOT NULL DEFAULT '{}',
      health_json TEXT,
      water TEXT,
      offers_json TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      lat REAL,
      lng REAL,
      warning_ids TEXT NOT NULL DEFAULT '[]',
      answered_at INTEGER NOT NULL,
      received_at INTEGER NOT NULL,
      UNIQUE (person, client_id)
    );
    CREATE INDEX IF NOT EXISTS checkins_person ON checkins (person, answered_at);
    CREATE TABLE IF NOT EXISTS checkin_families (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checkin_family_members (
      family_id TEXT NOT NULL REFERENCES checkin_families(id),
      person TEXT NOT NULL,
      name TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (family_id, person)
    );
  `);
}

/** Who is asking: the signed-in user, else the phone's device id. */
function personOf(user, deviceId) {
  if (user) return 'usr:' + user.id;
  const d = clean(deviceId, 80);
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(d)) return null;
  return 'dev:' + d;
}

function pick(v, list, field, required) {
  if (v == null || v === '') { if (required) fail(400, 'bad_' + field, `${field} is required`); return null; }
  if (!list.includes(v)) fail(400, 'bad_' + field, `${field} must be one of ${list.join(', ')}`);
  return v;
}
function pickMany(v, list, field) {
  if (v == null) return [];
  if (!Array.isArray(v) || v.some((x) => !list.includes(x))) fail(400, 'bad_' + field, `${field} must be from ${list.join(', ')}`);
  return [...new Set(v)];
}

/** Save one answer. Same (person, client_id) again returns the first one: offline resends are safe. */
function checkIn(db, person, input, now) {
  if (!person) fail(400, 'no_person', 'Send a device_id or sign in');
  const b = input || {};
  const clientId = b.client_id == null ? null : clean(String(b.client_id), 80) || null;
  if (clientId) {
    const dup = db.prepare('SELECT * FROM checkins WHERE person = ? AND client_id = ?').get(person, clientId);
    if (dup) return { ...ownView(dup), duplicate: true };
  }
  const status = pick(b.status, STATUSES, 'status', true);
  const answeredAt = b.answered_at == null ? now : Number(b.answered_at);
  // A phone clock ahead of the server (or of the demo clock) is clamped to now below.
  if (!Number.isFinite(answeredAt) || answeredAt < now - MAX_LATE_MS) {
    fail(400, 'bad_answered_at', 'answered_at must be the time on the phone when the answer was made');
  }

  const row = {
    id: newId('ci'), person, name: clean(b.name, 60), client_id: clientId, status,
    urgency: null, with_json: '{}', health_json: null, water: null, offers_json: '[]',
    note: clean(b.note, 500), lat: null, lng: null, warning_ids: '[]',
    answered_at: Math.min(answeredAt, now), received_at: now,
  };
  if (status === 'need_help') {
    row.urgency = pick(b.urgency, URGENCY, 'urgency', true);
    row.water = pick(b.water, WATER, 'water', false);
    const w = {};
    for (const k of WITH) {
      const n = b.with && b.with[k] != null ? Number(b.with[k]) : 0;
      if (!Number.isInteger(n) || n < 0 || n > 50) fail(400, 'bad_with', `with.${k} must be 0 to 50`);
      if (n) w[k] = n;
    }
    row.with_json = JSON.stringify(w);
    if (b.share_health === true) {
      const h = b.health || {};
      row.health_json = JSON.stringify({ needs: pickMany(h.needs, HEALTH, 'health'), note: clean(h.note, 300) });
    }
  } else {
    row.offers_json = JSON.stringify(pickMany(b.offers, OFFERS, 'offers'));
  }
  const userId = person.startsWith('usr:') ? person.slice(4) : null;
  const standing = userId ? profile.consent(db, userId).share_place_in_checkin : false;
  if (!row.name && userId) row.name = (accounts.getUser(db, userId) || {}).name || '';
  if ((b.share_place === true || (standing && b.share_place !== false)) && b.place) {
    const lat = Number(b.place.lat), lng = Number(b.place.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      fail(400, 'bad_place', 'place needs lat and lng');
    }
    row.lat = lat; row.lng = lng;
    row.warning_ids = JSON.stringify(warnings.activeAt(db, lat, lng, now).map((x) => x.id));
  }
  db.prepare(`INSERT INTO checkins (id, person, name, client_id, status, urgency, with_json, health_json, water, offers_json,
      note, lat, lng, warning_ids, answered_at, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(row.id, row.person, row.name, row.client_id, row.status, row.urgency, row.with_json, row.health_json, row.water,
      row.offers_json, row.note, row.lat, row.lng, row.warning_ids, row.answered_at, row.received_at);
  return ownView(row);
}

function lastOf(db, person) {
  return db.prepare('SELECT * FROM checkins WHERE person = ? ORDER BY answered_at DESC, received_at DESC LIMIT 1').get(person);
}

/** What the person who answered sees: everything they sent. */
function ownView(r) {
  return {
    id: r.id, client_id: r.client_id, status: r.status, urgency: r.urgency, with: JSON.parse(r.with_json),
    health: r.health_json ? JSON.parse(r.health_json) : null, water: r.water, offers: JSON.parse(r.offers_json),
    note: r.note, place: r.lat == null ? null : { lat: r.lat, lng: r.lng }, warning_ids: JSON.parse(r.warning_ids),
    answered_at: r.answered_at, received_at: r.received_at,
  };
}

// ---------- family board ----------

function createFamily(db, person, { name, member_name }, now) {
  if (!person) fail(400, 'no_person', 'Send a device_id or sign in');
  const n = clean(name, 60) || 'Family';
  const fam = { id: newId('fam'), code: crypto.randomBytes(4).toString('hex').toUpperCase() };
  db.prepare('INSERT INTO checkin_families (id, name, code, created_by, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(fam.id, n, fam.code, person, now);
  db.prepare('INSERT INTO checkin_family_members (family_id, person, name, joined_at) VALUES (?, ?, ?, ?)')
    .run(fam.id, person, clean(member_name, 60) || 'Me', now);
  return { id: fam.id, name: n, code: fam.code };
}

function joinFamily(db, person, code, { member_name }, now) {
  if (!person) fail(400, 'no_person', 'Send a device_id or sign in');
  const fam = db.prepare('SELECT * FROM checkin_families WHERE code = ?').get(clean(String(code || ''), 20).toUpperCase())
    || fail(404, 'family_not_found', 'No family with that code');
  const name = clean(member_name, 60);
  if (!name) fail(400, 'bad_name', 'Enter your name');
  db.prepare(`INSERT INTO checkin_family_members (family_id, person, name, joined_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (family_id, person) DO UPDATE SET name = excluded.name`).run(fam.id, person, name, now);
  return { id: fam.id, name: fam.name };
}

/** Each member's last answer. Family see status, urgency, water, offers and when; not health or exact place. */
function familyBoard(db, person, familyId) {
  const fam = db.prepare('SELECT * FROM checkin_families WHERE id = ?').get(String(familyId || ''))
    || fail(404, 'family_not_found', 'No such family');
  const me = person && db.prepare('SELECT 1 FROM checkin_family_members WHERE family_id = ? AND person = ?').get(fam.id, person);
  if (!me) fail(403, 'not_in_family', 'Only family members can see this board');
  const members = db.prepare('SELECT person, name FROM checkin_family_members WHERE family_id = ? ORDER BY joined_at')
    .all(fam.id).map((m) => memberRow(db, m.person, m.name, person));
  return { id: fam.id, name: fam.name, code: fam.code, members };
}

function memberRow(db, memberPerson, name, viewer) {
      const last = lastOf(db, memberPerson);
      return {
        name,
        is_me: memberPerson === viewer,
        answer: last ? {
          status: last.status, urgency: last.urgency, water: last.water, offers: JSON.parse(last.offers_json),
          note: last.note, place_shared: last.lat != null, answered_at: last.answered_at,
        } : null,
        // The app shows this label. A member with no answer is never shown as safe.
        label: last ? (last.status === 'safe' ? { en: 'Safe', bm: 'Selamat' } : { en: 'Needs help', bm: 'Perlukan bantuan' }) : NO_ANSWER,
      };
}

/** Health for a check-in: what was typed with share_health, plus T2's medical ID while "attach health needs" is on. */
function caseHealth(db, answer) {
  const typed = answer.health || null;
  const userId = answer.person && answer.person.startsWith('usr:') ? answer.person.slice(4) : null;
  const medical = userId && profile.consent(db, userId).attach_health_needs ? profile.medical(db, userId) : null;
  return typed || medical ? { typed, medical_id: medical } : null;
}

/**
 * Family board from T2 trusted contacts (signed in): me, the people I added who accepted, and the
 * people who added me and whom I accepted. Same fields and "No answer yet" rule as the group board.
 */
function contactsBoard(db, userId) {
  if (!userId) fail(401, 'signed_out', 'Sign in first');
  const me = accounts.getUser(db, userId) || fail(401, 'signed_out', 'Sign in first');
  const people = new Map([[me.id, me.name]]);
  for (const r of db.prepare(`SELECT contact_user_id AS id, name FROM profile_contacts
      WHERE owner_id = ? AND status = 'accepted' AND contact_user_id IS NOT NULL`).all(userId)) people.set(r.id, r.name);
  for (const r of db.prepare(`SELECT c.owner_id AS id, u.name FROM profile_contacts c JOIN users u ON u.id = c.owner_id
      WHERE c.contact_user_id = ? AND c.status = 'accepted'`).all(userId)) if (!people.has(r.id)) people.set(r.id, r.name);
  return {
    source: 't2_contacts',
    members: [...people].map(([id, name]) => memberRow(db, 'usr:' + id, name, 'usr:' + userId)),
  };
}

// ---------- responders ----------

/** A verified responder: signed in and a member of a verified organisation (T1). */
function isVerifiedResponder(db, user) {
  if (!user) return false;
  return accounts.me(db, user.id).orgs.some((o) => o.status === 'verified');
}

/**
 * Responder map: each person's last answer that has a shared place. Health only here.
 * Need help first (urgency now → can_wait), then offers of help as resources.
 */
function responderMap(db, user, { warningId } = {}) {
  if (!user) fail(401, 'signed_out', 'Sign in first');
  if (!isVerifiedResponder(db, user)) fail(403, 'not_verified_responder', 'Only verified responders can see the map');
  const rows = db.prepare(`SELECT c.* FROM checkins c JOIN (
      SELECT person, MAX(answered_at) AS t FROM checkins GROUP BY person) l ON l.person = c.person AND l.t = c.answered_at
    WHERE c.lat IS NOT NULL`).all();
  const rank = { now: 0, today: 1, can_wait: 2 };
  const pts = rows
    .filter((r) => !warningId || JSON.parse(r.warning_ids).includes(warningId))
    .map((r) => ({ ...ownView(r), name: r.name, health: null })); // health: only on T11, for the org on the case
  return {
    advice: warnings.ADVICE,
    needs: pts.filter((p) => p.status === 'need_help').sort((a, b) => rank[a.urgency] - rank[b.urgency] || a.answered_at - b.answered_at),
    resources: pts.filter((p) => p.status === 'safe' && p.offers.length)
      .map(({ id, name, offers, note, place, answered_at }) => ({ id, name, offers, note, place, answered_at })),
  };
}

/** Each person's latest answer, as full rows (internal: callers decide what to show). */
function latestAnswers(db) {
  return db.prepare(`SELECT c.* FROM checkins c JOIN (
      SELECT person, MAX(answered_at) AS t FROM checkins GROUP BY person) l ON l.person = c.person AND l.t = c.answered_at`)
    .all().map((r) => ({ ...ownView(r), name: r.name, person: r.person }));
}

/** Public totals per warning: no names, places or health. */
function totals(db, warningId) {
  const rows = db.prepare(`SELECT c.status, c.offers_json, c.warning_ids FROM checkins c JOIN (
      SELECT person, MAX(answered_at) AS t FROM checkins GROUP BY person) l ON l.person = c.person AND l.t = c.answered_at`).all();
  const out = { safe: 0, need_help: 0, can_help: 0 };
  for (const r of rows) {
    if (warningId && !JSON.parse(r.warning_ids).includes(warningId)) continue;
    out[r.status] += 1;
    if (r.status === 'safe' && JSON.parse(r.offers_json).length) out.can_help += 1;
  }
  return { warning_id: warningId || null, ...out };
}

module.exports = {
  STATUSES, URGENCY, WATER, HEALTH, OFFERS, WITH, NO_ANSWER, CheckinError,
  ensureSchema, personOf, checkIn, latestAnswers, caseHealth, createFamily, joinFamily, familyBoard, contactsBoard, isVerifiedResponder, responderMap, totals,
};
