// T21 · API. Fictional data only.
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const saferoute = require('../router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const AUTH = 'Demo authority (demo)';
const KASIH = 'Kasih Relief (demo)';
const RESIDENTS = 'Taman Rimbun residents (demo)';

async function app() {
  const db = new DatabaseSync(':memory:');
  let clock = T0;
  const a = express();
  a.use(saferoute({ db, now: () => clock, simulated: () => true, demoRoutes: true }));
  const server = a.listen(0);
  await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, body) => {
    const r = await fetch(url + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    return { status: r.status, body: await r.json() };
  };
  // An official list with one open centre east of the start, on the same street.
  await call('/api/saferoute/official/centres', { org: AUTH, centres: [{ id: 'C1', name: 'Hall (demo)', area: 'East', node: 'c5r2' }] });
  return { db, server, call, tick: ms => { clock += ms; } };
}

test('every route and map answer carries "Advice only. Follow the authorities."', async t => {
  const { server, call } = await app();
  t.after(() => server.close());
  const m = await call('/api/saferoute/map');
  const r = await call('/api/saferoute/route?x=0&y=400');
  for (const x of [m, r]) {
    assert.equal(x.status, 200);
    assert.equal(x.body.advice.en, 'Advice only. Follow the authorities.');
    assert.ok(x.body.advice.bm);
  }
  assert.equal(r.body.route.centre_id, 'C1');
  assert.equal(m.body.centres[0].source.kind, 'official');
});

test('a public report shows as Reported and does not change the route until a verified org confirms it', async t => {
  const { server, call } = await app();
  t.after(() => server.close());
  const rep = await call('/api/saferoute/hazards', { kind: 'flood_zone', shape: 'circle', x: 500, y: 400, r: 60 });
  assert.equal(rep.status, 201);
  assert.equal(rep.body.hazard.status, 'reported');
  assert.equal(rep.body.hazard.reported_by, 'Public');

  let r = await call('/api/saferoute/route?x=0&y=400');
  assert.equal(r.body.route.length_m, 1000);
  assert.deepEqual(r.body.route.reported_on_route, [rep.body.hazard.id]);

  assert.equal((await call(`/api/saferoute/hazards/${rep.body.hazard.id}/confirm`, {})).status, 403, 'the public cannot confirm');
  assert.equal((await call(`/api/saferoute/hazards/${rep.body.hazard.id}/confirm`, { org: RESIDENTS })).status, 403, 'an unverified group cannot confirm');
  const ok = await call(`/api/saferoute/hazards/${rep.body.hazard.id}/confirm`, { org: KASIH });
  assert.equal(ok.body.hazard.status, 'confirmed');
  assert.equal(ok.body.hazard.confirmed_by, KASIH);

  r = await call('/api/saferoute/route?x=0&y=400');
  assert.ok(r.body.route.length_m > 1000);
  assert.deepEqual(r.body.route.avoided, [rep.body.hazard.id]);

  await call(`/api/saferoute/hazards/${rep.body.hazard.id}/clear`, { org: KASIH });
  r = await call('/api/saferoute/route?x=0&y=400');
  assert.equal(r.body.route.length_m, 1000);
});

test('an authority hazard is confirmed at once, with an official source; it ends at its end time', async t => {
  const { server, call, tick } = await app();
  t.after(() => server.close());
  const h = await call('/api/saferoute/hazards', { org: AUTH, kind: 'closed_road', shape: 'road', a: 'c2r2', b: 'c3r2', ends_at: T0 + 60 * 60000 });
  assert.equal(h.body.hazard.status, 'confirmed');
  assert.equal(h.body.hazard.source.kind, 'official');
  assert.equal((await call('/api/saferoute/route?x=0&y=400')).body.route.length_m, 1400);
  tick(61 * 60000);
  assert.equal((await call('/api/saferoute/map')).body.hazards.length, 0);
  assert.equal((await call('/api/saferoute/route?x=0&y=400')).body.route.length_m, 1000);
});

test('only an authority posts the official list; verified orgs set a centre open, full or closed', async t => {
  const { server, call } = await app();
  t.after(() => server.close());
  const list = [{ id: 'C2', name: 'Other (demo)', node: 'c0r0' }];
  assert.equal((await call('/api/saferoute/official/centres', { org: KASIH, centres: list })).status, 403);
  assert.equal((await call('/api/saferoute/centres/C1/status', { status: 'full' })).status, 403);
  const full = await call('/api/saferoute/centres/C1/status', { org: KASIH, status: 'full' });
  assert.equal(full.body.centre.status, 'full');
  const r = await call('/api/saferoute/route?x=0&y=400');
  assert.equal(r.body.route, null);
  assert.equal(r.body.reason, 'no_open_centre');
});

test('bad input is refused, and the start point is never stored', async t => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  assert.equal((await call('/api/saferoute/route?x=-5&y=0')).status, 400);
  assert.equal((await call('/api/saferoute/route?x=0&y=0&to=NOPE')).status, 404);
  assert.equal((await call('/api/saferoute/hazards', { kind: 'meteor', x: 1, y: 1 })).status, 400);
  assert.equal((await call('/api/saferoute/hazards', { kind: 'flood_zone', x: 5000, y: 1 })).status, 400);
  assert.equal((await call('/api/saferoute/hazards', { kind: 'closed_road', shape: 'road', a: 'c0r0', b: 'c5r4' })).status, 400);
  assert.equal((await call('/api/saferoute/hazards', { org: 'Fake NGO', kind: 'flood_zone', x: 1, y: 1 })).status, 403);
  const before = db.prepare('SELECT COUNT(*) AS n FROM sr_events').get().n;
  await call('/api/saferoute/route?x=123&y=456');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sr_events').get().n, before);
  const dump = JSON.stringify(db.prepare('SELECT * FROM sr_hazards').all()) + JSON.stringify(db.prepare('SELECT * FROM sr_centres').all());
  assert.ok(!dump.includes('456'));
});

test('demo seed: fictional, marked (demo), with a confirmed flood, a closed road and a reported landslide', () => {
  const db = new DatabaseSync(':memory:');
  store.ensureSchema(db);
  store.seedDemo(db, T0);
  const c = store.listCentres(db);
  assert.ok(c.every(x => x.name.endsWith('(demo)')));
  const h = store.listHazards(db, T0);
  assert.deepEqual(h.map(x => x.status).sort(), ['confirmed', 'confirmed', 'reported']);
});
