// T14: programs, giving and QR receipts (UI 2.8, 2.10, 2.11).
//
// Works with any SQLite handle that has prepare().run/get/all and exec:
// better-sqlite3, or Node's built-in node:sqlite DatabaseSync.
//
// The server adds up what came in from the pledges table. No total is ever
// stored or typed in, so every phone and every share card (T16) reads the
// same numbers at that moment.
//
// Payments and receipts are simulated. Nothing here moves real money.

const crypto = require('crypto');

const KINDS = ['fundraising', 'volunteering', 'charity'];
const STATUSES = ['pledged', 'received', 'given'];

// Items people can give. Labels in both languages; the screen shows one.
const ITEM_CATALOG = {
  rice: { en: 'Rice', bm: 'Beras' },
  oil: { en: 'Cooking oil', bm: 'Minyak masak' },
  blanket: { en: 'Blankets', bm: 'Selimut' },
  hygiene_kit: { en: 'Hygiene kits', bm: 'Kit kebersihan' },
  water: { en: 'Drinking water', bm: 'Air minuman' },
};

const MAX_CASH_SEN = 1_000_000_00; // RM 1,000,000, a sanity cap on demo input
const QR_PREFIX = 'SANAD1';

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS giving_programs (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('fundraising','volunteering','charity')),
      org_id TEXT NOT NULL,
      org_name TEXT NOT NULL,
      org_type TEXT NOT NULL,
      org_verified INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      summary TEXT,
      purpose TEXT,
      place TEXT,
      starts_at INTEGER,
      ends_at INTEGER,
      photo_url TEXT,
      goal_sen INTEGER NOT NULL DEFAULT 0,
      volunteers_needed INTEGER NOT NULL DEFAULT 0,
      theme TEXT,
      details TEXT,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS program_items (
      program_id TEXT NOT NULL,
      item_key TEXT NOT NULL,
      unit TEXT NOT NULL,
      needed INTEGER NOT NULL CHECK (needed > 0),
      PRIMARY KEY (program_id, item_key)
    );
    CREATE TABLE IF NOT EXISTS pledges (
      id TEXT PRIMARY KEY,
      program_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('item','cash')),
      item_key TEXT,
      qty INTEGER,
      amount_sen INTEGER,
      giver_name TEXT,
      token TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pledged','received','given')),
      simulated INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      received_at INTEGER,
      received_by TEXT,
      given_at INTEGER,
      given_by TEXT,
      given_note TEXT
    );
    CREATE INDEX IF NOT EXISTS pledges_program ON pledges (program_id);
    CREATE TABLE IF NOT EXISTS pledge_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pledge_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT
    );
    CREATE TABLE IF NOT EXISTS program_signups (
      program_id TEXT NOT NULL,
      person TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (program_id, person)
    );
  `);
}

function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function str(v, max = 200) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; }
function int(v) { const n = Number(v); return Number.isInteger(n) ? n : NaN; }
function time(v) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Date.parse(v);
  if (!Number.isFinite(n)) throw fail(400, 'bad_time');
  return n;
}

// "RM 12.50" style input to whole sen. Rejects fractions of a sen.
function toSen(rm) {
  const n = Number(rm);
  if (!Number.isFinite(n) || n <= 0) return NaN;
  const sen = Math.round(n * 100);
  return Math.abs(sen - n * 100) < 1e-6 ? sen : NaN;
}

function newId(prefix, len) {
  // Crockford-style alphabet: no 0/O or 1/I/L, so it reads well out loud at a drop-off.
  const abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (const b of bytes) s += abc[b % abc.length];
  return `${prefix}-${s.slice(0, 4)}-${s.slice(4)}`;
}

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function event(db, pledgeId, at, actor, action, detail) {
  db.prepare('INSERT INTO pledge_events (pledge_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)')
    .run(pledgeId, at, actor, action, detail == null ? null : String(detail));
}

// ---------- Programs ----------

// `org` comes from access.checkPublish, never from the request body.
function createProgram(db, input, org, actorId, now) {
  const kind = input.kind;
  if (!KINDS.includes(kind)) throw fail(400, 'bad_kind');
  const title = str(input.title, 120);
  if (!title) throw fail(400, 'title_required');

  const goalSen = input.goal_rm == null || input.goal_rm === '' || Number(input.goal_rm) === 0 ? 0 : toSen(input.goal_rm);
  if (Number.isNaN(goalSen) || goalSen > MAX_CASH_SEN) throw fail(400, 'bad_goal');
  if (goalSen > 0 && kind !== 'fundraising') throw fail(400, 'goal_only_for_fundraising');

  const items = Array.isArray(input.items) ? input.items : [];
  if (items.length && kind === 'volunteering') throw fail(400, 'items_not_for_volunteering');
  const seen = new Set();
  const cleanItems = items.map(it => {
    const key = str(it.key, 40);
    const needed = int(it.needed);
    if (!ITEM_CATALOG[key]) throw fail(400, 'bad_item');
    if (seen.has(key)) throw fail(400, 'duplicate_item');
    if (!(needed > 0 && needed <= 100000)) throw fail(400, 'bad_needed');
    seen.add(key);
    return { key, needed, unit: str(it.unit, 30) || 'unit' };
  });
  if (kind === 'fundraising' && goalSen === 0 && cleanItems.length === 0) throw fail(400, 'goal_or_items_required');

  const volunteersNeeded = kind === 'volunteering' ? int(input.volunteers_needed) : 0;
  if (kind === 'volunteering' && !(volunteersNeeded > 0 && volunteersNeeded <= 10000)) throw fail(400, 'bad_volunteers_needed');

  const startsAt = time(input.starts_at);
  const endsAt = time(input.ends_at);
  if ((kind === 'volunteering' || kind === 'charity') && !startsAt) throw fail(400, 'starts_at_required');
  if (kind === 'charity' && !str(input.place)) throw fail(400, 'place_required');

  const id = newId('PRG', 8);
  tx(db, () => {
    db.prepare(`INSERT INTO giving_programs (id, kind, org_id, org_name, org_type, org_verified, title, summary, purpose, place,
                starts_at, ends_at, photo_url, goal_sen, volunteers_needed, theme, details, created_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, kind, org.id, org.name, org.type || 'ngo', org.verified ? 1 : 0, title, str(input.summary, 600) || null,
        str(input.purpose, 300) || null, str(input.place, 200) || null, startsAt, endsAt, str(input.photo_url, 500) || null,
        goalSen, volunteersNeeded, str(input.theme, 120) || null, str(input.details, 1000) || null, actorId, now);
    const ins = db.prepare('INSERT INTO program_items (program_id, item_key, unit, needed) VALUES (?, ?, ?, ?)');
    for (const it of cleanItems) ins.run(id, it.key, it.unit, it.needed);
  });
  return getProgram(db, id);
}

// Program goal and items only, for deciding if it takes money before saving.
function takesMoney(input) {
  return input && input.kind === 'fundraising' && Number(input.goal_rm) > 0;
}

function totals(db, programId) {
  const p = db.prepare('SELECT goal_sen, volunteers_needed FROM giving_programs WHERE id = ?').get(programId);
  if (!p) return null;
  const cash = db.prepare(`SELECT COALESCE(SUM(amount_sen), 0) AS sen, COUNT(*) AS n
                           FROM pledges WHERE program_id = ? AND kind = 'cash'`).get(programId);
  const rows = db.prepare(`
    SELECT i.item_key, i.unit, i.needed,
      COALESCE(SUM(pl.qty), 0) AS pledged,
      COALESCE(SUM(CASE WHEN pl.status IN ('received','given') THEN pl.qty END), 0) AS received,
      COALESCE(SUM(CASE WHEN pl.status = 'given' THEN pl.qty END), 0) AS given
    FROM program_items i
    LEFT JOIN pledges pl ON pl.program_id = i.program_id AND pl.kind = 'item' AND pl.item_key = i.item_key
    WHERE i.program_id = ?
    GROUP BY i.item_key ORDER BY i.rowid`).all(programId);
  const givers = db.prepare('SELECT COUNT(*) AS n FROM pledges WHERE program_id = ?').get(programId).n;
  const joined = db.prepare('SELECT COUNT(*) AS n FROM program_signups WHERE program_id = ?').get(programId).n;

  const items = rows.map(r => ({
    key: r.item_key, label: ITEM_CATALOG[r.item_key] || { en: r.item_key, bm: r.item_key }, unit: r.unit,
    needed: r.needed, pledged: r.pledged, received: r.received, given: r.given,
    still_needed: Math.max(0, r.needed - r.pledged),
  }));
  const raisedSen = Number(cash.sen);

  // Progress bars: money against the goal, items pledged against items needed, people against places.
  // `progress` is the main bar: money if the program takes cash, else items, else volunteers.
  const ratio = (a, b) => (b > 0 ? Math.min(1, Math.round((a / b) * 1000) / 1000) : null);
  const need = items.reduce((a, i) => a + i.needed, 0);
  const money = ratio(raisedSen, p.goal_sen);
  const goods = ratio(items.reduce((a, i) => a + Math.min(i.pledged, i.needed), 0), need);
  const people = ratio(Number(joined), p.volunteers_needed);
  const progress = money ?? goods ?? people ?? 0;

  return {
    raised_sen: raisedSen, goal_sen: p.goal_sen, cash_gifts: Number(cash.n), givers: Number(givers),
    items, volunteers_needed: p.volunteers_needed, volunteers_joined: Number(joined),
    progress, money_progress: money, items_progress: goods, volunteers_progress: people,
  };
}

function shape(db, row) {
  if (!row) return null;
  return {
    id: row.id, kind: row.kind, title: row.title, summary: row.summary, purpose: row.purpose,
    place: row.place, starts_at: row.starts_at, ends_at: row.ends_at, photo_url: row.photo_url,
    theme: row.theme, details: row.details,
    organiser: { id: row.org_id, name: row.org_name, type: row.org_type, verified: !!row.org_verified },
    accepts_cash: row.goal_sen > 0,
    created_at: row.created_at,
    totals: totals(db, row.id),
  };
}

function getProgram(db, id) {
  return shape(db, db.prepare('SELECT * FROM giving_programs WHERE id = ?').get(id));
}

function listPrograms(db, { kind } = {}) {
  const rows = kind && KINDS.includes(kind)
    ? db.prepare('SELECT * FROM giving_programs WHERE kind = ? ORDER BY created_at DESC, rowid DESC').all(kind)
    : db.prepare('SELECT * FROM giving_programs ORDER BY created_at DESC, rowid DESC').all();
  return rows.map(r => shape(db, r));
}

// What a share card (T16) needs for each kind, read from the server at that moment.
function shareCard(db, id, now) {
  const p = getProgram(db, id);
  if (!p) throw fail(404, 'program_not_found');
  const base = { id: p.id, kind: p.kind, title: p.title, photo_url: p.photo_url, organiser: p.organiser, as_of: now };
  if (p.kind === 'fundraising') {
    return { ...base, goal_sen: p.totals.goal_sen, raised_sen: p.totals.raised_sen, progress: p.totals.progress,
      items: p.totals.items.map(i => ({ key: i.key, label: i.label, needed: i.needed, pledged: i.pledged, unit: i.unit })) };
  }
  if (p.kind === 'volunteering') {
    return { ...base, place: p.place, starts_at: p.starts_at, ends_at: p.ends_at,
      volunteers_needed: p.totals.volunteers_needed, volunteers_joined: p.totals.volunteers_joined };
  }
  return { ...base, place: p.place, starts_at: p.starts_at, ends_at: p.ends_at, theme: p.theme, details: p.details };
}

// ---------- Volunteering ----------

function joinProgram(db, programId, person, name, now) {
  const p = db.prepare('SELECT kind, volunteers_needed FROM giving_programs WHERE id = ?').get(programId);
  if (!p) throw fail(404, 'program_not_found');
  if (p.kind !== 'volunteering') throw fail(400, 'not_volunteering');
  const who = str(person, 100);
  if (!who) throw fail(400, 'person_required');
  return tx(db, () => {
    const already = db.prepare('SELECT 1 FROM program_signups WHERE program_id = ? AND person = ?').get(programId, who);
    if (!already) {
      const n = db.prepare('SELECT COUNT(*) AS n FROM program_signups WHERE program_id = ?').get(programId).n;
      if (n >= p.volunteers_needed) throw fail(409, 'full');
      db.prepare('INSERT INTO program_signups (program_id, person, name, created_at) VALUES (?, ?, ?, ?)')
        .run(programId, who, str(name, 100) || 'Volunteer', now);
    }
    return { joined: true, already: !!already };
  });
}

// ---------- Pledges and receipts ----------

function createPledge(db, programId, input, now) {
  const kind = input.kind;
  if (kind !== 'item' && kind !== 'cash') throw fail(400, 'bad_pledge_kind');
  const giverName = str(input.giver_name, 80) || null;

  return tx(db, () => {
    const p = db.prepare('SELECT * FROM giving_programs WHERE id = ?').get(programId);
    if (!p) throw fail(404, 'program_not_found');
    if (p.ends_at && now > p.ends_at) throw fail(409, 'program_ended');

    const id = newId('SND', 8);
    const token = crypto.randomBytes(12).toString('hex');

    if (kind === 'item') {
      const key = str(input.item_key, 40);
      const qty = int(input.qty);
      const item = db.prepare('SELECT * FROM program_items WHERE program_id = ? AND item_key = ?').get(programId, key);
      if (!item) throw fail(400, 'item_not_in_program');
      if (!(qty > 0)) throw fail(400, 'bad_qty');
      // Up to "still needed", checked inside the transaction so two phones can't both take the last few.
      const pledged = db.prepare(`SELECT COALESCE(SUM(qty), 0) AS n FROM pledges
                                  WHERE program_id = ? AND kind = 'item' AND item_key = ?`).get(programId, key).n;
      const still = item.needed - Number(pledged);
      if (still <= 0) throw fail(409, 'item_fully_pledged');
      if (qty > still) { const e = fail(409, 'more_than_still_needed'); e.still_needed = still; throw e; }
      db.prepare(`INSERT INTO pledges (id, program_id, kind, item_key, qty, giver_name, token, status, created_at)
                  VALUES (?, ?, 'item', ?, ?, ?, ?, 'pledged', ?)`).run(id, programId, key, qty, giverName, token, now);
      event(db, id, now, giverName || 'Giver', 'pledged', `${qty} ${item.unit} ${key}`);
    } else {
      if (!(p.goal_sen > 0)) throw fail(400, 'program_takes_no_cash');
      const sen = toSen(input.amount_rm);
      if (Number.isNaN(sen) || sen > MAX_CASH_SEN) throw fail(400, 'bad_amount');
      // Demo payment: marked paid at once, and labelled simulated everywhere.
      db.prepare(`INSERT INTO pledges (id, program_id, kind, amount_sen, giver_name, token, status, created_at, received_at, received_by)
                  VALUES (?, ?, 'cash', ?, ?, ?, 'received', ?, ?, 'Simulated payment')`)
        .run(id, programId, sen, giverName, token, now, now);
      event(db, id, now, giverName || 'Giver', 'pledged', `RM ${(sen / 100).toFixed(2)}`);
      event(db, id, now, 'Simulated payment', 'received', 'simulated');
    }
    return { pledge: receiptRow(db, id), token };
  });
}

function qrPayload(id, token) { return `${QR_PREFIX}:${id}:${token}`; }

function parseQr(code) {
  const m = /^SANAD1:(SND-[2-9A-Z]{4}-[2-9A-Z]{4}):([0-9a-f]{24})$/.exec(str(code, 200));
  return m ? { id: m[1], token: m[2] } : null;
}

function receiptRow(db, id) {
  const r = db.prepare(`SELECT pl.*, p.title, p.org_id, p.org_name, p.kind AS program_kind
                        FROM pledges pl JOIN giving_programs p ON p.id = pl.program_id WHERE pl.id = ?`).get(id);
  if (!r) return null;
  const item = r.item_key ? db.prepare('SELECT unit FROM program_items WHERE program_id = ? AND item_key = ?').get(r.program_id, r.item_key) : null;
  return {
    id: r.id, kind: r.kind, status: r.status, simulated: true,
    program: { id: r.program_id, title: r.title, organiser: r.org_name },
    item: r.item_key ? { key: r.item_key, label: ITEM_CATALOG[r.item_key], qty: r.qty, unit: item ? item.unit : 'unit' } : null,
    amount_sen: r.amount_sen,
    giver_name: r.giver_name,
    steps: {
      pledged: r.created_at,
      received: r.received_at,
      received_by: r.received_by,
      given: r.given_at,
      given_by: r.given_by,
      given_note: r.given_note,
    },
    events: db.prepare('SELECT at, actor, action, detail FROM pledge_events WHERE pledge_id = ? ORDER BY id').all(id),
  };
}

// The giver opens their receipt with the token they were given. Without it, nobody else can.
function getReceipt(db, id, token) {
  const r = db.prepare('SELECT token FROM pledges WHERE id = ?').get(str(id, 40));
  if (!r || !token || !safeEq(r.token, String(token))) throw fail(404, 'receipt_not_found');
  return { ...receiptRow(db, id), qr: qrPayload(id, r.token) };
}

function safeEq(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// The program's own organisation scans the QR at drop-off. `checkMember(orgId)` comes from access.js.
function scanAtDropoff(db, code, checkMember, actorName, now) {
  const parsed = parseQr(code);
  if (!parsed) throw fail(400, 'not_a_sanad_receipt');
  return tx(db, () => {
    const r = db.prepare(`SELECT pl.*, p.org_id FROM pledges pl JOIN giving_programs p ON p.id = pl.program_id WHERE pl.id = ?`).get(parsed.id);
    if (!r || !safeEq(r.token, parsed.token)) throw fail(404, 'receipt_not_found');
    const ok = checkMember(r.org_id);
    if (!ok.ok) throw fail(ok.status, ok.error);
    if (r.kind === 'cash') return { already: true, receipt: receiptRow(db, r.id) };
    if (r.status !== 'pledged') return { already: true, receipt: receiptRow(db, r.id) };
    db.prepare(`UPDATE pledges SET status = 'received', received_at = ?, received_by = ? WHERE id = ? AND status = 'pledged'`)
      .run(now, actorName, r.id);
    event(db, r.id, now, actorName, 'received', 'verified at drop-off');
    return { already: false, receipt: receiptRow(db, r.id) };
  });
}

// "Given to a family". No family names or addresses are kept here, only a short note.
function markGiven(db, pledgeId, checkMember, actorName, note, now) {
  return tx(db, () => {
    const r = db.prepare(`SELECT pl.*, p.org_id FROM pledges pl JOIN giving_programs p ON p.id = pl.program_id WHERE pl.id = ?`).get(str(pledgeId, 40));
    if (!r) throw fail(404, 'receipt_not_found');
    const ok = checkMember(r.org_id);
    if (!ok.ok) throw fail(ok.status, ok.error);
    if (r.status === 'given') return { already: true, receipt: receiptRow(db, r.id) };
    if (r.status !== 'received') throw fail(409, 'not_received_yet');
    const n = str(note, 200) || null;
    db.prepare(`UPDATE pledges SET status = 'given', given_at = ?, given_by = ?, given_note = ? WHERE id = ?`)
      .run(now, actorName, n, r.id);
    event(db, r.id, now, actorName, 'given', n);
    return { already: false, receipt: receiptRow(db, r.id) };
  });
}

// For the organisation's own list at the drop-off desk.
function listPledgesForOrg(db, programId) {
  return db.prepare('SELECT id FROM pledges WHERE program_id = ? ORDER BY created_at DESC, rowid DESC')
    .all(programId).map(r => receiptRow(db, r.id));
}

module.exports = {
  ensureSchema, createProgram, takesMoney, getProgram, listPrograms, totals, shareCard,
  joinProgram, createPledge, getReceipt, scanAtDropoff, markGiven, listPledgesForOrg,
  qrPayload, parseQr, toSen, ITEM_CATALOG, KINDS, STATUSES,
};
