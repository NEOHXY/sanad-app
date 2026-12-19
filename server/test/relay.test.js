'use strict';
// T19 · Offline SOS by QR relay, on the S1 server. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createClock } = require('../src/clock');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

async function start() {
  const clock = createClock(() => T0);
  const db = openDb(':memory:');
  const app = createApp({ db, clock, config: loadConfig({ WORKER_INTERVAL_S: '3600' }) });
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body) => {
    const r = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: r.status, body: json };
  };
  const post = (p, b) => call('POST', p, b);
  const trip = await post('/api/trips', {
    request_id: 'start-1', driver_name: 'Aina (demo)', contact_name: 'Mum (demo)', consent_mosque: true,
  });
  return { db, base, post, get: (p) => call('GET', p), tripId: trip.body.trip_id, close: () => server.close() };
}

const payload = (tripId, extra = {}) => JSON.stringify({
  v: 1, k: 'sos', id: 'SOS-A1B2C3D4E5', t: tripId, at: T0 - 120_000,
  f: [2.2741, 102.2486, 15, T0 - 125_000], n: 'Hurt leg (demo)', ...extra,
});

test('duplicate uploads, from two passers-by, make one incident', async (t) => {
  const h = await start(); t.after(h.close);
  const a = await h.post('/api/relay/sos', { payload: payload(h.tripId), relayed_by: 'passer-by (demo)' });
  assert.equal(a.status, 201);
  assert.match(a.body.incident_id, /^INC-/);
  assert.equal(a.body.duplicate, false);

  const b = await h.post('/api/relay/sos', { payload: payload(h.tripId), relayed_by: 'Second passer-by (demo)' });
  assert.equal(b.status, 201);
  assert.equal(b.body.incident_id, a.body.incident_id);
  assert.equal(b.body.duplicate, true);

  const n = h.db.prepare('SELECT COUNT(*) AS n FROM incidents WHERE trip_id = ?').get(h.tripId).n;
  assert.equal(Number(n), 1);
});

test('relay shows in the timeline, with who uploaded it, and the offline fix', async (t) => {
  const h = await start(); t.after(h.close);
  const a = await h.post('/api/relay/sos', { payload: payload(h.tripId), relayed_by: 'passer-by (demo)' });
  const inc = (await h.get('/api/inbox/incidents')).body.incidents.find((i) => i.id === a.body.incident_id);
  assert.ok(inc, 'incident is in the contact inbox');
  const relay = inc.timeline.find((e) => e.action === 'sos_arrived_by_relay');
  assert.ok(relay, 'timeline has the relay entry');
  assert.equal(relay.actor, 'passer-by (demo)');
  assert.match(relay.detail, /SOS-A1B2C3D4E5/);
  assert.match(relay.detail, /made offline at 12:58:00 MYT/);
  const facts = JSON.parse(h.db.prepare('SELECT facts FROM incidents WHERE id = ?').get(a.body.incident_id).facts);
  assert.equal(facts.last_fix.lat, 2.2741);
});

test('an SOS made on an earlier day shows its date in MYT', async (t) => {
  const h = await start(); t.after(h.close);
  const a = await h.post('/api/relay/sos', { payload: payload(h.tripId, { at: T0 - 20 * 3600_000, f: null }) });
  const inc = (await h.get('/api/inbox/incidents')).body.incidents.find((i) => i.id === a.body.incident_id);
  const relay = inc.timeline.find((e) => e.action === 'sos_arrived_by_relay');
  assert.match(relay.detail, /made offline at 18 Dec 2026, 17:00:00 MYT/);
});

test('relay joins the trip\'s open incident made by "Get help now"', async (t) => {
  const h = await start(); t.after(h.close);
  const help = await h.post(`/api/trips/${h.tripId}/help`, { request_id: 'h1', source: 'get_help_now' });
  const a = await h.post('/api/relay/sos', { payload: payload(h.tripId) });
  assert.equal(a.body.incident_id, help.body.incident_id);
});

test('bad payloads are 400; unknown trip is 404', async (t) => {
  const h = await start(); t.after(h.close);
  const bad = [
    {},
    { payload: 'not json' },
    { payload: '[]' },
    { payload: payload(h.tripId, { v: 2 }) },
    { payload: payload(h.tripId, { id: 'x' }) },
    { payload: payload(h.tripId, { at: 'yesterday' }) },
    { payload: payload(h.tripId, { at: T0 + 3600_000 }) },
    { payload: payload(h.tripId, { f: [200, 0, 1, T0] }) },
    { payload: payload(h.tripId, { n: 5 }) },
  ];
  for (const b of bad) {
    const r = await h.post('/api/relay/sos', b);
    assert.equal(r.status, 400, JSON.stringify(b));
  }
  assert.equal((await h.post('/api/relay/sos', '{oops')).status, 400);
  assert.equal((await h.post('/api/relay/sos', { payload: payload('TRIP-NOPE0000') })).status, 404);
  assert.equal(Number(h.db.prepare('SELECT COUNT(*) AS n FROM incidents').get().n), 0);
});

test('relay page and the vendored QR library are served', async (t) => {
  const h = await start(); t.after(h.close);
  const page = await fetch(h.base + '/relay.html');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /sms:/);
  assert.doesNotMatch(html, /999/);
  assert.equal((await fetch(h.base + '/relay-assets/qrcode.js')).status, 200);
});
