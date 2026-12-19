'use strict';
// T23 · Hazard reports. All names and places are fictional (demo).
const test = require('node:test');
const assert = require('node:assert');
const Database = require('better-sqlite3');
const express = require('express');
const accounts = require('../../accounts/router');
const acc = require('../../accounts/store');
const hazards = require('../router');
const sr = require('../../saferoute/store');
const { planRoute } = require('../../saferoute/route');
const { buildTown } = require('../../saferoute/town');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

async function boot() {
  const db = new Database(':memory:');
  const app = express();
  app.use(accounts({ db, now: () => T0 }));
  app.use(hazards({ db, now: () => T0, seed: false }));
  const server = await new Promise(res => { const sv = app.listen(0, () => res(sv)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  return { db, call, close: () => server.close() };
}

// An NGO with one admin; verified only when asked. Uses T1's own store functions.
function ngo(db, name, phone, verified, kind = 'ngo') {
  const admin = acc.signIn(db, { name: name + ' admin (demo)', phone }, T0);
  const org = acc.createOrg(db, admin.user.id, { name, kind }, T0);
  if (verified) {
    const rev = acc.signIn(db, { name: 'Reviewer (demo)', phone: '012-000 0999' }, T0);
    acc.makeReviewer(db, rev.user.id);
    acc.applyForVerification(db, admin.user.id, org.id, { reg_no: 'PPM-000-00-DEMO' }, T0);
    acc.review(db, rev.user.id, org.id, { decision: 'verified' }, T0);
  }
  return { token: admin.token, org };
}

test('signed-out users cannot report; a signed-in user report shows "Reported"', async () => {
  const h = await boot();
  try {
    assert.equal((await h.call('POST', '/api/hazards', { type: 'landslide', x: 300, y: 100 })).status, 401);
    const u = acc.signIn(h.db, { name: 'Aina (demo)', phone: '012-000 0101' }, T0);
    const res = await h.call('POST', '/api/hazards', { type: 'landslide', x: 300, y: 100, note: 'Mud (demo)' }, u.token);
    assert.equal(res.status, 201);
    assert.equal(res.body.hazard.status, 'reported');
    assert.equal(res.body.hazard.label.en, 'Landslide · Reported');
    assert.equal(res.body.hazard.label.bm, 'Tanah runtuh · Dilaporkan');
    assert.equal(res.body.hazard.reported_by, 'Aina (demo)');
    assert.equal((await h.call('POST', '/api/hazards', { type: 'tsunami', x: 1, y: 1 }, u.token)).status, 400);
  } finally { h.close(); }
});

test('a plain user, an unverified NGO and a verified mosque cannot confirm; a verified NGO can', async () => {
  const h = await boot();
  try {
    const u = acc.signIn(h.db, { name: 'Aina (demo)', phone: '012-000 0101' }, T0);
    const id = (await h.call('POST', '/api/hazards', { type: 'road_flooded', x: 500, y: 400 }, u.token)).body.hazard.id;

    assert.equal((await h.call('POST', `/api/hazards/${id}/confirm`, {}, u.token)).status, 403);
    const unverified = ngo(h.db, 'Kumpulan Baru (demo)', '012-000 0201', false);
    const r1 = await h.call('POST', `/api/hazards/${id}/confirm`, { org_id: unverified.org.id }, unverified.token);
    assert.equal(r1.status, 403);
    assert.equal(r1.body.code, 'org_not_verified');
    const mosque = ngo(h.db, 'Surau Rimbun (demo)', '012-000 0301', true, 'mosque');
    assert.equal((await h.call('POST', `/api/hazards/${id}/confirm`, { org_id: mosque.org.id }, mosque.token)).status, 403);
    // A user cannot act for a verified NGO they are not part of.
    const real = ngo(h.db, 'Kasih Relief (demo)', '012-000 0401', true);
    assert.equal((await h.call('POST', `/api/hazards/${id}/confirm`, { org_id: real.org.id }, u.token)).body.code, 'not_member');
    assert.equal(sr.getHazard(h.db, id).status, 'reported');

    const ok = await h.call('POST', `/api/hazards/${id}/confirm`, { org_id: real.org.id }, real.token);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.hazard.status, 'confirmed');
    assert.equal(ok.body.hazard.label.en, 'Road flooded · Confirmed by Kasih Relief (demo)');

    assert.equal((await h.call('POST', `/api/hazards/${id}/clear`, { org_id: unverified.org.id }, unverified.token)).status, 403);
    const cl = await h.call('POST', `/api/hazards/${id}/clear`, { org_id: real.org.id }, real.token);
    assert.equal(cl.body.hazard.status, 'cleared');
    assert.equal((await h.call('GET', '/api/hazards')).body.hazards.length, 0);
  } finally { h.close(); }
});

test('only a confirmed report changes the safe route', async () => {
  const h = await boot();
  try {
    const town = buildTown();
    const route = () => planRoute(town, {
      start: { x: 0, y: 400 }, centres: [{ id: 'C', node: 'c5r2', status: 'open' }], hazards: sr.listHazards(h.db, T0),
    }).route;
    const u = acc.signIn(h.db, { name: 'Aina (demo)', phone: '012-000 0101' }, T0);
    const id = (await h.call('POST', '/api/hazards', { type: 'road_flooded', x: 500, y: 400 }, u.token)).body.hazard.id;
    assert.deepEqual(route().avoided, []);
    assert.deepEqual(route().reported_on_route, [id]);
    assert.equal(route().length_m, 1000);

    const real = ngo(h.db, 'Kasih Relief (demo)', '012-000 0401', true);
    await h.call('POST', `/api/hazards/${id}/confirm`, { org_id: real.org.id }, real.token);
    assert.deepEqual(route().avoided, [id]);
    assert.ok(route().length_m > 1000, 'goes around the confirmed flood');
  } finally { h.close(); }
});

test('a same-type report near an open one is merged; a different type nearby is flagged', async () => {
  const h = await boot();
  try {
    const a = acc.signIn(h.db, { name: 'Aina (demo)', phone: '012-000 0101' }, T0);
    const b = acc.signIn(h.db, { name: 'Badrul (demo)', phone: '012-000 0102' }, T0);
    const first = (await h.call('POST', '/api/hazards', { type: 'road_flooded', x: 500, y: 400 }, a.token)).body;
    const again = await h.call('POST', '/api/hazards', { type: 'road_flooded', x: 540, y: 420 }, b.token);
    assert.equal(again.status, 200);
    assert.equal(again.body.merged, true);
    assert.equal(again.body.hazard.id, first.hazard.id);
    assert.equal(again.body.hazard.reports, 2);

    const far = await h.call('POST', '/api/hazards', { type: 'road_flooded', x: 100, y: 100 }, b.token);
    assert.equal(far.body.merged, false);
    const slide = await h.call('POST', '/api/hazards', { type: 'landslide', x: 560, y: 400 }, b.token);
    assert.equal(slide.body.merged, false);
    assert.deepEqual(slide.body.hazard.near, [first.hazard.id]);
    assert.equal((await h.call('GET', '/api/hazards')).body.hazards.length, 3);
  } finally { h.close(); }
});

test('demo seed is fictional and marked (demo)', () => {
  const db = new Database(':memory:');
  const store = require('../store');
  store.ensureSchema(db);
  store.seedDemo(db, T0);
  const list = store.list(db, T0);
  assert.equal(list.length, 3);
  assert.ok(list.every(x => x.demo && /\(demo\)/.test(x.note) && /\(demo\)/.test(x.reported_by)));
  assert.equal(list.filter(x => x.status === 'confirmed').length, 1);
  store.seedDemo(db, T0);
  assert.equal(store.list(db, T0).length, 3, 'seeds only once');
});
