// T21 · Official centres and safe routes. Spec: docs/roles-and-flows.md T21.
//
// Works with any SQLite handle that has prepare().run/get/all and exec:
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// Who can do what:
//   - Anyone: see centres and risk areas, ask for a route, report a hazard (it shows "Reported").
//   - A verified organisation: confirm or clear a hazard, set a centre open, full or closed.
//   - An authority: post the official centre list; its hazards are confirmed when posted.
// The start point of a route is never stored.

const { buildTown } = require('./town');

const KINDS = ['flood_zone', 'closed_road', 'landslide', 'other'];
const CENTRE_STATUS = ['open', 'full', 'closed'];
const DEMO_SOURCE = 'SRC-DEMO';

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sr_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('official','ngo')),
      url TEXT,
      demo INTEGER NOT NULL DEFAULT 0,
      checked_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS sr_centres (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      area TEXT NOT NULL,
      node TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open','full','closed')),
      source_id TEXT,
      updated_by TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sr_hazards (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      shape TEXT NOT NULL CHECK (shape IN ('circle','road')),
      x REAL, y REAL, r REAL,
      a TEXT, b TEXT,
      note TEXT,
      status TEXT NOT NULL CHECK (status IN ('reported','confirmed','cleared')),
      source_id TEXT,
      reported_by TEXT NOT NULL,
      confirmed_by TEXT,
      ends_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sr_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      what TEXT NOT NULL,
      target TEXT NOT NULL,
      by TEXT NOT NULL,
      at INTEGER NOT NULL
    );
  `);
}

const cleanText = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const shortId = p => p + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
const log = (db, what, target, by, at) =>
  db.prepare('INSERT INTO sr_events (what, target, by, at) VALUES (?, ?, ?, ?)').run(what, target, by, at);

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

const needVerified = org => { if (!org?.verified) throw httpError(403, 'Only a verified organisation can do this'); };
const needAuthority = org => { if (org?.type !== 'authority') throw httpError(403, 'Only an authority can post the official list'); };

// ---- Sources -------------------------------------------------------------------------

function addSource(db, { id, name, kind, url, demo, checkedAt }) {
  db.prepare('INSERT OR REPLACE INTO sr_sources (id, name, kind, url, demo, checked_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, cleanText(name, 120), kind, url || null, demo ? 1 : 0, checkedAt ?? null);
  return id;
}

function sourceView(db, id) {
  if (!id) return null;
  const s = db.prepare('SELECT * FROM sr_sources WHERE id = ?').get(id);
  return s ? { id: s.id, name: s.name, kind: s.kind, url: s.url, demo: !!s.demo, checked_at: s.checked_at == null ? null : Number(s.checked_at) } : null;
}

const listSources = db => db.prepare('SELECT id FROM sr_sources ORDER BY id').all().map(s => sourceView(db, s.id));

// ---- Centres -------------------------------------------------------------------------

function centreView(db, town, c) {
  const n = town.nodes.find(x => x.id === c.node);
  return {
    id: c.id, name: c.name, area: c.area, node: c.node, x: n.x, y: n.y, status: c.status,
    source: sourceView(db, c.source_id), updated_by: c.updated_by, updated_at: Number(c.updated_at),
  };
}

function listCentres(db, town = buildTown()) {
  return db.prepare('SELECT * FROM sr_centres ORDER BY name').all().map(c => centreView(db, town, c));
}

function checkCentre(town, c) {
  const name = cleanText(c?.name, 80);
  if (!name) throw httpError(400, 'Each centre needs a name');
  if (!town.nodes.some(n => n.id === c.node)) throw httpError(400, 'Unknown place for centre');
  const status = c.status ?? 'open';
  if (!CENTRE_STATUS.includes(status)) throw httpError(400, 'Status must be open, full or closed');
  return { id: cleanText(c.id, 40) || shortId('RC'), name, area: cleanText(c.area, 80) || '-', node: c.node, status };
}

/** An authority replaces the official list. Centres missing from the new list are removed. */
function postOfficialCentres(db, { centres, sourceName, sourceUrl }, org, now, town = buildTown()) {
  needAuthority(org);
  if (!Array.isArray(centres) || !centres.length || centres.length > 200) throw httpError(400, 'Send 1 to 200 centres');
  const rows = centres.map(c => checkCentre(town, c));
  const srcId = 'SRC-' + org.name.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase().slice(0, 40);
  return tx(db, () => {
    addSource(db, { id: srcId, name: cleanText(sourceName, 120) || org.name, kind: 'official', url: sourceUrl, demo: /\(demo\)/.test(org.name), checkedAt: now });
    db.prepare('DELETE FROM sr_centres WHERE source_id = ?').run(srcId);
    const ins = db.prepare('INSERT OR REPLACE INTO sr_centres (id, name, area, node, status, source_id, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const c of rows) ins.run(c.id, c.name, c.area, c.node, c.status, srcId, org.name, now);
    log(db, 'official_list', srcId, org.name, now);
    return listCentres(db, town);
  });
}

function setCentreStatus(db, id, status, org, now, town = buildTown()) {
  needVerified(org);
  if (!CENTRE_STATUS.includes(status)) throw httpError(400, 'Status must be open, full or closed');
  const r = db.prepare('UPDATE sr_centres SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(status, org.name, now, id);
  if (!Number(r.changes)) throw httpError(404, 'Not found');
  log(db, 'centre_' + status, id, org.name, now);
  return centreView(db, town, db.prepare('SELECT * FROM sr_centres WHERE id = ?').get(id));
}

// ---- Hazards -------------------------------------------------------------------------

function hazardView(db, h) {
  return {
    id: h.id, kind: h.kind, shape: h.shape, status: h.status, note: h.note,
    ...(h.shape === 'circle' ? { x: Number(h.x), y: Number(h.y), r: Number(h.r) } : { a: h.a, b: h.b }),
    source: sourceView(db, h.source_id), reported_by: h.reported_by, confirmed_by: h.confirmed_by,
    ends_at: h.ends_at == null ? null : Number(h.ends_at), updated_at: Number(h.updated_at),
  };
}

/** Hazards not cleared and not past their end time. */
function listHazards(db, now) {
  return db.prepare(`SELECT * FROM sr_hazards WHERE status != 'cleared' AND (ends_at IS NULL OR ends_at > ?)
                     ORDER BY created_at`).all(now).map(h => hazardView(db, h));
}

function getHazard(db, id) {
  const h = db.prepare('SELECT * FROM sr_hazards WHERE id = ?').get(id);
  return h ? hazardView(db, h) : null;
}

function checkShape(town, b) {
  if (b.shape === 'road') {
    const ok = town.edges.some(([p, q]) => (p === b.a && q === b.b) || (p === b.b && q === b.a));
    if (!ok) throw httpError(400, 'Unknown road');
    return { shape: 'road', a: b.a, b: b.b };
  }
  const x = Number(b.x), y = Number(b.y), r = Number(b.r ?? 60);
  if (![x, y, r].every(Number.isFinite)) throw httpError(400, 'Place needs x, y and r');
  if (x < 0 || y < 0 || x > town.width || y > town.height) throw httpError(400, 'Place is outside the map');
  if (r < 20 || r > 500) throw httpError(400, 'Radius must be 20 to 500 m');
  return { shape: 'circle', x, y, r };
}

/** Anyone can report. A report from an authority is confirmed at once; all others start as "Reported". */
function reportHazard(db, body, org, now, town = buildTown()) {
  const kind = KINDS.includes(body?.kind) ? body.kind : null;
  if (!kind) throw httpError(400, 'Kind must be flood_zone, closed_road, landslide or other');
  const shape = checkShape(town, body);
  const endsAt = body.ends_at == null ? null : Number(body.ends_at);
  if (endsAt != null && !(endsAt > now)) throw httpError(400, 'End time must be in the future');
  const official = org?.type === 'authority';
  const id = shortId('HZ');
  const by = org?.name || 'Public';
  db.prepare(`INSERT INTO sr_hazards (id, kind, shape, x, y, r, a, b, note, status, source_id, reported_by, confirmed_by, ends_at, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, kind, shape.shape, shape.x ?? null, shape.y ?? null, shape.r ?? null, shape.a ?? null, shape.b ?? null,
      cleanText(body.note, 140) || null, official ? 'confirmed' : 'reported',
      official ? officialSourceFor(db, org, now) : null, by, official ? org.name : null, endsAt, now, now);
  log(db, 'hazard_reported', id, by, now);
  return getHazard(db, id);
}

function officialSourceFor(db, org, now) {
  const id = 'SRC-' + org.name.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase().slice(0, 40);
  if (!db.prepare('SELECT 1 FROM sr_sources WHERE id = ?').get(id)) {
    addSource(db, { id, name: org.name, kind: 'official', demo: /\(demo\)/.test(org.name), checkedAt: now });
  }
  return id;
}

function confirmHazard(db, id, org, now) {
  needVerified(org);
  const h = getHazard(db, id);
  if (!h) throw httpError(404, 'Not found');
  if (h.status === 'cleared') throw httpError(409, 'Already cleared');
  if (h.status === 'reported') {
    db.prepare("UPDATE sr_hazards SET status = 'confirmed', confirmed_by = ?, updated_at = ? WHERE id = ?").run(org.name, now, id);
    log(db, 'hazard_confirmed', id, org.name, now);
  }
  return getHazard(db, id);
}

function clearHazard(db, id, org, now) {
  needVerified(org);
  const r = db.prepare("UPDATE sr_hazards SET status = 'cleared', updated_at = ? WHERE id = ? AND status != 'cleared'").run(now, id);
  if (!Number(r.changes)) {
    if (!getHazard(db, id)) throw httpError(404, 'Not found');
  } else log(db, 'hazard_cleared', id, org.name, now);
  return getHazard(db, id);
}

/** The newest change to any centre or hazard, so the screen can say how old the data is. */
function dataAsOf(db) {
  const a = db.prepare('SELECT MAX(updated_at) AS t FROM sr_centres').get().t;
  const b = db.prepare('SELECT MAX(updated_at) AS t FROM sr_hazards').get().t;
  const t = Math.max(Number(a) || 0, Number(b) || 0);
  return t || null;
}

// ---- Demo data (fictional) -----------------------------------------------------------

function seedDemo(db, now) {
  if (db.prepare('SELECT COUNT(*) AS n FROM sr_centres').get().n > 0) return;
  const min = 60000;
  addSource(db, { id: DEMO_SOURCE, name: 'Demo authority (demo)', kind: 'official', demo: true, checkedAt: now - 30 * min });
  const ins = db.prepare('INSERT INTO sr_centres (id, name, area, node, status, source_id, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  ins.run('RC-RIMBUN', 'Dewan Taman Rimbun (demo)', 'Taman Rimbun', 'c5r0', 'open', DEMO_SOURCE, 'Demo authority (demo)', now - 30 * min);
  ins.run('RC-INDAH', 'Dewan Bukit Indah (demo)', 'Bukit Indah', 'c0r4', 'open', DEMO_SOURCE, 'Demo authority (demo)', now - 30 * min);
  ins.run('RC-SEKOLAH', 'Sekolah Rimbun hall (demo)', 'Kampung Sungai', 'c4r3', 'full', DEMO_SOURCE, 'Demo authority (demo)', now - 12 * min);
  const hz = db.prepare(`INSERT INTO sr_hazards (id, kind, shape, x, y, r, a, b, note, status, source_id, reported_by, confirmed_by, ends_at, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`);
  hz.run('HZ-FLOOD', 'flood_zone', 'circle', 500, 460, 150, null, null, null, 'confirmed', DEMO_SOURCE, 'Demo authority (demo)', 'Demo authority (demo)', now - 40 * min, now - 40 * min);
  hz.run('HZ-ROAD', 'closed_road', 'road', null, null, null, 'c4r1', 'c5r1', null, 'confirmed', null, 'Kasih Relief (demo)', 'Kasih Relief (demo)', now - 25 * min, now - 20 * min);
  hz.run('HZ-SLIDE', 'landslide', 'circle', 300, 100, 40, null, null, null, 'reported', null, 'Public', null, now - 8 * min, now - 8 * min);
}

module.exports = {
  KINDS, CENTRE_STATUS, httpError, ensureSchema,
  addSource, listSources, listCentres, postOfficialCentres, setCentreStatus,
  listHazards, getHazard, reportHazard, confirmHazard, clearHazard, dataAsOf,
  seedDemo,
};
