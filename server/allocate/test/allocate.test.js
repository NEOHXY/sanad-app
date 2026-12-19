// T12 · Allocate. Fictional data only.
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const allocate = require('../router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const KASIH = 'Kasih Relief (demo)';
const SURAU = 'Surau Taman Rimbun (demo)';
const MIN = 60000;

async function app() {
  const db = new DatabaseSync(':memory:');
  let clock = T0;
  const a = express();
  a.use(allocate({ db, now: () => clock, simulated: () => true, demoRoutes: true }));
  const server = a.listen(0);
  await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, body) => {
    const r = await fetch(url + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    return { status: r.status, body: await r.json() };
  };
  return { db, server, call, tick: ms => { clock += ms; } };
}

function centre(db, id, area, stock) {
  store.addCentre(db, { id, name: id + ' (demo)', area });
  for (const [i, q] of Object.entries(stock)) store.setStock(db, id, i, q, T0);
}

test('plan follows the rules in order: urgency, health need, people, time waiting, and says why', () => {
  const db = new DatabaseSync(':memory:');
  store.ensureSchema(db);
  centre(db, 'A', 'Taman Rimbun', { food_pack: 100 });
  const low = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'low', people: 9, items: { food_pack: 1 } }, T0 - 300 * MIN);
  const big = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'high', people: 8, items: { food_pack: 1 } }, T0 - 1 * MIN);
  const old = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'high', people: 2, items: { food_pack: 1 } }, T0 - 90 * MIN);
  const newer = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'high', people: 2, items: { food_pack: 1 } }, T0 - 10 * MIN);
  const ill = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'high', healthNeed: true, people: 1, items: { food_pack: 1 } }, T0);
  const plan = store.suggestPlan(db, T0, KASIH);
  assert.deepEqual(plan.lines.map(l => l.need_id), [ill, big, old, newer, low]);
  assert.deepEqual(plan.lines[0].reasons, [
    { rule: 'urgency', value: 'high' }, { rule: 'health_need', value: true },
    { rule: 'people', value: 1 }, { rule: 'waiting', value: 0 },
  ]);
  assert.deepEqual(plan.lines[2].reasons.at(-1), { rule: 'waiting', value: 5400 });
});

test('plan takes from the same area first, splits across centres, and totals what is short', () => {
  const db = new DatabaseSync(':memory:');
  store.ensureSchema(db);
  centre(db, 'NEAR', 'Taman Rimbun', { water: 3, blanket: 0 });
  centre(db, 'FAR', 'Bukit Indah', { water: 10, blanket: 1 });
  const id = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'high', people: 4, items: { water: 5, blanket: 3 } }, T0);
  const plan = store.suggestPlan(db, T0, KASIH);
  assert.deepEqual(plan.lines[0].take.map(x => [x.centre_id, x.item, x.qty]), [['NEAR', 'water', 3], ['FAR', 'water', 2], ['FAR', 'blanket', 1]]);
  assert.deepEqual(plan.lines[0].short, { blanket: 2 });
  assert.deepEqual(plan.shortages, { blanket: 2 });
  assert.equal(plan.lines[0].need_id, id);
  // A suggestion only: nothing moved.
  assert.equal(store.listCentres(db).find(c => c.id === 'NEAR').stock.water, 3);
});

test('allocate: stock goes down, other NGOs see "Taken by", and stock never goes below zero', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  centre(db, 'A', 'Taman Rimbun', { food_pack: 5, water: 2 });
  const n1 = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'high', people: 4, items: { food_pack: 4, water: 4 } }, T0);
  const n2 = store.addNeed(db, { area: 'Taman Rimbun', urgency: 'medium', people: 2, items: { food_pack: 3 } }, T0);

  assert.equal((await call(`/api/allocate/needs/${n1}/allocate`, {})).status, 403, 'no organisation');

  // Accept the suggestion: 4 food packs and the 2 waters there are.
  const r = await call(`/api/allocate/needs/${n1}/allocate`, { org: KASIH, actor: 'Siti (demo)' });
  assert.equal(r.status, 200);
  assert.equal(r.body.need.taken_by, KASIH);
  assert.deepEqual(r.body.need.still_needed, { water: 2 });
  assert.deepEqual(r.body.centres[0].stock, { food_pack: 1, water: 0, blanket: 0, hygiene_kit: 0 });

  // Another NGO sees it taken, and can't allocate to it.
  const other = (await call('/api/allocate?org=' + encodeURIComponent(SURAU))).body;
  assert.equal(other.needs.find(n => n.id === n1).taken_by, KASIH);
  assert.ok(!other.plan.lines.some(l => l.need_id === n1));
  const clash = await call(`/api/allocate/needs/${n1}/allocate`, { org: SURAU, lines: [{ centre_id: 'A', item: 'food_pack', qty: 1 }] });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error, `Taken by ${KASIH}`);

  // More than the centre has: refused, and nothing moves (all lines or none).
  const over = await call(`/api/allocate/needs/${n2}/allocate`, { org: SURAU, lines: [
    { centre_id: 'A', item: 'food_pack', qty: 1 }, { centre_id: 'A', item: 'food_pack', qty: 2 },
  ] });
  assert.equal(over.status, 409);
  assert.equal(store.listCentres(db)[0].stock.food_pack, 1);
  assert.equal(store.getNeed(db, n2, T0).taken_by, null);
  // More than the need asks for, or nonsense quantities.
  assert.equal((await call(`/api/allocate/needs/${n2}/allocate`, { org: SURAU, lines: [{ centre_id: 'A', item: 'food_pack', qty: 4 }] })).status, 400);
  assert.equal((await call(`/api/allocate/needs/${n2}/allocate`, { org: SURAU, lines: [{ centre_id: 'A', item: 'food_pack', qty: -1 }] })).status, 400);
  assert.equal((await call(`/api/allocate/needs/${n2}/allocate`, { org: SURAU, lines: [{ centre_id: 'A', item: 'food_pack', qty: 1.5 }] })).status, 400);
  // Stock can't be set below zero either, and the table refuses it directly.
  assert.equal((await call('/api/allocate/centres/A/stock', { org: SURAU, item: 'water', qty: -3 })).status, 400);
  assert.throws(() => db.prepare("UPDATE relief_stock SET qty = -1 WHERE centre_id = 'A'").run());

  const ok = await call(`/api/allocate/needs/${n2}/allocate`, { org: SURAU, lines: [{ centre_id: 'A', item: 'food_pack', qty: 1 }] });
  assert.equal(ok.status, 200);
  for (const c of store.listCentres(db)) for (const q of Object.values(c.stock)) assert.ok(q >= 0);
  assert.equal(store.listCentres(db)[0].stock.food_pack, 0);
  // Nothing left: the plan has no line to take from.
  assert.equal((await call(`/api/allocate/needs/${n2}/allocate`, { org: SURAU })).status, 409);
});

test('done when: a shortage posted here shows in Give, with no names or exact places', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  centre(db, 'A', 'Taman Rimbun', { blanket: 1 });
  store.addNeed(db, { checkinId: 'c1', area: 'Taman Rimbun', urgency: 'high', healthNeed: true, people: 5, items: { blanket: 5 } }, T0);

  const view = (await call('/api/allocate?org=' + encodeURIComponent(KASIH))).body;
  assert.deepEqual(view.plan.shortages, { blanket: 4 });

  const p = await call('/api/allocate/shortages', { org: KASIH, actor: 'Siti (demo)', item: 'blanket', qty: 4, area: 'Taman Rimbun' });
  assert.equal(p.status, 201);
  assert.equal(p.body.program.kind, 'goods');

  const give = (await call('/api/give/programs')).body.programs;
  assert.equal(give.length, 1);
  assert.deepEqual(
    { org: give[0].org, item: give[0].item, area: give[0].area, goal: give[0].goal_qty, still: give[0].still_needed },
    { org: KASIH, item: 'blanket', area: 'Taman Rimbun', goal: 4, still: 4 });
  assert.equal(give[0].share_url, `/share/${give[0].id}`);
  const text = JSON.stringify(give);
  for (const bad of ['health', 'Siti', 'c1', 'people']) assert.ok(!text.includes(bad), `Give leaks "${bad}"`);

  // Posting again updates the same program, never a second one.
  const again = await call('/api/allocate/shortages', { org: KASIH, item: 'blanket', qty: 6, area: 'Taman Rimbun' });
  assert.equal(again.status, 200);
  assert.equal(again.body.created, false);
  const give2 = (await call('/api/give/programs')).body.programs;
  assert.equal(give2.length, 1);
  assert.equal(give2[0].goal_qty, 6);
  assert.equal((await call(`/api/give/programs/${give2[0].id}`)).body.program.still_needed, 6);

  assert.equal((await call('/api/allocate/shortages', { org: KASIH, item: 'gold', qty: 1 })).status, 400);
  assert.equal((await call('/api/allocate/shortages', { org: KASIH, item: 'blanket', qty: 0 })).status, 400);
  assert.equal((await call('/api/allocate/shortages', { org: 'Fake NGO', item: 'blanket', qty: 1 })).status, 403);
});

test('a check-in becomes one need, even if sent twice, and bad check-ins are refused', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  const body = { checkinId: 'ci-9', area: 'Bukit Indah', urgency: 'medium', people: 3, items: { water: 2 } };
  const a = await call('/api/demo/allocate/checkin', body);
  const b = await call('/api/demo/allocate/checkin', body);
  assert.equal(a.body.id, b.body.id);
  assert.equal(store.listNeeds(db, T0).length, 1);
  assert.equal((await call('/api/demo/allocate/checkin', { ...body, checkinId: 'x', urgency: 'extreme' })).status, 400);
  assert.equal((await call('/api/demo/allocate/checkin', { ...body, checkinId: 'y', people: 0 })).status, 400);
  assert.equal((await call('/api/demo/allocate/checkin', { ...body, checkinId: 'z', items: {} })).status, 400);
});

test('demo seed is fictional and leaves every stock at zero or more after accepting the whole plan', () => {
  const db = new DatabaseSync(':memory:');
  store.ensureSchema(db);
  store.seedDemo(db, T0);
  store.seedDemo(db, T0);
  assert.ok(store.listCentres(db).every(c => c.name.endsWith('(demo)')));
  for (const l of store.suggestPlan(db, T0, KASIH).lines) {
    if (l.take.length) store.allocate(db, l.need_id, { org: KASIH, actor: 'demo', lines: l.take }, T0);
  }
  for (const c of store.listCentres(db)) for (const q of Object.values(c.stock)) assert.ok(q >= 0);
});
