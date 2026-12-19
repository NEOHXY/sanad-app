// T12 · Allocate. Relief-centre stock against need, a suggested plan, shortages to donors (UI 2.4).
// Spec: docs/roles-and-flows.md T12.
//
// Works with any SQLite handle that has prepare().run/get/all and exec:
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// Hooks for other tickets:
//   T10 flood check-in calls addNeed() for each "I need help" answer.
//   T11 responder map calls addCentre() / setStock() for relief centres.
//   T14 programs reads the `programs` rows that postShortage() writes (kind 'goods').
//   T16 share cards draws its card from the same row at the moment it is shared.

const ITEMS = ['food_pack', 'water', 'blanket', 'hygiene_kit'];
const URGENCY = { high: 3, medium: 2, low: 1 };
const MAX_QTY = 100000;

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS relief_centres (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      area TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS relief_stock (
      centre_id TEXT NOT NULL,
      item TEXT NOT NULL,
      qty INTEGER NOT NULL CHECK (qty >= 0),
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (centre_id, item)
    );
    CREATE TABLE IF NOT EXISTS relief_needs (
      id TEXT PRIMARY KEY,
      checkin_id TEXT UNIQUE,
      area TEXT NOT NULL,
      urgency TEXT NOT NULL CHECK (urgency IN ('high','medium','low')),
      health_need INTEGER NOT NULL DEFAULT 0,
      people INTEGER NOT NULL CHECK (people >= 1),
      items TEXT NOT NULL,
      taken_by TEXT,
      taken_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS relief_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      need_id TEXT NOT NULL,
      centre_id TEXT NOT NULL,
      item TEXT NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0),
      org TEXT NOT NULL,
      actor TEXT NOT NULL,
      at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS programs (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      org TEXT NOT NULL,
      item TEXT,
      area TEXT,
      goal_qty INTEGER NOT NULL CHECK (goal_qty > 0),
      given_qty INTEGER NOT NULL DEFAULT 0 CHECK (given_qty >= 0),
      source TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_by TEXT,
      created_at INTEGER NOT NULL
    );
  `);
}

const parse = (v, d) => { try { return v == null ? d : JSON.parse(v); } catch { return d; } };
const cleanText = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');

function qtyOf(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= MAX_QTY ? n : null;
}

function cleanItems(items) {
  const out = {};
  for (const [k, v] of Object.entries(items || {})) {
    if (!ITEMS.includes(k)) throw httpError(400, 'Unknown item');
    const q = qtyOf(v);
    if (q) out[k] = q;
  }
  return out;
}

function shortId(prefix) {
  return prefix + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
}

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---- Hooks for T10 / T11 ----------------------------------------------------

function addCentre(db, { id, name, area }) {
  const cid = id || shortId('RC');
  db.prepare('INSERT OR REPLACE INTO relief_centres (id, name, area) VALUES (?, ?, ?)')
    .run(cid, cleanText(name, 80), cleanText(area, 80));
  return cid;
}

/** Set a centre's stock of one item (a count, not a change). */
function setStock(db, centreId, item, qty, now) {
  if (!ITEMS.includes(item)) throw httpError(400, 'Unknown item');
  const n = Number(qty);
  if (!Number.isInteger(n) || n < 0 || n > MAX_QTY) throw httpError(400, 'Stock must be 0 or more');
  if (!db.prepare('SELECT 1 FROM relief_centres WHERE id = ?').get(centreId)) throw httpError(404, 'No such centre');
  db.prepare(`INSERT INTO relief_stock (centre_id, item, qty, updated_at) VALUES (?, ?, ?, ?)
              ON CONFLICT (centre_id, item) DO UPDATE SET qty = excluded.qty, updated_at = excluded.updated_at`)
    .run(centreId, item, n, now);
}

/**
 * T10 calls this for each "I need help" check-in. Idempotent on checkinId.
 * Only the area is kept here, never the exact place or which health need (T2: those go to responders on the case).
 */
function addNeed(db, { checkinId, area, urgency, healthNeed, people, items }, now) {
  if (!URGENCY[urgency]) throw httpError(400, 'Urgency is high, medium or low');
  const p = qtyOf(people);
  if (!p) throw httpError(400, 'People must be 1 or more');
  const clean = cleanItems(items);
  if (!Object.keys(clean).length) throw httpError(400, 'Ask for at least one item');
  if (checkinId) {
    const row = db.prepare('SELECT id FROM relief_needs WHERE checkin_id = ?').get(checkinId);
    if (row) return row.id;
  }
  const id = shortId('ND');
  db.prepare(`INSERT INTO relief_needs (id, checkin_id, area, urgency, health_need, people, items, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, checkinId || null, cleanText(area, 80) || 'Unknown area', urgency, healthNeed ? 1 : 0, p, JSON.stringify(clean), now);
  return id;
}

// ---- Reads -------------------------------------------------------------------

function listCentres(db) {
  const centres = db.prepare('SELECT * FROM relief_centres ORDER BY name').all();
  const stock = db.prepare('SELECT centre_id, item, qty FROM relief_stock').all();
  return centres.map(c => ({
    id: c.id, name: c.name, area: c.area,
    stock: Object.fromEntries(ITEMS.map(i => [i, Number(stock.find(s => s.centre_id === c.id && s.item === i)?.qty ?? 0)])),
  }));
}

function givenTo(db, needId) {
  const rows = db.prepare('SELECT item, SUM(qty) AS q FROM relief_allocations WHERE need_id = ? GROUP BY item').all(needId);
  return Object.fromEntries(rows.map(r => [r.item, Number(r.q)]));
}

function needView(db, row, now) {
  const asked = parse(row.items, {});
  const given = givenTo(db, row.id);
  const still = {};
  for (const [k, v] of Object.entries(asked)) {
    const left = v - (given[k] || 0);
    if (left > 0) still[k] = left;
  }
  return {
    id: row.id,
    area: row.area,
    urgency: row.urgency,
    health_need: !!row.health_need,
    people: Number(row.people),
    asked, given, still_needed: still,
    met: Object.keys(still).length === 0,
    taken_by: row.taken_by || null,
    taken_at: row.taken_at == null ? null : Number(row.taken_at),
    created_at: Number(row.created_at),
    waiting_s: Math.max(0, Math.round((now - Number(row.created_at)) / 1000)),
  };
}

function listNeeds(db, now) {
  return db.prepare('SELECT * FROM relief_needs').all().map(r => needView(db, r, now));
}

function getNeed(db, id, now) {
  const row = db.prepare('SELECT * FROM relief_needs WHERE id = ?').get(id);
  return row ? needView(db, row, now) : null;
}

// ---- The suggested plan -------------------------------------------------------

/**
 * Clear rules, in this order: urgency, health need, number of people, time waiting.
 * The result is only a suggestion; a coordinator decides each line.
 */
function compareNeeds(a, b) {
  return (URGENCY[b.urgency] - URGENCY[a.urgency])
    || (Number(b.health_need) - Number(a.health_need))
    || (b.people - a.people)
    || (a.created_at - b.created_at);
}

function reasonsFor(n) {
  const r = [{ rule: 'urgency', value: n.urgency }];
  if (n.health_need) r.push({ rule: 'health_need', value: true });
  r.push({ rule: 'people', value: n.people });
  r.push({ rule: 'waiting', value: n.waiting_s });
  return r;
}

/**
 * Suggest where each open need's items come from. Centres in the same area first, then the one with most stock.
 * Needs taken by another organisation are left out for `org`; they show as "Taken by {NGO}".
 */
function suggestPlan(db, now, org) {
  const centres = listCentres(db);
  const left = Object.fromEntries(centres.map(c => [c.id, { ...c.stock }]));
  const open = listNeeds(db, now)
    .filter(n => !n.met && (!n.taken_by || n.taken_by === org))
    .sort(compareNeeds);

  const lines = [];
  const shortages = {};
  open.forEach((n, i) => {
    const take = [];
    const short = {};
    for (const [item, want] of Object.entries(n.still_needed)) {
      let need = want;
      const order = centres
        .filter(c => left[c.id][item] > 0)
        .sort((a, b) => (Number(b.area === n.area) - Number(a.area === n.area)) || (left[b.id][item] - left[a.id][item]));
      for (const c of order) {
        if (!need) break;
        const q = Math.min(need, left[c.id][item]);
        left[c.id][item] -= q;
        need -= q;
        take.push({ centre_id: c.id, centre: c.name, item, qty: q });
      }
      if (need > 0) {
        short[item] = need;
        shortages[item] = (shortages[item] || 0) + need;
      }
    }
    lines.push({ rank: i + 1, need_id: n.id, area: n.area, people: n.people, reasons: reasonsFor(n), take, short });
  });
  return { lines, shortages };
}

// ---- Allocate ------------------------------------------------------------------

/**
 * The coordinator allocates stock to one need. All lines go through, or none do.
 * Stock never goes below zero: each line is a conditional update, and the table has CHECK (qty >= 0).
 * lines: [{ centre_id, item, qty }]. With no lines, the need's lines from the suggested plan are used.
 */
function allocate(db, needId, { org, actor, lines }, now) {
  const who = cleanText(actor, 80) || org;
  return tx(db, () => {
    const need = getNeed(db, needId, now);
    if (!need) throw httpError(404, 'No such need');
    if (need.taken_by && need.taken_by !== org) throw httpError(409, `Taken by ${need.taken_by}`);
    if (need.met) throw httpError(409, 'Already met');

    let todo = lines;
    if (!Array.isArray(todo) || !todo.length) {
      const line = suggestPlan(db, now, org).lines.find(l => l.need_id === needId);
      todo = line ? line.take : [];
      if (!todo.length) throw httpError(409, 'No stock for this need');
    }

    const asked = { ...need.still_needed };
    for (const l of todo) {
      const q = qtyOf(l.qty);
      if (!q || !ITEMS.includes(l.item)) throw httpError(400, 'Each line needs an item and a quantity');
      if (!asked[l.item] || q > asked[l.item]) throw httpError(400, 'More than this need asks for');
      asked[l.item] -= q;
      const r = db.prepare(`UPDATE relief_stock SET qty = qty - ?, updated_at = ?
                            WHERE centre_id = ? AND item = ? AND qty >= ?`).run(q, now, l.centre_id, l.item, q);
      if (!r.changes) throw httpError(409, 'Not enough stock');
      db.prepare(`INSERT INTO relief_allocations (need_id, centre_id, item, qty, org, actor, at)
                  VALUES (?, ?, ?, ?, ?, ?, ?)`).run(needId, l.centre_id, l.item, q, org, who, now);
    }
    if (!need.taken_by) {
      db.prepare('UPDATE relief_needs SET taken_by = ?, taken_at = ? WHERE id = ?').run(org, now, needId);
    }
    return getNeed(db, needId, now);
  });
}

// ---- Shortages to donors (T14 program, T16 share card) ---------------------------

/**
 * Post a shortage as a goods program, so it shows in Give. One open program per org, item and area:
 * posting again raises its goal instead of making a second one.
 */
function postShortage(db, { org, actor, item, qty, area }, now) {
  if (!ITEMS.includes(item)) throw httpError(400, 'Unknown item');
  const q = qtyOf(qty);
  if (!q) throw httpError(400, 'Quantity must be 1 or more');
  const where = cleanText(area, 80) || null;
  return tx(db, () => {
    const open = db.prepare(`SELECT id FROM programs WHERE kind = 'goods' AND source = 'allocate' AND status = 'open'
                             AND org = ? AND item = ? AND area IS ?`).get(org, item, where);
    if (open) {
      db.prepare('UPDATE programs SET goal_qty = given_qty + ? WHERE id = ?').run(q, open.id);
      return { program: getProgram(db, open.id), created: false };
    }
    const id = shortId('PRG');
    db.prepare(`INSERT INTO programs (id, kind, org, item, area, goal_qty, source, created_by, created_at)
                VALUES (?, 'goods', ?, ?, ?, ?, 'allocate', ?, ?)`)
      .run(id, org, item, where, q, cleanText(actor, 80) || org, now);
    return { program: getProgram(db, id), created: true };
  });
}

/** What the public sees in Give: no names of people in need, no places beyond the area. */
function programView(row) {
  const goal = Number(row.goal_qty);
  const given = Number(row.given_qty);
  return {
    id: row.id, kind: row.kind, org: row.org, item: row.item, area: row.area,
    goal_qty: goal, given_qty: given, still_needed: Math.max(0, goal - given),
    status: row.status, created_at: Number(row.created_at),
    share_url: `/share/${row.id}`,
  };
}

function getProgram(db, id) {
  const row = db.prepare('SELECT * FROM programs WHERE id = ?').get(id);
  return row ? programView(row) : null;
}

function listPrograms(db) {
  return db.prepare("SELECT * FROM programs WHERE status = 'open' ORDER BY created_at DESC").all().map(programView);
}

// ---- Demo data (fictional) ---------------------------------------------------------

function seedDemo(db, now) {
  if (db.prepare('SELECT COUNT(*) AS n FROM relief_centres').get().n > 0) return;
  const a = addCentre(db, { id: 'RC-RIMBUN', name: 'Dewan Taman Rimbun (demo)', area: 'Taman Rimbun' });
  const b = addCentre(db, { id: 'RC-INDAH', name: 'Dewan Bukit Indah (demo)', area: 'Bukit Indah' });
  const stock = { [a]: { food_pack: 12, water: 20, blanket: 6, hygiene_kit: 4 }, [b]: { food_pack: 8, water: 10, blanket: 2, hygiene_kit: 0 } };
  for (const [c, items] of Object.entries(stock)) for (const [i, q] of Object.entries(items)) setStock(db, c, i, q, now);
  const min = 60000;
  addNeed(db, { checkinId: 'demo-1', area: 'Taman Rimbun', urgency: 'high', healthNeed: true, people: 4, items: { food_pack: 4, water: 6, blanket: 4 } }, now - 95 * min);
  addNeed(db, { checkinId: 'demo-2', area: 'Taman Rimbun', urgency: 'high', healthNeed: false, people: 6, items: { food_pack: 6, water: 8, hygiene_kit: 2 } }, now - 40 * min);
  addNeed(db, { checkinId: 'demo-3', area: 'Bukit Indah', urgency: 'medium', healthNeed: false, people: 3, items: { food_pack: 3, blanket: 3 } }, now - 130 * min);
  addNeed(db, { checkinId: 'demo-4', area: 'Bukit Indah', urgency: 'low', healthNeed: false, people: 2, items: { water: 4, hygiene_kit: 2 } }, now - 20 * min);
  addNeed(db, { checkinId: 'demo-5', area: 'Taman Rimbun', urgency: 'medium', healthNeed: true, people: 5, items: { food_pack: 5, blanket: 5, hygiene_kit: 3 } }, now - 60 * min);
}

module.exports = {
  ITEMS, URGENCY, httpError, ensureSchema,
  addCentre, setStock, addNeed,
  listCentres, listNeeds, getNeed,
  compareNeeds, suggestPlan, allocate,
  postShortage, listPrograms, getProgram,
  seedDemo,
};
