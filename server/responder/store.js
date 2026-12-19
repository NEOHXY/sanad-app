'use strict';
// T11 · Responder map. Spec: docs/roles-and-flows.md "### T11".
// - Pins: people who need help, people who are safe, and resources (relief centres, supply points, offers).
// - A list sorted by urgency with Assign. One organisation holds a need at a time.
// - "Near me" is computed on the server, by distance.
// - Verified responders (T10 rule: a member of a verified T1 organisation) see names and exact places.
//   Health only for the organisation that took the case (T2 rule: health only to verified responders on the case).
//   The public sees area totals only: ~1 km cells, no names, no exact places, small counts hidden.
// Advice only. Follow Bomba and APM.

const crypto = require('node:crypto');
const accounts = require('../accounts/store');
const warnings = require('../warnings/store');
const checkin = require('../checkin/store');

const PLACE_KINDS = ['relief_centre', 'supply_point'];
const PLACE_STATUS = ['open', 'full', 'closed'];
const CELL_DEG = 0.01;   // about 1.1 km of latitude
const MIN_SHOWN = 3;     // a public cell count below this shows as "fewer than 3"
const URGENCY_RANK = { now: 0, today: 1, can_wait: 2 };

class ResponderError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new ResponderError(status, code, message); };
const clean = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');

function ensureSchema(db) {
  checkin.ensureSchema(db); // also T9 and T1 tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS responder_places (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('relief_centre','supply_point')),
      name TEXT NOT NULL,
      area TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','full','closed')),
      source_name TEXT NOT NULL,
      demo INTEGER NOT NULL DEFAULT 0,
      org_id TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS responder_assignments (
      checkin_id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      org_name TEXT NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('assigned','done')),
      at INTEGER NOT NULL
    );
  `);
}

/** The verified org a responder acts for: the one asked for, or their first verified org. */
function responderOrg(db, user, orgId) {
  if (!user) fail(401, 'signed_out', 'Sign in first');
  const orgs = accounts.me(db, user.id).orgs.filter((o) => o.status === 'verified');
  if (!orgs.length) fail(403, 'not_verified_responder', 'Only verified responders can do this');
  if (!orgId) return orgs[0];
  return orgs.find((o) => o.id === orgId) || fail(403, 'not_verified_responder', 'You are not a member of that verified organisation');
}

function checkLatLng(lat, lng) {
  const la = Number(lat), ln = Number(lng);
  if (lat === '' || lat == null || !Number.isFinite(la) || la < -90 || la > 90) fail(400, 'bad_lat', 'lat must be -90 to 90');
  if (lng === '' || lng == null || !Number.isFinite(ln) || ln < -180 || ln > 180) fail(400, 'bad_lng', 'lng must be -180 to 180');
  return [la, ln];
}

// ---------- places (relief centres, supply points) ----------

function addPlace(db, user, input, now) {
  const b = input || {};
  const org = responderOrg(db, user, b.org_id);
  if (!PLACE_KINDS.includes(b.kind)) fail(400, 'bad_kind', 'kind must be relief_centre or supply_point');
  const name = clean(b.name, 80);
  if (!name) fail(400, 'bad_name', 'Enter a name');
  const [lat, lng] = checkLatLng(b.lat, b.lng);
  const status = b.status == null ? 'open' : b.status;
  if (!PLACE_STATUS.includes(status)) fail(400, 'bad_status', 'status must be open, full or closed');
  const demo = /\(demo\)/i.test(org.name);
  const source = clean(b.source_name, 120) || (demo ? 'SANAD demo data (demo)' : '');
  if (!source) fail(400, 'source_needed', 'Name the official source of this place');
  const id = 'pl_' + crypto.randomBytes(6).toString('base64url');
  db.prepare(`INSERT INTO responder_places (id, kind, name, area, lat, lng, status, source_name, demo, org_id, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, b.kind, name, clean(b.area, 80), lat, lng, status, source, demo ? 1 : 0, org.id, now);
  return placeView(db.prepare('SELECT * FROM responder_places WHERE id = ?').get(id));
}

function setPlaceStatus(db, user, id, status, now) {
  responderOrg(db, user);
  if (!PLACE_STATUS.includes(status)) fail(400, 'bad_status', 'status must be open, full or closed');
  const r = db.prepare('SELECT * FROM responder_places WHERE id = ?').get(String(id || '')) || fail(404, 'not_found', 'No such place');
  db.prepare('UPDATE responder_places SET status = ?, updated_at = ? WHERE id = ?').run(status, now, r.id);
  return placeView({ ...r, status, updated_at: now });
}

/** Relief centres and supply points are public facilities, so their place is public. */
function placeView(r) {
  return { id: r.id, kind: r.kind, name: r.name, area: r.area, place: { lat: r.lat, lng: r.lng }, status: r.status,
    source: r.source_name, demo: !!r.demo, updated_at: r.updated_at };
}
function listPlaces(db) {
  return db.prepare('SELECT * FROM responder_places ORDER BY kind, name').all().map(placeView);
}

// ---------- assign ----------

function assignmentOf(db, checkinId) {
  return db.prepare('SELECT * FROM responder_assignments WHERE checkin_id = ?').get(checkinId);
}

function assign(db, user, checkinId, { org_id } = {}, now) {
  const org = responderOrg(db, user, org_id);
  const c = checkin.latestAnswers(db).find((x) => x.id === checkinId);
  if (!c) fail(404, 'not_found', 'No such check-in, or the person has answered again since');
  if (c.status !== 'need_help') fail(409, 'not_need_help', 'This person is not asking for help');
  const a = assignmentOf(db, c.id);
  if (a && a.org_id !== org.id) fail(409, 'taken', `Assigned to ${a.org_name}`);
  db.prepare(`INSERT INTO responder_assignments (checkin_id, org_id, org_name, user_id, status, at) VALUES (?, ?, ?, ?, 'assigned', ?)
    ON CONFLICT (checkin_id) DO UPDATE SET user_id = excluded.user_id, status = 'assigned', at = excluded.at`)
    .run(c.id, org.id, org.name, user.id, now);
  return assignView(assignmentOf(db, c.id));
}

function setAssignment(db, user, checkinId, action, now) {
  const a = assignmentOf(db, String(checkinId || '')) || fail(404, 'not_assigned', 'Not assigned');
  responderOrg(db, user, a.org_id); // only the holding org
  if (action === 'release') db.prepare('DELETE FROM responder_assignments WHERE checkin_id = ?').run(a.checkin_id);
  else db.prepare(`UPDATE responder_assignments SET status = 'done', at = ? WHERE checkin_id = ?`).run(now, a.checkin_id);
  return action === 'release' ? null : assignView(assignmentOf(db, a.checkin_id));
}

function assignView(a) {
  return a ? { org_id: a.org_id, org_name: a.org_name, status: a.status, at: a.at } : null;
}

// ---------- responder map and near me ----------

/**
 * Everything a verified responder sees. Health (typed with the answer, plus T2's medical ID while
 * "attach health needs" is on) only on a need the viewer's own organisation has taken: "on the case".
 */
function responderMap(db, user, { warningId } = {}, now) {
  responderOrg(db, user);
  const mine = new Set(accounts.me(db, user.id).orgs.filter((o) => o.status === 'verified').map((o) => o.id));
  const answers = checkin.latestAnswers(db).filter((a) => a.place && (!warningId || a.warning_ids.includes(warningId)));
  const needs = answers.filter((a) => a.status === 'need_help')
    .map(({ person, ...a }) => {
      const as = assignmentOf(db, a.id);
      const onCase = !!(as && mine.has(as.org_id) && as.status === 'assigned');
      const health = checkin.caseHealth(db, { ...a, person });
      return { kind: 'need_help', ...a, health: onCase ? health : null, has_health_info: !!health,
        waiting_ms: now - a.answered_at, assigned: assignView(as) };
    })
    .sort((x, y) => (x.assigned && x.assigned.status === 'done') - (y.assigned && y.assigned.status === 'done')
      || URGENCY_RANK[x.urgency] - URGENCY_RANK[y.urgency] || x.answered_at - y.answered_at);
  const safe = answers.filter((a) => a.status === 'safe')
    .map(({ id, name, offers, note, place, answered_at }) => ({ kind: offers.length ? 'offer' : 'safe', id, name, offers, note, place, answered_at }));
  return {
    advice: warnings.ADVICE,
    needs,
    safe: safe.filter((s) => s.kind === 'safe'),
    resources: [...listPlaces(db), ...safe.filter((s) => s.kind === 'offer')],
    warnings: warnings.listActive(db, now),
  };
}

/** Pins within radius_m of a point, nearest first. Responders only. The point is not stored. */
function near(db, user, { lat, lng, radius_m, kind } = {}, now) {
  const [la, ln] = checkLatLng(lat, lng);
  const r = radius_m == null || radius_m === '' ? 5000 : Number(radius_m);
  if (!Number.isFinite(r) || r <= 0 || r > 50000) fail(400, 'bad_radius', 'radius_m must be 1 to 50000');
  const m = responderMap(db, user, {}, now);
  const all = [...m.needs, ...m.safe, ...m.resources.map((p) => ({ ...p, kind: p.kind }))];
  return {
    advice: m.advice,
    pins: all
      .filter((p) => !kind || p.kind === kind)
      .map((p) => ({ ...p, distance_m: Math.round(warnings.distanceM(la, ln, p.place.lat, p.place.lng)) }))
      .filter((p) => p.distance_m <= r)
      .sort((a, b) => a.distance_m - b.distance_m),
  };
}

// ---------- public ----------

const cellOf = (v) => Math.floor(v / CELL_DEG);
const shown = (n) => (n >= MIN_SHOWN ? n : n > 0 ? `fewer than ${MIN_SHOWN}` : 0);

/**
 * The public map: counts per ~1 km cell (the cell's bounds, not anyone's place), public relief centres,
 * and warnings. No names, no exact places, no health. Counts under 3 are not shown exactly.
 */
function publicMap(db, now) {
  const cells = new Map();
  for (const a of checkin.latestAnswers(db)) {
    if (!a.place) continue;
    const key = `${cellOf(a.place.lat)}:${cellOf(a.place.lng)}`;
    const c = cells.get(key) || { la: cellOf(a.place.lat), ln: cellOf(a.place.lng), need_help: 0, safe: 0, can_help: 0 };
    c[a.status] += 1;
    if (a.status === 'safe' && a.offers.length) c.can_help += 1;
    cells.set(key, c);
  }
  const fix = (v) => Number(v.toFixed(4));
  return {
    advice: warnings.ADVICE,
    note: { en: 'Area totals only. Counts under 3 are not shown exactly.', bm: 'Jumlah kawasan sahaja. Bilangan bawah 3 tidak ditunjukkan dengan tepat.' },
    areas: [...cells.values()].map((c) => ({
      bounds: [[fix(c.la * CELL_DEG), fix(c.ln * CELL_DEG)], [fix((c.la + 1) * CELL_DEG), fix((c.ln + 1) * CELL_DEG)]],
      need_help: shown(c.need_help), safe: shown(c.safe), can_help: shown(c.can_help),
    })),
    centres: listPlaces(db).filter((p) => p.kind === 'relief_centre'),
    warnings: warnings.listActive(db, now).map((w) => ({ id: w.id, level: w.level, title: w.title, area: w.area, ends_at: w.ends_at, signed_by: w.signed_by })),
  };
}

// ---------- demo ----------

/** Two fictional places near the T9 demo warning, posted by the fictional verified sender. */
function seedDemo(db, now) {
  if (db.prepare('SELECT COUNT(*) AS n FROM responder_places WHERE demo = 1').get().n) return listPlaces(db);
  const s = warnings.demoSender(db, now);
  const user = accounts.getUser(db, s.user_id);
  addPlace(db, user, { kind: 'relief_centre', name: 'Dewan Komuniti Bukit (demo)', area: 'Bukit (demo)', lat: 3.1480, lng: 101.6900 }, now);
  addPlace(db, user, { kind: 'supply_point', name: 'Surau Taman Air supply point (demo)', area: 'Taman Air (demo)', lat: 3.1440, lng: 101.6950 }, now);
  return listPlaces(db);
}

module.exports = {
  PLACE_KINDS, PLACE_STATUS, ResponderError, ensureSchema, responderOrg, addPlace, setPlaceStatus, listPlaces,
  assign, setAssignment, responderMap, near, publicMap, seedDemo,
};
