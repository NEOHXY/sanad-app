'use strict';
// T23 · Hazard reports. Spec: docs/roles-and-flows.md T23, issue #32.
//
// Road flooded, bridge closed, landslide. Each shows "Reported" until a member of a
// VERIFIED NGO confirms it ("Confirmed by {NGO}") or clears it.
//
// No second hazard table: reports go into T21's sr_hazards (server/saferoute/store.js),
// so only confirmed hazards close streets for safe routes. This module adds:
//   - who reported it (a signed-in T1 user), and how many reports were merged into it;
//   - the check that the confirmer is a member of a verified NGO (T1 accounts tables).
// Coordinates are metres on T21's fictional town grid (x east, y south), not lat/lng.

const sr = require('../saferoute/store');
const { buildTown } = require('../saferoute/town');
const accounts = require('../accounts/store');

// T23 type -> T21 kind, default radius in metres. Bridge closed is a small circle: it closes
// the street that runs over the bridge.
const TYPES = {
  road_flooded: { kind: 'flood_zone', r: 80, en: 'Road flooded', bm: 'Jalan banjir' },
  bridge_closed: { kind: 'closed_road', r: 30, en: 'Bridge closed', bm: 'Jambatan ditutup' },
  landslide: { kind: 'landslide', r: 50, en: 'Landslide', bm: 'Tanah runtuh' },
};
const MERGE_M = 100; // a same-type report this close to an open one is merged into it
const NEAR_M = 150;  // a different-type open hazard this close is flagged, not merged

function fail(status, code, message) {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  throw e;
}

function ensureSchema(db) {
  sr.ensureSchema(db);
  accounts.ensureSchema(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS hz_reports (
      hazard_id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      user_id TEXT,
      reports INTEGER NOT NULL DEFAULT 1,
      demo INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
  `);
}

const typeOfKind = kind => Object.keys(TYPES).find(t => TYPES[t].kind === kind) || null;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Open hazards (not cleared, not ended), with T23 labels. Includes T21's own hazards. */
function list(db, now) {
  const rows = new Map(db.prepare('SELECT * FROM hz_reports').all().map(r => [r.hazard_id, r]));
  const all = sr.listHazards(db, now);
  return all.map(h => {
    const extra = rows.get(h.id);
    const type = extra ? extra.type : typeOfKind(h.kind);
    const t = TYPES[type];
    const circle = h.shape === 'circle';
    const near = circle ? all.filter(o => o.id !== h.id && o.shape === 'circle' && o.kind !== h.kind && dist(o, h) <= NEAR_M).map(o => o.id) : [];
    return {
      ...h,
      type,
      reports: extra ? Number(extra.reports) : 1,
      demo: extra ? !!extra.demo : /\(demo\)/.test(h.reported_by || ''),
      near,
      label: {
        en: `${t ? t.en : h.kind} · ${h.status === 'confirmed' ? `Confirmed by ${h.confirmed_by}` : 'Reported'}`,
        bm: `${t ? t.bm : h.kind} · ${h.status === 'confirmed' ? `Disahkan oleh ${h.confirmed_by}` : 'Dilaporkan'}`,
      },
    };
  });
}

const one = (db, id, now) => list(db, now).find(h => h.id === id) || null;

/**
 * Anyone signed in can report. A same-type report within MERGE_M of an open hazard is merged
 * into it (reports + 1) instead of making a new pin. Returns { hazard, merged }.
 */
function report(db, user, body, now, town = buildTown()) {
  if (!user) fail(401, 'signed_out', 'Sign in first');
  const type = body && body.type;
  const t = TYPES[type];
  if (!t) fail(400, 'bad_type', 'Type must be road_flooded, bridge_closed or landslide');
  const x = Number(body.x), y = Number(body.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) fail(400, 'bad_place', 'Place needs x and y');

  const same = list(db, now)
    .filter(h => h.type === type && h.shape === 'circle' && dist(h, { x, y }) <= MERGE_M)
    .sort((a, b) => dist(a, { x, y }) - dist(b, { x, y }))[0];
  if (same) {
    const r = db.prepare('UPDATE hz_reports SET reports = reports + 1 WHERE hazard_id = ?').run(same.id);
    if (!Number(r.changes)) {
      db.prepare('INSERT INTO hz_reports (hazard_id, type, user_id, reports, created_at) VALUES (?, ?, NULL, 2, ?)').run(same.id, type, now);
    }
    return { hazard: one(db, same.id, now), merged: true };
  }

  let h;
  try {
    h = sr.reportHazard(db, { kind: t.kind, shape: 'circle', x, y, r: t.r, note: body.note }, null, now, town);
  } catch (e) { fail(e.status || 400, 'bad_place', e.message); }
  db.prepare('UPDATE sr_hazards SET reported_by = ? WHERE id = ?').run(user.name, h.id);
  db.prepare('INSERT INTO hz_reports (hazard_id, type, user_id, reports, demo, created_at) VALUES (?, ?, ?, 1, ?, ?)')
    .run(h.id, type, user.id, /\(demo\)/.test(user.name) ? 1 : 0, now);
  return { hazard: one(db, h.id, now), merged: false };
}

/** The org the user acts for, if it is a verified NGO they belong to. Otherwise 401/403. */
function verifiedNgo(db, user, orgId) {
  if (!user) fail(401, 'signed_out', 'Sign in first');
  if (!orgId) fail(403, 'org_not_verified', 'Only a verified NGO can confirm or clear a hazard');
  accounts.actingAs(db, user.id, orgId); // 404 no org, 403 not_member
  const o = db.prepare('SELECT name, kind, status FROM orgs WHERE id = ?').get(orgId);
  if (o.kind !== 'ngo' || o.status !== 'verified') fail(403, 'org_not_verified', 'Only a verified NGO can confirm or clear a hazard');
  return { name: o.name, type: 'ngo', verified: true };
}

function confirm(db, user, id, orgId, now) {
  const org = verifiedNgo(db, user, orgId);
  sr.confirmHazard(db, id, org, now);
  return one(db, id, now) || sr.getHazard(db, id);
}

function clear(db, user, id, orgId, now) {
  const org = verifiedNgo(db, user, orgId);
  sr.clearHazard(db, id, org, now);
  return sr.getHazard(db, id);
}

/** Fictional demo hazards, only when there are none yet. */
function seedDemo(db, now) {
  if (db.prepare('SELECT COUNT(*) AS n FROM sr_hazards').get().n > 0) return;
  const min = 60000;
  const resident = { id: null, name: 'Resident (demo)' };
  const a = report(db, resident, { type: 'road_flooded', x: 500, y: 400, note: 'Water over the road (demo)' }, now - 30 * min);
  report(db, resident, { type: 'bridge_closed', x: 700, y: 200, note: 'Bridge barrier down (demo)' }, now - 20 * min);
  report(db, resident, { type: 'landslide', x: 200, y: 700, note: 'Mud on the slope road (demo)' }, now - 10 * min);
  sr.confirmHazard(db, a.hazard.id, { name: 'Kasih Relief (demo)', verified: true }, now - 25 * min);
  db.prepare('UPDATE hz_reports SET demo = 1').run();
}

module.exports = { TYPES, MERGE_M, NEAR_M, ensureSchema, list, report, confirm, clear, verifiedNgo, seedDemo };
