'use strict';
// T9 flood warnings over HTTP, on the shared app database with T1 accounts. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { openDb } = require('../../src/db');
const accounts = require('../../accounts/router');
const warnings = require('../router');
const store = require('../store');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const HOUR = 3600 * 1000;
const CENTRE = { lat: 3.1390, lng: 101.6869 };

async function boot(t) {
  const db = openDb(':memory:');
  let clock = T0;
  const now = () => clock;
  const app = express();
  app.use(accounts({ db, now, demoRoutes: true }));
  app.use(warnings({ db, now, demoRoutes: true }));
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  t.after(() => new Promise((res) => server.close(res)).then(() => db.close()));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, token) => {
    const r = await fetch(base + url, { method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: r.status, body: json, text };
  };
  const signIn = async (name, phone) => (await call('POST', '/api/auth/signin', { name, phone })).body;
  return { db, call, signIn, advance: (ms) => { clock += ms; } };
}

async function org(h, { verified, phone = '0120000101' } = {}) {
  const admin = await h.signIn('Aisyah (demo)', phone);
  const o = (await h.call('POST', '/api/orgs', { name: 'Bantuan Banjir (demo)', kind: 'ngo' }, admin.token)).body;
  if (verified) {
    const rev = await h.signIn('Reviewer (demo)', '0120000199');
    await h.call('POST', '/api/demo/reviewer', null, rev.token);
    await h.call('POST', `/api/orgs/${o.id}/verification`, { reg_no: 'PPM-000-DEMO' }, admin.token);
    await h.call('POST', `/api/review/orgs/${o.id}`, { decision: 'verified' }, rev.token);
  }
  return { admin, org: o };
}

const warning = (orgId, extra = {}) => ({
  org_id: orgId, level: 'warning', title: 'River rising (demo)', message: 'Follow Bomba and APM. (demo)',
  area: { ...CENTRE, radius_m: 1000 },
  closed_roads: [[[3.1372, 101.6830], [3.1402, 101.6905]]],
  routes: [{ name: 'Up the hill (demo)', points: [[3.139, 101.6869], [3.148, 101.69]] }],
  ends_at: T0 + 2 * HOUR, ...extra,
});

test('Done when: a phone outside the area never sees it, and it goes away after its end time', async (t) => {
  const h = await boot(t);
  const { admin, org: o } = await org(h, { verified: true });
  const posted = await h.call('POST', '/api/warnings', warning(o.id), admin.token);
  assert.equal(posted.status, 201);
  assert.equal(posted.body.signed_by.org_id, o.id);
  assert.equal(posted.body.demo, true);
  assert.match(posted.body.source.name, /\(demo\)/);
  assert.equal(posted.body.advice.en, 'Advice only. Follow Bomba and APM.');

  // Inside (300 m away) sees it; outside (about 5 km away) never does.
  const inside = await h.call('GET', '/api/warnings/at?lat=3.1417&lng=101.6869');
  assert.deepEqual(inside.body.warnings.map((w) => w.id), [posted.body.id]);
  const outside = await h.call('GET', '/api/warnings/at?lat=3.1840&lng=101.6869');
  assert.deepEqual(outside.body.warnings, []);

  h.advance(2 * HOUR - 1);
  assert.equal((await h.call('GET', '/api/warnings')).body.warnings.length, 1);
  h.advance(1);
  assert.deepEqual((await h.call('GET', '/api/warnings')).body.warnings, []);
  assert.deepEqual((await h.call('GET', '/api/warnings/at?lat=3.1390&lng=101.6869')).body.warnings, []);
  const one = await h.call('GET', `/api/warnings/${posted.body.id}`);
  assert.equal(one.body.active, false);
});

test('an unverified organisation cannot publish', async (t) => {
  const h = await boot(t);
  const { admin, org: o } = await org(h, { verified: false });
  const r = await h.call('POST', '/api/warnings', warning(o.id), admin.token);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'org_not_verified');
  assert.deepEqual((await h.call('GET', '/api/warnings')).body.warnings, []);
});

test('signed out, a non-member and a plain member cannot publish', async (t) => {
  const h = await boot(t);
  const { admin, org: o } = await org(h, { verified: true });
  assert.equal((await h.call('POST', '/api/warnings', warning(o.id))).status, 401);
  const stranger = await h.signIn('Chong (demo)', '0120000102');
  assert.equal((await h.call('POST', '/api/warnings', warning(o.id), stranger.token)).body.code, 'not_member');
  const inv = (await h.call('POST', `/api/orgs/${o.id}/invites`, { role: 'member' }, admin.token)).body;
  await h.call('POST', `/api/invites/${inv.code}/accept`, null, stranger.token);
  assert.equal((await h.call('POST', '/api/warnings', warning(o.id), stranger.token)).body.code, 'not_admin');
});

test('bad input is refused: level, area, end time, line points', async (t) => {
  const h = await boot(t);
  const { admin, org: o } = await org(h, { verified: true });
  const post = (extra) => h.call('POST', '/api/warnings', warning(o.id, extra), admin.token);
  assert.equal((await post({ level: 'extreme' })).body.code, 'bad_level');
  assert.equal((await post({ area: { lat: 99, lng: 101, radius_m: 10 } })).body.code, 'bad_lat');
  assert.equal((await post({ area: { ...CENTRE, radius_m: 0 } })).body.code, 'bad_radius');
  assert.equal((await post({ ends_at: T0 - 1 })).body.code, 'bad_ends_at');
  assert.equal((await post({ ends_at: T0 + 100 * HOUR })).body.code, 'bad_ends_at');
  assert.equal((await post({ routes: [[[3.1, 101.6]]] })).body.code, 'bad_routes');
  assert.equal((await post({ source_url: 'http://example.invalid' })).body.code, 'bad_source_url');
  assert.equal((await h.call('GET', '/api/warnings/at?lat=x&lng=1')).status, 400);
});

test('a real (non-demo) sender must name a source', async (t) => {
  const h = await boot(t);
  const admin = await h.signIn('Aisyah (demo)', '0120000101');
  const o = (await h.call('POST', '/api/orgs', { name: 'Persatuan Contoh', kind: 'ngo' }, admin.token)).body;
  const rev = await h.signIn('Reviewer (demo)', '0120000199');
  await h.call('POST', '/api/demo/reviewer', null, rev.token);
  await h.call('POST', `/api/orgs/${o.id}/verification`, { reg_no: 'X-1' }, admin.token);
  await h.call('POST', `/api/review/orgs/${o.id}`, { decision: 'verified' }, rev.token);
  const r = await h.call('POST', '/api/warnings', warning(o.id), admin.token);
  assert.equal(r.body.code, 'source_needed');
});

test('an admin can end a warning early; the signature digest checks out', async (t) => {
  const h = await boot(t);
  const { admin, org: o } = await org(h, { verified: true });
  const w = (await h.call('POST', '/api/warnings', warning(o.id), admin.token)).body;
  assert.equal(store.verify(h.db, w.id), true);
  h.db.prepare("UPDATE flood_warnings SET title = 'changed' WHERE id = ?").run(w.id);
  assert.equal(store.verify(h.db, w.id), false);
  const ended = await h.call('POST', `/api/warnings/${w.id}/end`, null, admin.token);
  assert.equal(ended.body.active, false);
  assert.equal(ended.body.ended_early, true);
  assert.deepEqual((await h.call('GET', '/api/warnings')).body.warnings, []);
  assert.equal((await h.call('POST', `/api/warnings/${w.id}/end`, null, admin.token)).status, 409);
});

test('most severe first when several cover one place; demo sender and page work', async (t) => {
  const h = await boot(t);
  const { admin, org: o } = await org(h, { verified: true });
  await h.call('POST', '/api/warnings', warning(o.id, { level: 'watch' }), admin.token);
  const demo = await h.call('POST', '/api/demo/warnings', { level: 'danger', title: 'Demo (demo)', area: { ...CENTRE, radius_m: 300 }, ends_at: T0 + HOUR });
  assert.equal(demo.status, 201);
  assert.equal(demo.body.signed_by.org_name, 'Flood Watch Kampung Sungai (demo)');
  const at = (await h.call('GET', `/api/warnings/at?lat=${CENTRE.lat}&lng=${CENTRE.lng}`)).body.warnings;
  assert.deepEqual(at.map((w) => w.level), ['danger', 'watch']);
  const seeded = (await h.call('POST', '/api/demo/warnings/seed')).body.warnings;
  assert.ok(seeded.length >= 1 && seeded.every((w) => w.demo));
  const page = await h.call('GET', '/warnings');
  assert.equal(page.status, 200);
  assert.match(page.text, /Bomba|leaflet/i);
  assert.equal((await h.call('GET', '/warnings-assets/leaflet/leaflet.js')).status, 200);
});
