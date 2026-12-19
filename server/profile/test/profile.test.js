'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const express = require('express');
const accounts = require('../../accounts/router');
const profile = require('../router');
const store = require('../store');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

async function boot() {
  const db = new DatabaseSync(':memory:');
  const app = express();
  app.use(accounts({ db, now: () => T0, demoRoutes: true }));
  app.use(profile({ db, now: () => T0 }));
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
  const signIn = async (name, phone) => (await call('POST', '/api/auth/signin', { name, phone })).body;
  return { db, call, signIn, close: () => server.close() };
}

// A verified org (mosque or NGO) with an admin, verified by a demo reviewer. Fictional names.
async function verifiedOrg(h, kind, name, admin) {
  const org = (await h.call('POST', '/api/orgs', { name, kind }, admin.token)).body;
  const rev = await h.signIn('Reviewer (demo)', '0120000999');
  await h.call('POST', '/api/demo/reviewer', null, rev.token);
  await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'DEMO-0001' }, admin.token);
  await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, rev.token);
  return org;
}

// Siti has a full profile; Hafiz is her contact; a coordinator; a verified responder; a stranger.
async function scene() {
  const h = await boot();
  const siti = await h.signIn('Siti (demo)', '0120000101');
  const hafiz = await h.signIn('Hafiz (demo)', '0120000102');
  const stranger = await h.signIn('Stranger (demo)', '0120000103');
  const coord = await h.signIn('Coordinator (demo)', '0120000104');
  const responder = await h.signIn('Responder (demo)', '0120000105');

  const mosque = await verifiedOrg(h, 'mosque', 'Surau Taman Rimbun (demo)', coord);
  await h.call('POST', `/api/orgs/${mosque.id}/coordinators/${coord.user.id}`, { on: true }, coord.token);
  await verifiedOrg(h, 'ngo', 'Kasih Relief (demo)', responder);

  await h.call('PUT', '/api/profile/me/medical',
    { blood_type: 'O+', allergies: 'Penicillin (demo)', conditions: 'Asthma (demo)', medicines: 'Inhaler (demo)' }, siti.token);
  await h.call('PUT', '/api/profile/me/consent',
    { share_with_mosque_team: true, share_place_in_checkin: true, attach_health_needs: true }, siti.token);
  return { h, siti, hafiz, stranger, coord, responder };
}

const MEDICAL_WORDS = ['blood_type', 'allergies', 'conditions', 'medicines', 'Penicillin', 'Asthma', 'Inhaler', 'O+'];

test("a stranger's account can't read the profile (403); signed out is 401", async () => {
  const { h, siti, stranger } = await scene();
  try {
    const r = await h.call('GET', `/api/profile/${siti.user.id}`, null, stranger.token);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'forbidden');
    assert.ok(!JSON.stringify(r.body).includes('Penicillin'));
    assert.equal((await h.call('GET', `/api/profile/${siti.user.id}/coordinator`, null, stranger.token)).status, 403);
    assert.equal((await h.call('GET', `/api/profile/${siti.user.id}`)).status, 401);
    // A stranger can't assign themselves to the case either.
    const a = await h.call('POST', `/api/profile/${siti.user.id}/responders`, { responder_id: stranger.user.id, case_ref: 'inc_demo' }, stranger.token);
    assert.equal(a.status, 403);
  } finally { h.close(); }
});

test('the coordinator view never includes medical fields', async () => {
  const { h, siti, hafiz, coord } = await scene();
  try {
    const inv = (await h.call('PUT', '/api/profile/me/contacts/default', { name: 'Hafiz (demo)', phone: '0120000102' }, siti.token)).body;
    await h.call('POST', `/api/profile/invites/${inv.contacts.default.invite_code}/accept`, null, hafiz.token);

    const r = await h.call('GET', `/api/profile/${siti.user.id}/coordinator`, null, coord.token);
    assert.equal(r.status, 200);
    assert.equal(r.body.contacts.default.name, 'Hafiz (demo)');
    const text = JSON.stringify(r.body);
    for (const w of MEDICAL_WORDS) assert.ok(!text.includes(w), `coordinator view leaked ${w}`);
    assert.equal(r.body.medical, undefined);

    // A coordinator is not a case responder: the full profile stays closed to them.
    assert.equal((await h.call('GET', `/api/profile/${siti.user.id}`, null, coord.token)).status, 403);

    // Without "share with mosque team", the coordinator gets nothing.
    await h.call('PUT', '/api/profile/me/consent', { share_with_mosque_team: false }, siti.token);
    const r2 = await h.call('GET', `/api/profile/${siti.user.id}/coordinator`, null, coord.token);
    assert.equal(r2.status, 403);
    assert.equal(r2.body.code, 'no_consent');
  } finally { h.close(); }
});

test('health info goes only to a verified responder assigned to the case, and only with consent', async () => {
  const { h, siti, coord, responder, stranger } = await scene();
  try {
    assert.equal((await h.call('GET', `/api/profile/${siti.user.id}`, null, responder.token)).status, 403);
    // Only someone in a verified organisation can be assigned.
    const bad = await h.call('POST', `/api/profile/${siti.user.id}/responders`, { responder_id: stranger.user.id, case_ref: 'inc_demo' }, coord.token);
    assert.equal(bad.status, 400);
    const ok = await h.call('POST', `/api/profile/${siti.user.id}/responders`, { responder_id: responder.user.id, case_ref: 'inc_demo' }, coord.token);
    assert.equal(ok.status, 201);

    const r = await h.call('GET', `/api/profile/${siti.user.id}`, null, responder.token);
    assert.equal(r.status, 200);
    assert.equal(r.body.view, 'responder');
    assert.equal(r.body.medical.blood_type, 'O+');
    assert.equal(r.body.medical.conditions, 'Asthma (demo)');

    await h.call('PUT', '/api/profile/me/consent', { attach_health_needs: false }, siti.token);
    assert.equal((await h.call('GET', `/api/profile/${siti.user.id}`, null, responder.token)).body.medical, null);

    await h.call('DELETE', `/api/profile/${siti.user.id}/responders/${responder.user.id}`, null, coord.token);
    assert.equal((await h.call('GET', `/api/profile/${siti.user.id}`, null, responder.token)).status, 403);
  } finally { h.close(); }
});

test('a contact gets alerts only after they accept; default and backup', async () => {
  const { h, siti, hafiz, stranger } = await scene();
  try {
    const p = (await h.call('PUT', '/api/profile/me/contacts/default', { name: 'Hafiz (demo)', phone: '012-000 0102' }, siti.token)).body;
    assert.equal(p.contacts.default.status, 'invited');
    assert.equal(p.contacts.default.gets_alerts, false);
    assert.deepEqual(store.alertContacts(h.db, siti.user.id), []);

    const same = await h.call('PUT', '/api/profile/me/contacts/backup', { name: 'Hafiz again (demo)', phone: '0120000102' }, siti.token);
    assert.equal(same.status, 409);
    const b = (await h.call('PUT', '/api/profile/me/contacts/backup', { name: 'Stranger (demo)', phone: '0120000103' }, siti.token)).body;

    // Only the invited phone may accept.
    const code = p.contacts.default.invite_code;
    assert.equal((await h.call('POST', `/api/profile/invites/${code}/accept`, null, stranger.token)).status, 403);
    assert.equal((await h.call('POST', `/api/profile/invites/${code}/accept`, null, hafiz.token)).status, 200);
    assert.equal((await h.call('POST', `/api/profile/invites/${code}/accept`, null, hafiz.token)).status, 409);
    await h.call('POST', `/api/profile/invites/${b.contacts.backup.invite_code}/decline`, null, stranger.token);

    assert.deepEqual(store.alertContacts(h.db, siti.user.id), [{ slot: 'default', name: 'Hafiz (demo)', phone: '0120000102' }]);
    const me = (await h.call('GET', '/api/profile/me', null, siti.token)).body;
    assert.equal(me.contacts.default.gets_alerts, true);
    assert.equal(me.contacts.backup.status, 'declined');

    // Changing a contact starts the invite again.
    await h.call('PUT', '/api/profile/me/contacts/default', { name: 'Hafiz (demo)', phone: '0120000188' }, siti.token);
    assert.deepEqual(store.alertContacts(h.db, siti.user.id), []);
  } finally { h.close(); }
});

test('owner reads and edits own profile; bad input is refused', async () => {
  const { h, siti } = await scene();
  try {
    const me = await h.call('GET', `/api/profile/${siti.user.id}`, null, siti.token);
    assert.equal(me.status, 200);
    assert.equal(me.body.view, 'owner');
    assert.equal(me.body.medical.allergies, 'Penicillin (demo)');
    assert.equal((await h.call('PUT', '/api/profile/me/medical', { blood_type: 'Z' }, siti.token)).status, 400);
    assert.equal((await h.call('PUT', '/api/profile/me/consent', { attach_health_needs: 'yes' }, siti.token)).status, 400);
    assert.equal((await h.call('PUT', '/api/profile/me/contacts/third', { name: 'X', phone: '0120000200' }, siti.token)).status, 400);
  } finally { h.close(); }
});
