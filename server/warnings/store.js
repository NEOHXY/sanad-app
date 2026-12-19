'use strict';
// T9 · Flood warnings. Spec: docs/roles-and-flows.md "### T9", issue #18.
// - Only an admin of a verified organisation (T1, server/accounts) may publish.
// - A warning covers a circle (lat, lng, radius in metres). A phone outside it never gets it.
// - A warning ends by itself at ends_at (demo clock), or early when an admin of that org ends it.
// - Signed by the sender: a content digest plus the org that posted it. T20 swaps in a real signature.
// - Routes and closed roads are advice only. Follow Bomba and APM.
// Times are integer milliseconds from the demo clock.

const crypto = require('node:crypto');
const accounts = require('../accounts/store');

const LEVELS = ['watch', 'warning', 'danger']; // SANAD's own labels, not an official scale.
const ADVICE = {
  en: 'Advice only. Follow Bomba and APM.',
  bm: 'Nasihat sahaja. Ikut arahan Bomba dan APM.',
};
const MAX_RADIUS_M = 50000;
const MAX_HOURS = 72; // Demo cap so a warning can't be left on by mistake.

class WarningError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new WarningError(status, code, message); };

function ensureSchema(db) {
  accounts.ensureSchema(db); // orgs, memberships, users: owned by T1, created if not there yet
  db.exec(`
    CREATE TABLE IF NOT EXISTS flood_warnings (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      org_name TEXT NOT NULL,
      posted_by TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'flood',
      level TEXT NOT NULL CHECK (level IN ('watch','warning','danger')),
      title TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      radius_m REAL NOT NULL,
      closed_roads TEXT NOT NULL DEFAULT '[]',
      routes TEXT NOT NULL DEFAULT '[]',
      source_name TEXT NOT NULL,
      source_url TEXT,
      demo INTEGER NOT NULL DEFAULT 0,
      starts_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      ended_early_at INTEGER,
      digest TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS flood_warnings_ends ON flood_warnings (ends_at);
  `);
}

const clean = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const num = (v) => (v === '' || v == null ? NaN : Number(v));

function checkLatLng(lat, lng) {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) fail(400, 'bad_lat', 'lat must be a number from -90 to 90');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) fail(400, 'bad_lng', 'lng must be a number from -180 to 180');
}

/** Lines as [[lat, lng], ...], each with at least two points. */
function checkLines(lines, field) {
  if (lines == null) return [];
  if (!Array.isArray(lines) || lines.length > 20) fail(400, 'bad_' + field, field + ' must be a list of lines');
  return lines.map((line) => {
    const pts = Array.isArray(line) ? line : line && line.points;
    if (!Array.isArray(pts) || pts.length < 2 || pts.length > 100) fail(400, 'bad_' + field, 'Each line needs 2 to 100 points');
    const points = pts.map((p) => {
      const [lat, lng] = Array.isArray(p) ? p.map(Number) : [Number(p && p.lat), Number(p && p.lng)];
      checkLatLng(lat, lng);
      return [lat, lng];
    });
    return { name: clean(line && line.name, 80) || null, points };
  });
}

/** Metres between two points (haversine). */
function distanceM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function digestOf(w) {
  const body = JSON.stringify([w.id, w.org_id, w.type, w.level, w.title, w.message, w.lat, w.lng, w.radius_m,
    w.closed_roads, w.routes, w.source_name, w.source_url, w.starts_at, w.ends_at]);
  return crypto.createHash('sha256').update(body).digest('hex');
}

/** Who may publish for orgId. Uses T1: the org must be verified and the user one of its admins. */
function canPublish(db, userId, orgId) {
  if (!userId) return { ok: false, status: 401, reason: 'signed_out' };
  let o;
  try { o = accounts.getOrg(db, orgId, userId); } catch (e) {
    if (e.status === 404) return { ok: false, status: 404, reason: 'org_not_found' };
    throw e;
  }
  if (!o.my_role) return { ok: false, status: 403, reason: 'not_member' };
  if (o.status !== 'verified') return { ok: false, status: 403, reason: 'org_not_verified' };
  if (o.my_role !== 'admin') return { ok: false, status: 403, reason: 'not_admin' };
  return { ok: true, org: o };
}
const REASONS = {
  signed_out: 'Sign in first',
  org_not_found: 'No such organisation',
  not_member: 'You are not part of this organisation',
  org_not_verified: 'Only a verified organisation can post a flood warning',
  not_admin: 'Only an admin of the organisation can post a flood warning',
};

function publish(db, userId, input, now) {
  const b = input || {};
  const check = canPublish(db, userId, b.org_id);
  if (!check.ok) fail(check.status, check.reason, REASONS[check.reason]);
  const org = check.org;

  const level = b.level;
  if (!LEVELS.includes(level)) fail(400, 'bad_level', 'level must be watch, warning or danger');
  const title = clean(b.title, 120);
  if (!title) fail(400, 'bad_title', 'Enter a title');
  const area = b.area || {};
  const lat = num(area.lat), lng = num(area.lng), radius = num(area.radius_m);
  checkLatLng(lat, lng);
  if (!Number.isFinite(radius) || radius <= 0 || radius > MAX_RADIUS_M) fail(400, 'bad_radius', `radius_m must be 1 to ${MAX_RADIUS_M}`);
  const startsAt = b.starts_at == null ? now : num(b.starts_at);
  const endsAt = num(b.ends_at);
  if (!Number.isFinite(startsAt)) fail(400, 'bad_starts_at', 'starts_at must be a time in ms');
  if (!Number.isFinite(endsAt) || endsAt <= Math.max(now, startsAt)) fail(400, 'bad_ends_at', 'ends_at must be in the future');
  if (endsAt - startsAt > MAX_HOURS * 3600 * 1000) fail(400, 'bad_ends_at', `A warning lasts at most ${MAX_HOURS} hours`);

  // Source: who the information comes from. A demo sender gets a "(demo)" source; a real one must name it.
  const demo = /\(demo\)/i.test(org.name);
  const sourceName = clean(b.source_name, 120) || (demo ? 'SANAD demo data (demo)' : '');
  if (!sourceName) fail(400, 'source_needed', 'Name the official source of this warning');
  const sourceUrl = clean(b.source_url, 300) || null;
  if (sourceUrl && !/^https:\/\//.test(sourceUrl)) fail(400, 'bad_source_url', 'source_url must start with https://');

  const w = {
    id: 'fw_' + crypto.randomBytes(9).toString('base64url'),
    org_id: org.id, org_name: org.name, posted_by: userId, type: 'flood', level, title,
    message: clean(b.message, 1000), lat, lng, radius_m: radius,
    closed_roads: JSON.stringify(checkLines(b.closed_roads, 'closed_roads')),
    routes: JSON.stringify(checkLines(b.routes, 'routes')),
    source_name: sourceName, source_url: sourceUrl, demo: demo ? 1 : 0,
    starts_at: startsAt, ends_at: endsAt, created_at: now,
  };
  w.digest = digestOf(w);
  db.prepare(`INSERT INTO flood_warnings (id, org_id, org_name, posted_by, type, level, title, message, lat, lng, radius_m,
      closed_roads, routes, source_name, source_url, demo, starts_at, ends_at, digest, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(w.id, w.org_id, w.org_name, w.posted_by,
    w.type, w.level, w.title, w.message, w.lat, w.lng, w.radius_m, w.closed_roads, w.routes, w.source_name,
    w.source_url, w.demo, w.starts_at, w.ends_at, w.digest, w.created_at);
  return view(getRow(db, w.id), now);
}

function getRow(db, id) {
  return db.prepare('SELECT * FROM flood_warnings WHERE id = ?').get(String(id || '')) || fail(404, 'not_found', 'No such warning');
}

function isActive(r, now) {
  return r.ended_early_at == null && r.starts_at <= now && now < r.ends_at;
}

/** What a phone gets. `signed_by` names the org; `signature` lets T20 check the text was not changed. */
function view(r, now) {
  return {
    id: r.id,
    type: r.type,
    level: r.level,
    title: r.title,
    message: r.message,
    area: { shape: 'circle', lat: r.lat, lng: r.lng, radius_m: r.radius_m },
    closed_roads: JSON.parse(r.closed_roads),
    routes: JSON.parse(r.routes),
    advice: ADVICE,
    source: { name: r.source_name, url: r.source_url },
    demo: !!r.demo,
    signed_by: { org_id: r.org_id, org_name: r.org_name },
    signature: { alg: 'sha256-digest (demo, T20 will sign)', digest: r.digest },
    starts_at: r.starts_at,
    ends_at: r.ended_early_at != null ? Math.min(r.ends_at, r.ended_early_at) : r.ends_at,
    ended_early: r.ended_early_at != null,
    active: isActive(r, now),
  };
}

function get(db, id, now) { return view(getRow(db, id), now); }

/** Every warning in force now, newest first. */
function listActive(db, now) {
  return db.prepare(`SELECT * FROM flood_warnings WHERE ended_early_at IS NULL AND starts_at <= ? AND ends_at > ?
    ORDER BY created_at DESC`).all(now, now).map((r) => view(r, now));
}

/** Warnings in force now whose area covers (lat, lng), most severe first. The point is not stored. */
function activeAt(db, lat, lng, now) {
  const la = num(lat), ln = num(lng);
  checkLatLng(la, ln);
  const rank = { danger: 0, warning: 1, watch: 2 };
  return listActive(db, now)
    .filter((w) => distanceM(la, ln, w.area.lat, w.area.lng) <= w.area.radius_m)
    .sort((a, b) => rank[a.level] - rank[b.level]);
}

/** An admin of the org that posted it may end it early. */
function end(db, userId, id, now) {
  const r = getRow(db, id);
  const check = canPublish(db, userId, r.org_id);
  if (!check.ok) fail(check.status, check.reason, REASONS[check.reason]);
  if (!isActive(r, now) && r.starts_at <= now) fail(409, 'not_active', 'This warning has already ended');
  db.prepare('UPDATE flood_warnings SET ended_early_at = ? WHERE id = ?').run(now, r.id);
  return get(db, r.id, now);
}

/** True when the stored text still matches its digest. */
function verify(db, id) {
  const r = getRow(db, id);
  return digestOf(r) === r.digest;
}

// ---------- demo sender ----------
// A fictional verified organisation, set up through T1's own flow (apply, review). All names "(demo)".
const DEMO_PHONE = '0120000900';
function demoSender(db, now) {
  const existing = db.prepare(`SELECT o.id AS org_id, m.user_id FROM orgs o JOIN memberships m ON m.org_id = o.id
    JOIN users u ON u.id = m.user_id WHERE u.phone = ? AND m.role = 'admin' AND o.status = 'verified' LIMIT 1`).get(DEMO_PHONE);
  if (existing) return { org_id: existing.org_id, user_id: existing.user_id };
  const admin = accounts.signIn(db, { name: 'Flood desk (demo)', phone: DEMO_PHONE }, now).user;
  const reviewer = accounts.signIn(db, { name: 'Sanad review team (demo)', phone: '0120000901' }, now).user;
  accounts.makeReviewer(db, reviewer.id);
  const org = accounts.createOrg(db, admin.id, { name: 'Flood Watch Kampung Sungai (demo)', kind: 'ngo' }, now);
  accounts.applyForVerification(db, admin.id, org.id, { reg_no: 'DEMO-0000' }, now);
  accounts.review(db, reviewer.id, org.id, { decision: 'verified' }, now);
  return { org_id: org.id, user_id: admin.id };
}

/** One demo warning for the page and the video. A made-up event at a demo spot on the map, not a real alert. */
function seedDemo(db, now) {
  const s = demoSender(db, now);
  if (listActive(db, now).some((w) => w.demo)) return listActive(db, now).filter((w) => w.demo);
  return [publish(db, s.user_id, {
    org_id: s.org_id, level: 'warning',
    title: 'Flood warning: low streets by the river (demo)',
    message: 'Water may rise tonight. Move cars to high ground. Follow Bomba and APM. (demo)',
    area: { lat: 3.1390, lng: 101.6869, radius_m: 800 },
    closed_roads: [{ name: 'Riverside road (demo)', points: [[3.1372, 101.6830], [3.1402, 101.6905]] }],
    routes: [{ name: 'Way to higher ground (demo)', points: [[3.1390, 101.6869], [3.1440, 101.6880], [3.1480, 101.6900]] }],
    ends_at: now + 6 * 3600 * 1000,
  }, now)];
}

module.exports = {
  LEVELS, ADVICE, WarningError, ensureSchema, canPublish, publish, get, listActive, activeAt, end, verify,
  distanceM, demoSender, seedDemo, DEMO_PHONE,
};
