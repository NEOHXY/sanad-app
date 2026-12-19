// T13 · Aid delivered. Fictional data only.
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const aid = require('../router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const H = 3600 * 1000;
const need = { area: 'Kampung Demo A (demo)', person: 'Puan Siti (demo)', household: 4, items: [{ item: 'Rice 5 kg', qty: 1 }] };
const alloc = { ngo: 'Masjid Demo (demo)', helper: 'Brother Imran (demo)' };

function db() { const d = new DatabaseSync(':memory:'); store.ensureSchema(d); return d; }

async function app() {
  const d = new DatabaseSync(':memory:');
  let clock = T0;
  const a = express();
  a.use(aid({ db: d, now: () => clock, simulated: () => true, noHelpS: 3600 }));
  const server = a.listen(0);
  await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, body) => {
    const r = await fetch(url + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    return { status: r.status, body: await r.json() };
  };
  return { db: d, server, call, tick: (ms) => { clock += ms; } };
}

test('happy path: allocated, delivered with a code, person taps Received, case closes', () => {
  const d = db();
  const { case: c } = store.openCase(d, need, T0);
  assert.strictEqual(c.status, 'open');
  store.allocateCase(d, c.id, alloc, T0 + 1000);
  const del = store.markDelivered(d, c.id, 'Brother Imran (demo)', T0 + 2000);
  assert.strictEqual(del.status, 'delivered');
  assert.match(del.receipt_code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.strictEqual(del.closed, false, 'Delivered must not close the case');
  const rec = store.markReceived(d, c.id, 'Puan Siti (demo)', del.receipt_code, T0 + 3000);
  assert.strictEqual(rec.status, 'received');
  assert.strictEqual(rec.closed, true);
  assert.strictEqual(rec.closed_by, 'Puan Siti (demo)');
  assert.deepStrictEqual(rec.timeline.map(e => e.action), ['case_opened', 'allocated', 'delivered', 'received']);
});

test('a case closes only by Received or NGO close with a reason', () => {
  const d = db();
  const { case: c } = store.openCase(d, need, T0);
  // Received before anything was delivered is refused.
  assert.throws(() => store.markReceived(d, c.id, 'x', null, T0), e => e.status === 409);
  store.allocateCase(d, c.id, alloc, T0);
  assert.throws(() => store.markReceived(d, c.id, 'x', null, T0), e => e.status === 409);
  store.markDelivered(d, c.id, null, T0);
  assert.strictEqual(store.getCase(d, c.id, T0 + 10 * H).closed, false, 'still open hours after Delivered');
  // NGO close needs a reason and a name.
  assert.throws(() => store.closeByNgo(d, c.id, 'Ustazah Aminah (demo)', '  ', T0), e => e.status === 400);
  assert.throws(() => store.closeByNgo(d, c.id, '', 'Moved to relief centre', T0), e => e.status === 400);
  const closed = store.closeByNgo(d, c.id, 'Ustazah Aminah (demo)', 'Family moved to relief centre', T0);
  assert.strictEqual(closed.status, 'closed');
  assert.strictEqual(closed.close_reason, 'Family moved to relief centre');
  // Nothing works on a closed case.
  assert.throws(() => store.markReceived(d, c.id, 'x', null, T0), e => e.status === 409);
  assert.throws(() => store.markNotReceived(d, c.id, 'x', null, T0), e => e.status === 409);
  assert.throws(() => store.allocateCase(d, c.id, alloc, T0), e => e.status === 409);
  assert.throws(() => store.closeByNgo(d, c.id, 'a', 'b', T0), e => e.status === 409);
});

test('wrong receipt code is refused', () => {
  const d = db();
  const { case: c } = store.openCase(d, need, T0);
  store.allocateCase(d, c.id, alloc, T0);
  const del = store.markDelivered(d, c.id, null, T0);
  const wrong = del.receipt_code === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA';
  assert.throws(() => store.markReceived(d, c.id, 'x', wrong, T0), e => e.status === 400);
  assert.strictEqual(store.markReceived(d, c.id, 'x', del.receipt_code.toLowerCase(), T0).status, 'received');
});

test('"Nothing came" keeps the case open, clears the code, and restarts the wait', () => {
  const d = db();
  const { case: c } = store.openCase(d, need, T0);
  store.allocateCase(d, c.id, alloc, T0);
  store.markDelivered(d, c.id, null, T0 + H);
  const nr = store.markNotReceived(d, c.id, 'Puan Siti (demo)', 'No one came', T0 + 2 * H);
  assert.strictEqual(nr.status, 'not_received');
  assert.strictEqual(nr.closed, false);
  assert.strictEqual(nr.receipt_code, null);
  assert.strictEqual(nr.waiting_since, T0 + 2 * H);
  // Help can be sent again, and a new code is made.
  store.allocateCase(d, c.id, { ...alloc, helper: 'Sister Nurul (demo)' }, T0 + 3 * H);
  const again = store.markDelivered(d, c.id, null, T0 + 4 * H);
  assert.strictEqual(again.helper, 'Sister Nurul (demo)');
  assert.ok(again.receipt_code);
  // "Nothing came" before any help is refused.
  const { case: c2 } = store.openCase(d, { ...need, person: 'Encik Ali (demo)' }, T0);
  assert.throws(() => store.markNotReceived(d, c2.id, 'x', null, T0), e => e.status === 409);
});

test('waiting view: area totals only, after the set time, no names', () => {
  const d = db();
  const a1 = store.openCase(d, need, T0).case;
  store.openCase(d, { ...need, person: 'Encik Ali (demo)' }, T0 + H);
  store.openCase(d, { ...need, area: 'Taman Demo B (demo)', person: 'Cik Mei (demo)' }, T0 + 5 * H);
  const delivered = store.openCase(d, { ...need, area: 'Taman Demo C (demo)', person: 'Mr Raju (demo)' }, T0).case;
  store.allocateCase(d, delivered.id, alloc, T0);
  store.markDelivered(d, delivered.id, null, T0);

  const now = T0 + 6 * H;
  const areas = store.waitingAreas(d, now, 3 * 3600);
  assert.deepStrictEqual(areas, [{ area: 'Kampung Demo A (demo)', cases: 2, longest_wait_s: 6 * 3600 }]);
  assert.ok(!JSON.stringify(areas).includes('Siti'));
  // Delivered (waiting for the person) is not "no help". Closed cases drop off.
  store.closeByNgo(d, a1.id, 'Ustazah Aminah (demo)', 'Duplicate of another case', now);
  assert.deepStrictEqual(store.waitingAreas(d, now, 3 * 3600), [{ area: 'Kampung Demo A (demo)', cases: 1, longest_wait_s: 5 * 3600 }]);
});

test('openCase is idempotent on needRef', () => {
  const d = db();
  const a = store.openCase(d, { ...need, needRef: 'checkin-7' }, T0);
  const b = store.openCase(d, { ...need, needRef: 'checkin-7' }, T0 + 1000);
  assert.strictEqual(a.case.id, b.case.id);
  assert.strictEqual(b.created, false);
  assert.strictEqual(store.listCases(d, T0).length, 1);
});

test('HTTP: full loop and the waiting view', async (t) => {
  const { db: d, server, call, tick } = await app();
  t.after(() => server.close());
  const c = store.openCase(d, need, T0).case;
  let r = await call(`/api/aid/cases/${c.id}/delivered`, { actor: 'x' });
  assert.strictEqual(r.status, 409);
  r = await call(`/api/aid/cases/${c.id}/allocate`, alloc);
  assert.strictEqual(r.body.case.status, 'allocated');
  tick(2 * H);
  r = await call('/api/aid/waiting');
  assert.strictEqual(r.body.no_help_s, 3600);
  assert.deepStrictEqual(r.body.areas.map(a => a.area), ['Kampung Demo A (demo)']);
  r = await call(`/api/aid/cases/${c.id}/delivered`, { actor: 'Brother Imran (demo)' });
  const code = r.body.case.receipt_code;
  r = await call('/api/aid/waiting');
  assert.deepStrictEqual(r.body.areas, []);
  r = await call(`/api/aid/cases/${c.id}`);
  assert.strictEqual(r.body.case.receipt_code, code);
  r = await call(`/api/aid/cases/${c.id}/close`, { actor: 'Ustazah Aminah (demo)' });
  assert.strictEqual(r.status, 400);
  r = await call(`/api/aid/cases/${c.id}/received`, { actor: 'Puan Siti (demo)', code });
  assert.strictEqual(r.body.case.status, 'received');
  r = await call(`/api/aid/cases/${c.id}/not-received`, {});
  assert.strictEqual(r.status, 409);
  r = await call('/api/aid/cases/nope');
  assert.strictEqual(r.status, 404);
});
