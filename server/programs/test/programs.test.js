const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const access = require('../access');
const programsRouter = require('../router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const A = access.DEMO_ACTORS;
const kasih = A['kasih-admin'].orgs[0];
const rimbun = A['rimbun-admin'].orgs[0];

function fresh() { const db = new DatabaseSync(':memory:'); store.ensureSchema(db); return db; }
function drive(db, extra = {}) {
  return store.createProgram(db, {
    kind: 'fundraising', title: 'Flood relief (demo)', goal_rm: 1000,
    items: [{ key: 'rice', needed: 10, unit: 'bag' }, { key: 'blanket', needed: 5, unit: 'piece' }], ...extra,
  }, kasih, 'kasih-admin', T0);
}
const member = orgId => access.checkOrgMember(A['kasih-member'], orgId);
const stranger = orgId => access.checkOrgMember(A['rimbun-admin'], orgId);

test('only a verified org admin can publish a money program', () => {
  const money = { kind: 'fundraising', goal_rm: 100 };
  assert.equal(access.checkPublish(A['kasih-admin'], 'kasih', true).ok, true);
  assert.equal(access.checkPublish(A['kasih-member'], 'kasih', true).error, 'not_admin');
  assert.equal(access.checkPublish(A['surau-admin'], 'surau', true).error, 'org_not_verified');
  assert.equal(access.checkPublish(A['public'], 'kasih', true).error, 'not_member');
  assert.equal(access.checkPublish(null, 'kasih', true).error, 'not_member');
  assert.equal(store.takesMoney(money), true);
  // A community group can still run a goods drive or a volunteer call.
  assert.equal(access.checkPublish(A['rimbun-admin'], 'rimbun', false).ok, true);
});

test('three kinds, each with what its share card needs', () => {
  const db = fresh();
  const f = drive(db, { photo_url: '/x.svg' });
  const v = store.createProgram(db, { kind: 'volunteering', title: 'Clean-up (demo)', place: 'Surau (demo)', starts_at: T0 + 1e6, volunteers_needed: 3 }, rimbun, 'r', T0);
  const c = store.createProgram(db, { kind: 'charity', title: 'Iftar (demo)', place: 'Dewan (demo)', starts_at: T0 + 1e6, theme: 'Thanks', details: 'Dinner' }, rimbun, 'r', T0);

  const fc = store.shareCard(db, f.id, T0);
  assert.equal(fc.goal_sen, 100000); assert.equal(fc.raised_sen, 0); assert.equal(fc.photo_url, '/x.svg');
  assert.equal(fc.organiser.name, 'Kasih Relief (demo)'); assert.equal(fc.organiser.verified, true);
  const vc = store.shareCard(db, v.id, T0);
  assert.deepEqual([vc.place, vc.volunteers_needed, vc.volunteers_joined], ['Surau (demo)', 3, 0]);
  const cc = store.shareCard(db, c.id, T0);
  assert.deepEqual([cc.place, cc.theme, cc.details], ['Dewan (demo)', 'Thanks', 'Dinner']);

  assert.throws(() => store.createProgram(db, { kind: 'volunteering', title: 'x', goal_rm: 5, starts_at: T0, volunteers_needed: 1 }, kasih, 'k', T0), /goal_only_for_fundraising/);
  assert.throws(() => store.createProgram(db, { kind: 'charity', title: 'x', starts_at: T0 }, kasih, 'k', T0), /place_required/);
  assert.throws(() => store.createProgram(db, { kind: 'fundraising', title: 'x', items: [{ key: 'gold', needed: 1 }] }, kasih, 'k', T0), /bad_item/);
});

test('server adds up items and cash; nobody types totals in', () => {
  const db = fresh();
  const p = drive(db);
  store.createPledge(db, p.id, { kind: 'item', item_key: 'rice', qty: 4 }, T0);
  store.createPledge(db, p.id, { kind: 'item', item_key: 'rice', qty: 3 }, T0);
  store.createPledge(db, p.id, { kind: 'cash', amount_rm: '12.50' }, T0);
  store.createPledge(db, p.id, { kind: 'cash', amount_rm: 100 }, T0);
  const t = store.getProgram(db, p.id).totals;
  const rice = t.items.find(i => i.key === 'rice');
  assert.deepEqual([rice.pledged, rice.still_needed, rice.received], [7, 3, 0]);
  assert.equal(t.raised_sen, 11250);
  assert.equal(t.givers, 4);
  assert.equal(t.progress, 0.113);
  assert.equal(t.items_progress, 0.467); // 7 of 15
  assert.throws(() => store.createPledge(db, p.id, { kind: 'cash', amount_rm: '1.005' }, T0), /bad_amount/);
  assert.throws(() => store.createPledge(db, p.id, { kind: 'cash', amount_rm: -5 }, T0), /bad_amount/);
});

test('items only up to "still needed"', () => {
  const db = fresh();
  const p = drive(db);
  store.createPledge(db, p.id, { kind: 'item', item_key: 'blanket', qty: 4 }, T0);
  assert.throws(() => store.createPledge(db, p.id, { kind: 'item', item_key: 'blanket', qty: 2 }, T0),
    e => e.status === 409 && e.still_needed === 1);
  store.createPledge(db, p.id, { kind: 'item', item_key: 'blanket', qty: 1 }, T0);
  assert.throws(() => store.createPledge(db, p.id, { kind: 'item', item_key: 'blanket', qty: 1 }, T0), /item_fully_pledged/);
  assert.throws(() => store.createPledge(db, p.id, { kind: 'item', item_key: 'oil', qty: 1 }, T0), /item_not_in_program/);
  assert.throws(() => store.createPledge(db, p.id, { kind: 'item', item_key: 'rice', qty: 0 }, T0), /bad_qty/);
});

test('cash only where the program takes cash, and it is labelled simulated', () => {
  const db = fresh();
  const goods = store.createProgram(db, { kind: 'fundraising', title: 'Goods drive (demo)', items: [{ key: 'oil', needed: 5 }] }, rimbun, 'r', T0);
  assert.throws(() => store.createPledge(db, goods.id, { kind: 'cash', amount_rm: 10 }, T0), /program_takes_no_cash/);
  const p = drive(db);
  const { pledge } = store.createPledge(db, p.id, { kind: 'cash', amount_rm: 20 }, T0);
  assert.equal(pledge.simulated, true);
  assert.equal(pledge.status, 'received');
  assert.equal(pledge.steps.received_by, 'Simulated payment');
});

test('QR receipt: pledged → received at drop-off → given to a family', () => {
  const db = fresh();
  const p = drive(db);
  const { pledge, token } = store.createPledge(db, p.id, { kind: 'item', item_key: 'rice', qty: 2, giver_name: 'Hafiz (demo)' }, T0);
  assert.match(pledge.id, /^SND-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.equal(pledge.status, 'pledged');

  const rec = store.getReceipt(db, pledge.id, token);
  assert.equal(rec.qr, `SANAD1:${pledge.id}:${token}`);
  assert.throws(() => store.getReceipt(db, pledge.id, 'wrong'), /receipt_not_found/);
  assert.throws(() => store.getReceipt(db, pledge.id, undefined), /receipt_not_found/);

  assert.throws(() => store.markGiven(db, pledge.id, member, 'Kasih member (demo)', '', T0), /not_received_yet/);
  assert.throws(() => store.scanAtDropoff(db, rec.qr, stranger, 'x', T0 + 1), e => e.status === 403);
  assert.throws(() => store.scanAtDropoff(db, 'hello', member, 'x', T0 + 1), /not_a_sanad_receipt/);
  assert.throws(() => store.scanAtDropoff(db, `SANAD1:${pledge.id}:${'0'.repeat(24)}`, member, 'x', T0 + 1), /receipt_not_found/);

  const s1 = store.scanAtDropoff(db, rec.qr, member, 'Kasih member (demo)', T0 + 1000);
  assert.equal(s1.already, false);
  assert.equal(s1.receipt.status, 'received');
  assert.equal(s1.receipt.steps.received, T0 + 1000);
  const s2 = store.scanAtDropoff(db, rec.qr, member, 'Kasih member (demo)', T0 + 2000);
  assert.equal(s2.already, true);
  assert.equal(s2.receipt.steps.received, T0 + 1000, 'a second scan changes nothing');
  assert.equal(store.getProgram(db, p.id).totals.items.find(i => i.key === 'rice').received, 2);

  const g = store.markGiven(db, pledge.id, member, 'Kasih member (demo)', 'Family pack 12', T0 + 3000);
  assert.equal(g.receipt.status, 'given');
  assert.deepEqual(g.receipt.events.map(e => e.action), ['pledged', 'received', 'given']);
  assert.equal(store.markGiven(db, pledge.id, member, 'x', '', T0 + 4000).already, true);
});

test('volunteer sign-up counts once per person, up to the number needed', () => {
  const db = fresh();
  const v = store.createProgram(db, { kind: 'volunteering', title: 'Clean-up (demo)', starts_at: T0, volunteers_needed: 2 }, rimbun, 'r', T0);
  store.joinProgram(db, v.id, 'a', 'A', T0);
  assert.equal(store.joinProgram(db, v.id, 'a', 'A', T0).already, true);
  store.joinProgram(db, v.id, 'b', 'B', T0);
  assert.throws(() => store.joinProgram(db, v.id, 'c', 'C', T0), /full/);
  assert.equal(store.getProgram(db, v.id).totals.volunteers_joined, 2);
});

// ---------- HTTP: the server refuses what the app shouldn't do, and every phone sees a pledge ----------

function serve() {
  const db = new DatabaseSync(':memory:');
  const app = express();
  app.use(programsRouter({ db, now: () => T0, demoRoutes: true }));
  return new Promise(res => { const srv = app.listen(0, () => res({ srv, url: `http://127.0.0.1:${srv.address().port}` })); });
}
async function call(url, method, body, actor) {
  const headers = { 'content-type': 'application/json' };
  if (actor) headers['x-demo-actor'] = actor;
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
}

test('HTTP: unverified org cannot publish a money program, even with a changed app', async () => {
  const { srv, url } = await serve();
  try {
    const money = { kind: 'fundraising', title: 'x', goal_rm: 500, org_id: 'surau' };
    assert.equal((await call(`${url}/api/programs`, 'POST', money, 'surau-admin')).status, 403);
    assert.equal((await call(`${url}/api/programs`, 'POST', { ...money, org_id: 'kasih', org_verified: true }, 'surau-admin')).status, 403);
    assert.equal((await call(`${url}/api/programs`, 'POST', { ...money, org_id: 'kasih' })).status, 403);
    const ok = await call(`${url}/api/programs`, 'POST', { ...money, org_id: 'kasih' }, 'kasih-admin');
    assert.equal(ok.status, 201);
    assert.equal(ok.body.program.organiser.verified, true);
  } finally { srv.close(); }
});

test('HTTP: a pledge moves the progress bar on every phone, and the drop-off scan marks it received', async () => {
  const { srv, url } = await serve();
  try {
    const { body: { programs } } = await call(`${url}/api/demo/programs/seed`, 'POST', {});
    const p = programs.find(x => x.kind === 'fundraising');

    // Two "phones" listening.
    const phones = [listen(`${url}/api/programs/stream`), listen(`${url}/api/programs/stream`)];
    await Promise.all(phones.map(ph => ph.ready));

    const give = await call(`${url}/api/programs/${p.id}/pledges`, 'POST', { kind: 'item', item_key: 'rice', qty: 5 });
    assert.equal(give.status, 201);
    for (const ph of phones) {
      const upd = await ph.next();
      assert.equal(upd.id, p.id);
      assert.equal(upd.totals.items.find(i => i.key === 'rice').pledged, 5);
      assert.equal(upd.totals.items_progress, 0.043); // 5 of 115 items
    }

    const tooMany = await call(`${url}/api/programs/${p.id}/pledges`, 'POST', { kind: 'item', item_key: 'rice', qty: 999 });
    assert.equal(tooMany.status, 409);
    assert.equal(tooMany.body.still_needed, 35);

    const { receipt, token } = give.body;
    const rec = await call(`${url}/api/receipts/${receipt.id}?t=${token}`, 'GET');
    assert.equal(rec.body.receipt.simulated, true);
    const svg = await fetch(`${url}/api/receipts/${receipt.id}/qr.svg?t=${token}`);
    assert.match(await svg.text(), /^<svg/);
    assert.equal((await fetch(`${url}/api/receipts/${receipt.id}/qr.svg?t=nope`)).status, 404);

    assert.equal((await call(`${url}/api/dropoff/scan`, 'POST', { code: receipt.qr }, 'surau-admin')).status, 403);
    const scan = await call(`${url}/api/dropoff/scan`, 'POST', { code: receipt.qr }, 'kasih-member');
    assert.equal(scan.status, 200);
    assert.equal(scan.body.receipt.status, 'received');
    for (const ph of phones) assert.equal((await ph.next()).totals.items.find(i => i.key === 'rice').received, 5);

    const given = await call(`${url}/api/dropoff/pledges/${receipt.id}/given`, 'POST', { note: 'pack 3' }, 'kasih-member');
    assert.equal(given.body.receipt.status, 'given');
    const after = await call(`${url}/api/receipts/${receipt.id}?t=${token}`, 'GET');
    assert.equal(after.body.receipt.status, 'given');

    const list = await call(`${url}/api/dropoff/programs/${p.id}/pledges`, 'GET', null, 'public');
    assert.equal(list.status, 403);

    phones.forEach(ph => ph.close());
  } finally { srv.close(); srv.closeAllConnections(); }
});

function listen(url) {
  const queue = [], waiters = [];
  let buf = '', req, readyRes;
  const ready = new Promise(r => { readyRes = r; });
  req = http.get(url, res => {
    readyRes();
    res.setEncoding('utf8');
    res.on('data', chunk => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = block.split('\n').find(l => l.startsWith('data: '));
        if (!data) continue;
        const v = JSON.parse(data.slice(6));
        if (waiters.length) waiters.shift()(v); else queue.push(v);
      }
    });
  });
  req.on('error', () => {});
  return {
    ready,
    next: () => queue.length ? Promise.resolve(queue.shift()) : new Promise(r => waiters.push(r)),
    close: () => req.destroy(),
  };
}

test('T1 adapter: bearer token → actor with verified status from accounts', () => {
  const fakeAccounts = {
    userFromToken: (_db, tok) => (tok === 'good' ? { id: 'u1', name: 'Siti (demo)' } : null),
    me: () => ({ orgs: [
      { id: 'o1', name: 'Kasih Relief (demo)', kind: 'ngo', status: 'verified', role: 'admin' },
      { id: 'o2', name: 'Surau (demo)', kind: 'mosque', status: 'under_review', role: 'member' },
    ] }),
  };
  const getActor = access.fromAccounts(null, fakeAccounts);
  const req = h => ({ get: k => (k.toLowerCase() === 'authorization' ? h : undefined) });
  assert.equal(getActor(req(undefined)), null);
  assert.equal(getActor(req('Bearer bad')), null);
  const a = getActor(req('Bearer good'));
  assert.deepEqual(a.orgs.map(o => [o.id, o.verified, o.type]), [['o1', true, 'ngo'], ['o2', false, 'community']]);
  assert.equal(access.checkPublish(a, 'o1', true).ok, true);
  assert.equal(access.checkPublish(a, 'o2', true).error, 'org_not_verified');
});
