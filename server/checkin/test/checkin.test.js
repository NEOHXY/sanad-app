'use strict';
// T10 flood check-in over HTTP, with T1 accounts and T9 warnings on one database. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { openDb } = require('../../src/db');
const accounts = require('../../accounts/router');
const warnings = require('../../warnings/router');
const checkin = require('../router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const IN = { lat: 3.1395, lng: 101.6870 };   // inside the demo warning
const OUT = { lat: 3.1840, lng: 101.6869 };  // about 5 km away

async function boot(t) {
  const db = openDb(':memory:');
  let clock = T0;
  const now = () => clock;
  const app = express();
  app.use(accounts({ db, now, demoRoutes: true }));
  app.use(warnings({ db, now, demoRoutes: true }));
  app.use(checkin({ db, now, demoRoutes: true }));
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
  const warning = (await call('POST', '/api/demo/warnings', { level: 'warning', title: 'River rising (demo)',
    area: { lat: 3.1390, lng: 101.6869, radius_m: 800 }, ends_at: T0 + 3600 * 1000 })).body;
  const responder = (await call('POST', '/api/demo/checkin/responder')).body.token;
  return { db, call, warning, responder, advance: (ms) => { clock += ms; } };
}

const A = { device: 'phoneA-demo-0001' };
const B = { device: 'phoneB-demo-0002' };
const C = { device: 'phoneC-demo-0003' };

test('Done when: an answer on phone A shows on phone B\'s family board and on the responder map', async (t) => {
  const h = await boot(t);
  const fam = (await h.call('POST', '/api/checkin/families', { name: 'Keluarga Aina (demo)', member_name: 'Aina (demo)' }, A)).body;
  assert.equal((await h.call('POST', '/api/checkin/families/join', { code: fam.code, member_name: 'Badrul (demo)' }, B)).status, 200);
  await h.call('POST', '/api/checkin/families/join', { code: fam.code, member_name: 'Chong (demo)' }, C);

  // Before anyone answers: "No answer yet", never "Safe".
  let board = (await h.call('GET', `/api/checkin/families/${fam.id}`, null, B)).body;
  assert.ok(board.members.every((m) => m.answer === null && m.label.en === 'No answer yet'));

  const sent = await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'now', water: 'waist', name: 'Aina (demo)',
    with: { children: 2, elderly: 1 }, share_health: true, health: { needs: ['asthma'] },
    share_place: true, place: IN, client_id: 'a-1' }, A);
  assert.equal(sent.status, 201);
  assert.deepEqual(sent.body.warning_ids, [h.warning.id]);

  board = (await h.call('GET', `/api/checkin/families/${fam.id}`, null, B)).body;
  const aina = board.members.find((m) => m.name === 'Aina (demo)');
  assert.equal(aina.answer.status, 'need_help');
  assert.equal(aina.label.en, 'Needs help');
  assert.equal(aina.answer.health, undefined, 'family never see health');
  assert.equal(aina.answer.place, undefined, 'family never see the exact place');
  assert.equal(board.members.find((m) => m.name === 'Chong (demo)').label.en, 'No answer yet');

  const map = (await h.call('GET', '/api/checkin/map', null, { token: h.responder })).body;
  assert.equal(map.needs.length, 1);
  assert.deepEqual(map.needs[0].place, IN);
  assert.equal(map.needs[0].health, null, 'health only on T11, for the org on the case');
  assert.deepEqual(map.needs[0].with, { children: 2, elderly: 1 });
  assert.equal(map.advice.en, 'Advice only. Follow Bomba and APM.');
});

test('"safe and can help" becomes a resource on the map; totals are counts only', async (t) => {
  const h = await boot(t);
  await h.call('POST', '/api/checkin', { status: 'safe', offers: ['boat', 'food'], name: 'Badrul (demo)', share_place: true, place: IN }, B);
  await h.call('POST', '/api/checkin', { status: 'safe', share_place: true, place: OUT }, C);
  const map = (await h.call('GET', '/api/checkin/map', null, { token: h.responder })).body;
  assert.deepEqual(map.resources.map((r) => r.offers), [['boat', 'food']]);
  const inWarning = (await h.call('GET', `/api/checkin/map?warning_id=${h.warning.id}`, null, { token: h.responder })).body;
  assert.equal(inWarning.resources.length, 1);
  const tot = (await h.call('GET', '/api/checkin/totals')).body;
  assert.deepEqual({ safe: tot.safe, need_help: tot.need_help, can_help: tot.can_help }, { safe: 2, need_help: 0, can_help: 1 });
  assert.equal((await h.call('GET', `/api/checkin/totals?warning_id=${h.warning.id}`)).body.safe, 1);
  assert.ok(!/lat|health/.test(JSON.stringify(tot)));
});

test('no consent, no place and no health; signing in is never needed to check in', async (t) => {
  const h = await boot(t);
  const r = await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'today', place: IN, health: { needs: ['asthma'] } }, A);
  assert.equal(r.status, 201);
  assert.equal(r.body.place, null);
  assert.equal(r.body.health, null);
  assert.equal((await h.call('POST', '/api/checkin', { status: 'safe' })).body.code, 'no_person');
});

test('the responder map is for verified responders only', async (t) => {
  const h = await boot(t);
  assert.equal((await h.call('GET', '/api/checkin/map')).status, 401);
  const stranger = (await h.call('POST', '/api/auth/signin', { name: 'Dina (demo)', phone: '0120000301' })).body;
  assert.equal((await h.call('GET', '/api/checkin/map', null, { token: stranger.token })).body.code, 'not_verified_responder');
  // A member of an unverified group is not a responder either.
  await h.call('POST', '/api/orgs', { name: 'Kumpulan Kecil (demo)', kind: 'ngo' }, { token: stranger.token });
  assert.equal((await h.call('GET', '/api/checkin/map', null, { token: stranger.token })).status, 403);
});

test('offline: a resend with the same client_id is not a new answer; the latest answer made wins', async (t) => {
  const h = await boot(t);
  const fam = (await h.call('POST', '/api/checkin/families', { member_name: 'Aina (demo)' }, A)).body;
  const first = await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'now', client_id: 'x1', answered_at: T0 - 600000 }, A);
  const again = await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'now', client_id: 'x1', answered_at: T0 - 600000 }, A);
  assert.equal(again.status, 200);
  assert.equal(again.body.id, first.body.id);
  assert.equal(again.body.duplicate, true);
  // Safe at T0-1min, then an older queued "need help" from T0-5min arrives later: the board stays Safe.
  await h.call('POST', '/api/checkin', { status: 'safe', client_id: 'x3', answered_at: T0 - 60000 }, A);
  await h.call('POST', '/api/checkin', { status: 'need_help', urgency: 'today', client_id: 'x2', answered_at: T0 - 300000 }, A);
  const board = (await h.call('GET', `/api/checkin/families/${fam.id}`, null, A)).body;
  assert.equal(board.members[0].answer.status, 'safe');
  // Too old is refused; a phone clock ahead is clamped to now.
  assert.equal((await h.call('POST', '/api/checkin', { status: 'safe', answered_at: T0 - 8 * 24 * 3600 * 1000 }, A)).body.code, 'bad_answered_at');
  assert.equal((await h.call('POST', '/api/checkin', { status: 'safe', answered_at: T0 + 3600000 }, A)).body.answered_at, T0);
});

test('family board: only members can read it; bad input is refused', async (t) => {
  const h = await boot(t);
  const fam = (await h.call('POST', '/api/checkin/families', { member_name: 'Aina (demo)' }, A)).body;
  assert.equal((await h.call('GET', `/api/checkin/families/${fam.id}`, null, B)).status, 403);
  assert.equal((await h.call('POST', '/api/checkin/families/join', { code: 'NOPE', member_name: 'B' }, B)).status, 404);
  assert.equal((await h.call('POST', '/api/checkin', { status: 'maybe' }, A)).body.code, 'bad_status');
  assert.equal((await h.call('POST', '/api/checkin', { status: 'need_help' }, A)).body.code, 'bad_urgency');
  assert.equal((await h.call('POST', '/api/checkin', { status: 'safe', offers: ['helicopter'] }, A)).body.code, 'bad_offers');
  assert.equal((await h.call('POST', '/api/checkin', { status: 'safe', share_place: true, place: { lat: 'x' } }, A)).body.code, 'bad_place');
  const page = await h.call('GET', '/checkin');
  assert.equal(page.status, 200);
  assert.match(page.text, /No answer yet|Family board/);
});
