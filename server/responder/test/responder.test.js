'use strict';
// T11 responder map over HTTP, with T1, T9 and T10 on one database. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { openDb } = require('../../src/db');
const accounts = require('../../accounts/router');
const warnings = require('../../warnings/router');
const checkin = require('../../checkin/router');
const responder = require('../router');
const profile = require('../../profile/router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const MIN = 60000;
const AINA = { lat: 3.13951, lng: 101.68703 };   // need help, inside the demo warning
const BADRUL = { lat: 3.14012, lng: 101.68811 }; // safe with a boat
const CHONG = { lat: 3.13977, lng: 101.68655 };  // safe
const FAR = { lat: 3.18403, lng: 101.68691 };    // need help, about 5 km away

async function boot(t) {
  const db = openDb(':memory:');
  let clock = T0;
  const now = () => clock;
  const app = express();
  app.use(accounts({ db, now, demoRoutes: true }));
  app.use(warnings({ db, now, demoRoutes: true }));
  app.use(checkin({ db, now, demoRoutes: true }));
  app.use(profile({ db, now }));
  app.use(responder({ db, now, demoRoutes: true }));
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  t.after(() => new Promise((res) => server.close(res)).then(() => db.close()));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, { device, token } = {}) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json',
      ...(device ? { 'x-device-id': device } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: r.status, body: json, text };
  };
  await call('POST', '/api/demo/warnings', { level: 'warning', title: 'River rising (demo)',
    area: { lat: 3.1390, lng: 101.6869, radius_m: 800 }, ends_at: T0 + 6 * 3600 * 1000 });
  await call('POST', '/api/demo/responder/seed');
  const responderToken = (await call('POST', '/api/demo/checkin/responder')).body.token;

  // Four phones answer (all fictional).
  const ci = (device, body) => call('POST', '/api/checkin', { share_place: true, ...body }, { device });
  const aina = (await ci('phone-aina-0001', { status: 'need_help', urgency: 'today', name: 'Aina (demo)', place: AINA,
    share_health: true, health: { needs: ['asthma'] }, with: { children: 2 }, answered_at: T0 - 30 * MIN })).body;
  const far = (await ci('phone-dina-0004', { status: 'need_help', urgency: 'now', name: 'Dina (demo)', place: FAR })).body;
  await ci('phone-badrul-0002', { status: 'safe', name: 'Badrul (demo)', offers: ['boat'], place: BADRUL });
  await ci('phone-chong-0003', { status: 'safe', name: 'Chong (demo)', place: CHONG });
  return { db, call, responderToken, aina, far, advance: (ms) => { clock += ms; } };
}

async function secondOrg(h) {
  const admin = (await h.call('POST', '/api/auth/signin', { name: 'Ehsan (demo)', phone: '0120000501' })).body;
  const org = (await h.call('POST', '/api/orgs', { name: 'Pasukan Rescue Dua (demo)', kind: 'ngo' }, { token: admin.token })).body;
  const rev = (await h.call('POST', '/api/auth/signin', { name: 'Reviewer (demo)', phone: '0120000599' })).body;
  await h.call('POST', '/api/demo/reviewer', null, { token: rev.token });
  await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'DEMO-2' }, { token: admin.token });
  await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, { token: rev.token });
  return { token: admin.token, org };
}

const NAMES = ['Aina', 'Badrul', 'Chong', 'Dina'];
const EXACT = [AINA, BADRUL, CHONG, FAR].flatMap((p) => [String(p.lat), String(p.lng)]);

test('Done when: the public cannot get an exact place or a name, even calling the server directly', async (t) => {
  const h = await boot(t);
  const stranger = (await h.call('POST', '/api/auth/signin', { name: 'Stranger (demo)', phone: '0120000777' })).body;
  const probes = [
    ['GET', '/api/responder/public'],
    ['GET', '/api/responder/map'],
    ['GET', `/api/responder/near?lat=${AINA.lat}&lng=${AINA.lng}`],
    ['GET', '/api/checkin/map'],
    ['GET', '/api/checkin/totals'],
    ['POST', `/api/responder/needs/${h.aina.id}/assign`],
  ];
  for (const who of [{}, { token: stranger.token }, { device: 'phone-nosy-0009' }]) {
    for (const [m, url] of probes) {
      const r = await h.call(m, url, m === 'POST' ? {} : undefined, who);
      for (const n of NAMES) assert.ok(!r.text.includes(n), `${url} leaks a name to ${JSON.stringify(who)}`);
      for (const x of EXACT) assert.ok(!r.text.includes(x), `${url} leaks an exact place`);
      assert.ok(!r.text.includes('asthma'), `${url} leaks health`);
    }
  }
  // What the public does get: area totals, small counts hidden.
  const pub = (await h.call('GET', '/api/responder/public')).body;
  assert.ok(pub.areas.length >= 2);
  const total = pub.areas.find((a) => a.safe === 'fewer than 3' || a.safe === 2 || a.need_help === 'fewer than 3');
  assert.ok(total, 'a small count is shown as "fewer than 3"');
  assert.ok(pub.areas.every((a) => [a.need_help, a.safe, a.can_help].every((v) => v === 0 || v === 'fewer than 3' || v >= 3)));
  assert.ok(pub.centres.every((c) => /\(demo\)/.test(c.name)));
});

test('a verified responder sees every pin, the list sorted by urgency then waiting time', async (t) => {
  const h = await boot(t);
  const m = (await h.call('GET', '/api/responder/map', null, { token: h.responderToken })).body;
  assert.deepEqual(m.needs.map((n) => n.name), ['Dina (demo)', 'Aina (demo)']); // now before today
  assert.deepEqual(m.needs[1].place, AINA);
  assert.equal(m.needs[1].health, null, 'not on the case yet');
  assert.equal(m.needs[1].has_health_info, true);
  await h.call('POST', `/api/responder/needs/${h.aina.id}/assign`, {}, { token: h.responderToken });
  const after = (await h.call('GET', '/api/responder/map', null, { token: h.responderToken })).body;
  assert.deepEqual(after.needs.find((n) => n.id === h.aina.id).health.typed.needs, ['asthma']);
  assert.equal(m.needs[1].waiting_ms, 30 * MIN);
  assert.deepEqual(m.safe.map((s) => s.name), ['Chong (demo)']);
  const kinds = m.resources.map((r) => r.kind).sort();
  assert.deepEqual(kinds, ['offer', 'relief_centre', 'supply_point']);
  assert.equal(m.advice.en, 'Advice only. Follow Bomba and APM.');
});

test('near me: distance computed on the server, nearest first, within the radius', async (t) => {
  const h = await boot(t);
  const r = (await h.call('GET', `/api/responder/near?lat=${AINA.lat}&lng=${AINA.lng}&radius_m=500`, null, { token: h.responderToken })).body;
  assert.equal(r.pins[0].name, 'Aina (demo)');
  assert.equal(r.pins[0].distance_m, 0);
  assert.ok(r.pins.every((p, i) => i === 0 || p.distance_m >= r.pins[i - 1].distance_m));
  assert.ok(!r.pins.some((p) => p.name === 'Dina (demo)'), 'the far one is out of range');
  const offers = (await h.call('GET', `/api/responder/near?lat=${AINA.lat}&lng=${AINA.lng}&kind=offer`, null, { token: h.responderToken })).body;
  assert.deepEqual(offers.pins.map((p) => p.name), ['Badrul (demo)']);
  assert.equal((await h.call('GET', '/api/responder/near?lat=abc&lng=1', null, { token: h.responderToken })).status, 400);
});

test('assign: one organisation holds a need; others see who has it; release and done', async (t) => {
  const h = await boot(t);
  const other = await secondOrg(h);
  const a = await h.call('POST', `/api/responder/needs/${h.aina.id}/assign`, {}, { token: h.responderToken });
  assert.equal(a.status, 200);
  assert.equal(a.body.org_name, 'Flood Watch Kampung Sungai (demo)');
  const taken = await h.call('POST', `/api/responder/needs/${h.aina.id}/assign`, {}, { token: other.token });
  assert.equal(taken.status, 409);
  assert.match(taken.body.error, /Flood Watch Kampung Sungai \(demo\)/);
  assert.equal((await h.call('POST', `/api/responder/needs/${h.aina.id}/release`, {}, { token: other.token })).status, 403);
  await h.call('POST', `/api/responder/needs/${h.aina.id}/release`, {}, { token: h.responderToken });
  assert.equal((await h.call('POST', `/api/responder/needs/${h.aina.id}/assign`, {}, { token: other.token })).status, 200);
  const done = await h.call('POST', `/api/responder/needs/${h.aina.id}/done`, {}, { token: other.token });
  assert.equal(done.body.status, 'done');
  const m = (await h.call('GET', '/api/responder/map', null, { token: other.token })).body;
  assert.equal(m.needs.at(-1).id, h.aina.id, 'done goes to the bottom');
  // A "safe" person can't be assigned.
  const badrul = m.resources.find((r) => r.kind === 'offer');
  assert.equal((await h.call('POST', `/api/responder/needs/${badrul.id}/assign`, {}, { token: other.token })).body.code, 'not_need_help');
});

test('places: a verified responder adds one; a real (non-demo) org must name a source', async (t) => {
  const h = await boot(t);
  const p = await h.call('POST', '/api/responder/places', { kind: 'supply_point', name: 'Water point (demo)', lat: 3.141, lng: 101.689 }, { token: h.responderToken });
  assert.equal(p.status, 201);
  assert.equal(p.body.source, 'SANAD demo data (demo)');
  assert.equal((await h.call('POST', `/api/responder/places/${p.body.id}/status`, { status: 'full' }, { token: h.responderToken })).body.status, 'full');
  const real = (await h.call('POST', '/api/auth/signin', { name: 'Farah', phone: '0120000601' })).body;
  const org = (await h.call('POST', '/api/orgs', { name: 'Persatuan Contoh', kind: 'ngo' }, { token: real.token })).body;
  const rev = (await h.call('POST', '/api/auth/signin', { name: 'Reviewer (demo)', phone: '0120000699' })).body;
  await h.call('POST', '/api/demo/reviewer', null, { token: rev.token });
  await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'X' }, { token: real.token });
  await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, { token: rev.token });
  const r = await h.call('POST', '/api/responder/places', { kind: 'relief_centre', name: 'Dewan', lat: 3.14, lng: 101.69 }, { token: real.token });
  assert.equal(r.body.code, 'source_needed');
  const page = await h.call('GET', '/responder');
  assert.equal(page.status, 200);
});

test('T2: signed-in family board from trusted contacts; place by standing consent; medical ID only for the org on the case', async (t) => {
  const h = await boot(t);
  const other = await secondOrg(h);
  const signIn = async (name, phone) => (await h.call('POST', '/api/auth/signin', { name, phone })).body;
  const farah = await signIn('Farah (demo)', '0120000801');
  const gani = await signIn('Gani (demo)', '0120000802');
  const hana = await signIn('Hana (demo)', '0120000803'); // invited, never accepted
  const F = { token: farah.token };
  // Farah adds Gani (accepts) and Hana (does not answer).
  const inv = (await h.call('PUT', '/api/profile/me/contacts/default', { name: 'Gani (demo)', phone: '0120000802' }, F)).body;
  await h.call('PUT', '/api/profile/me/contacts/backup', { name: 'Hana (demo)', phone: '0120000803' }, F);
  const code = inv.invite_code || inv.contacts?.default?.invite_code;
  assert.ok(code, 'T2 gives an invite code');
  assert.equal((await h.call('POST', `/api/profile/invites/${code}/accept`, null, { token: gani.token })).status, 200);
  await h.call('PUT', '/api/profile/me/medical', { blood_type: 'O+', conditions: 'Asthma (demo)' }, F);
  await h.call('PUT', '/api/profile/me/consent', { share_place_in_checkin: true, attach_health_needs: true }, F);

  // Farah checks in signed in, place by her standing consent (no share_place on the answer).
  const spot = { lat: 3.13911, lng: 101.68733 };
  const ci = await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'now', place: spot }, F);
  assert.equal(ci.status, 201);
  assert.deepEqual(ci.body.place, spot);
  // Opting out on the answer wins over the standing consent.
  const noPlace = await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'now', place: spot, share_place: false, answered_at: 0 + Date.UTC(2026, 11, 19, 4, 0, 0) }, F);
  assert.equal(noPlace.body.place, null);

  // Gani's board (signed in) shows Farah; Hana, who never accepted, is not on Farah's board.
  const gBoard = (await h.call('GET', '/api/checkin/family', null, { token: gani.token })).body;
  assert.equal(gBoard.source, 't2_contacts');
  assert.equal(gBoard.members.find((m) => m.name === 'Farah (demo)').label.en, 'Needs help');
  const fBoard = (await h.call('GET', '/api/checkin/family', null, F)).body;
  assert.deepEqual(fBoard.members.map((m) => m.name).sort(), ['Farah (demo)', 'Gani (demo)']);
  assert.equal(fBoard.members.find((m) => m.name === 'Gani (demo)').label.en, 'No answer yet');
  assert.ok(!JSON.stringify(gBoard).includes('O+'), 'family never see the medical ID');
  assert.equal((await h.call('GET', '/api/checkin/family', null, { token: hana.token })).body.members.length, 1);

  // Medical ID: not before anyone takes the case; then only to the org on the case.
  const need = () => h.call('GET', '/api/responder/map', null, { token: h.responderToken }).then((r) => r.body.needs.find((n) => n.id === ci.body.id));
  assert.equal((await need()).health, null);
  await h.call('POST', `/api/responder/needs/${ci.body.id}/assign`, {}, { token: h.responderToken });
  assert.equal((await need()).health.medical_id.blood_type, 'O+');
  const seenByOther = (await h.call('GET', '/api/responder/map', null, { token: other.token })).body.needs.find((n) => n.id === ci.body.id);
  assert.equal(seenByOther.health, null, 'another verified org is not on the case');
  assert.ok(!('person' in seenByOther));
  // Consent off: the medical ID goes away at once.
  await h.call('PUT', '/api/profile/me/consent', { share_place_in_checkin: true, attach_health_needs: false }, F);
  assert.equal((await need()).health, null);
});
