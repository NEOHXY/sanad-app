const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const express = require('express');
const accounts = require('../router');
const store = require('../store');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

// A real server on a free port, called over HTTP like the app would.
async function boot() {
  const db = new DatabaseSync(':memory:');
  const app = express();
  let t = T0;
  app.use(accounts({ db, now: () => t, demoRoutes: true }));
  // A stand-in for a T0 route: SOS works with or without sign-in.
  app.post('/api/sos', accounts.auth(db).optional, (q, s) => s.json({ ok: true, user: q.user ? q.user.id : null }));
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
  return { db, call, signIn, advance: ms => { t += ms; }, close: () => server.close() };
}

// An NGO with an admin (Aisyah) and a member (Badrul), all fictional.
async function ngo(h, verified) {
  const admin = await h.signIn('Aisyah (demo)', '012-000 0001');
  const member = await h.signIn('Badrul (demo)', '012-000 0002');
  const org = (await h.call('POST', '/api/orgs', { name: 'Bantuan Banjir (demo)', kind: 'ngo' }, admin.token)).body;
  const inv = (await h.call('POST', `/api/orgs/${org.id}/invites`, { role: 'member' }, admin.token)).body;
  await h.call('POST', `/api/invites/${inv.code}/accept`, null, member.token);
  if (verified) {
    const rev = await h.signIn('Reviewer (demo)', '012-000 0009');
    await h.call('POST', '/api/demo/reviewer', null, rev.token);
    await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'PPM-000-00-DEMO' }, admin.token);
    await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, rev.token);
  }
  return { admin, member, org };
}

const money = { type: 'money', title: 'Flood relief fund (demo)', goal: 5000 };

test('SOS works without sign-in; signed-in user is attached when present', async () => {
  const h = await boot();
  try {
    assert.deepEqual((await h.call('POST', '/api/sos')).body, { ok: true, user: null });
    const a = await h.signIn('Aina (demo)', '0120000003');
    assert.equal((await h.call('POST', '/api/sos', null, a.token)).body.user, a.user.id);
    assert.equal((await h.call('POST', '/api/sos', null, 'bad-token')).status, 200);
  } finally { h.close(); }
});

test('sign-in by phone returns the same account; everyone starts public', async () => {
  const h = await boot();
  try {
    const a = await h.signIn('Aina (demo)', '012-000 0003');
    const b = await h.signIn('', '0120000003');
    assert.equal(a.user.id, b.user.id);
    const me = (await h.call('GET', '/api/me', null, a.token)).body;
    assert.deepEqual(me.orgs, []);
    assert.equal(me.is_coordinator, false);
    assert.equal((await h.call('GET', '/api/me')).status, 401);
    await h.call('POST', '/api/auth/signout', null, a.token);
    assert.equal((await h.call('GET', '/api/me', null, a.token)).status, 401);
    assert.equal((await h.call('POST', '/api/auth/signin', { name: 'X', phone: '12' })).status, 400);
  } finally { h.close(); }
});

test('creator is admin; invite makes a member; NGO mode lists the org', async () => {
  const h = await boot();
  try {
    const { admin, member, org } = await ngo(h, false);
    assert.equal(org.my_role, 'admin');
    assert.equal(org.tag, 'community_group');
    assert.equal(org.badge, null);
    const me = (await h.call('GET', '/api/me', null, member.token)).body;
    assert.deepEqual(me.can_act_as, [org.id]);
    assert.equal(me.orgs[0].role, 'member');
    // A member cannot invite; an invite works once.
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/invites`, {}, member.token)).status, 403);
    const inv = (await h.call('POST', `/api/orgs/${org.id}/invites`, {}, admin.token)).body;
    const c = await h.signIn('Chong (demo)', '0120000004');
    const d = await h.signIn('Devi (demo)', '0120000005');
    assert.equal((await h.call('POST', `/api/invites/${inv.code}/accept`, null, c.token)).status, 200);
    assert.equal((await h.call('POST', `/api/invites/${inv.code}/accept`, null, d.token)).status, 409);
    // Outsiders see public fields only.
    const pub = (await h.call('GET', `/api/orgs/${org.id}`)).body;
    assert.equal(pub.members, undefined);
    assert.equal(pub.verification, undefined);
  } finally { h.close(); }
});

test('invite expires', async () => {
  const h = await boot();
  try {
    const { admin, org } = await ngo(h, false);
    const inv = (await h.call('POST', `/api/orgs/${org.id}/invites`, {}, admin.token)).body;
    h.advance(8 * 24 * 3600 * 1000);
    const late = await h.signIn('Late (demo)', '0120000006');
    assert.equal((await h.call('POST', `/api/invites/${inv.code}/accept`, null, late.token)).status, 410);
  } finally { h.close(); }
});

test('cannot remove or demote the last admin', async () => {
  const h = await boot();
  try {
    const { admin, member, org } = await ngo(h, false);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/members/${admin.user.id}/role`, { role: 'member' }, admin.token)).status, 409);
    assert.equal((await h.call('DELETE', `/api/orgs/${org.id}/members/${admin.user.id}`, null, admin.token)).status, 409);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/members/${member.user.id}/role`, { role: 'admin' }, member.token)).status, 403);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/members/${member.user.id}/role`, { role: 'admin' }, admin.token)).status, 200);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/members/${admin.user.id}/role`, { role: 'member' }, admin.token)).status, 200);
  } finally { h.close(); }
});

test('verification: apply -> under review -> needs more info -> apply again -> verified', async () => {
  const h = await boot();
  try {
    const { admin, member, org } = await ngo(h, false);
    const rev = await h.signIn('Reviewer (demo)', '0120000009');
    // Only an admin applies; only a reviewer reviews.
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'PPM-1' }, member.token)).status, 403);
    let o = (await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'PPM-1' }, admin.token)).body;
    assert.equal(o.status, 'under_review');
    assert.equal((await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, rev.token)).status, 403);
    await h.call('POST', '/api/demo/reviewer', null, rev.token);
    assert.equal((await h.call('GET', '/api/review/orgs', null, rev.token)).body.orgs.length, 1);
    assert.equal((await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'needs_info' }, rev.token)).status, 400);
    o = (await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'needs_info', note: 'Add the registration letter' }, rev.token)).body;
    assert.equal(o.status, 'needs_info');
    const mine = (await h.call('GET', `/api/orgs/${org.id}`, null, admin.token)).body;
    assert.equal(mine.verification.review_note, 'Add the registration letter');
    await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'PPM-1', details: 'Letter attached' }, admin.token);
    o = (await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, rev.token)).body;
    assert.equal(o.tag, 'verified_ngo');
    assert.deepEqual(o.badge, { checked_by: 'Reviewer (demo)', checked_at: T0, reg_no: 'PPM-1' });
    assert.equal((await h.call('POST', `/api/review/orgs/${org.id}`, { decision: 'verified' }, rev.token)).status, 409);
  } finally { h.close(); }
});

test('DONE WHEN: server refuses a money program from an unverified organisation', async () => {
  const h = await boot();
  try {
    const { admin, member, org } = await ngo(h, false);
    // Even the admin, calling the API directly (as a changed app would).
    const r = await h.call('POST', `/api/orgs/${org.id}/programs`, money, admin.token);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'org_not_verified');
    // Under review is still not verified.
    await h.call('POST', `/api/orgs/${org.id}/verification`, { reg_no: 'PPM-1' }, admin.token);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/programs`, money, admin.token)).body.code, 'org_not_verified');
    // Non-money programs are fine for a community group, by any member.
    const g = await h.call('POST', `/api/orgs/${org.id}/programs`, { type: 'goods', title: 'Dry food drive (demo)' }, member.token);
    assert.equal(g.status, 201);
    assert.equal(g.body.posted_as, 'Bantuan Banjir (demo)');
    assert.equal((await h.call('GET', `/api/orgs/${org.id}/programs`)).body.programs.length, 1);
    // Nothing was written for the refused money program.
    assert.equal(Number(h.db.prepare(`SELECT COUNT(*) AS n FROM programs WHERE type = 'money'`).get().n), 0);
  } finally { h.close(); }
});

test('verified org: only an admin publishes money; outsiders and signed-out users cannot post', async () => {
  const h = await boot();
  try {
    const { admin, member, org } = await ngo(h, true);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/programs`, money, member.token)).body.code, 'not_admin');
    const out = await h.signIn('Outsider (demo)', '0120000007');
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/programs`, money, out.token)).body.code, 'not_member');
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/programs`, money)).status, 401);
    assert.equal((await h.call('POST', `/api/orgs/${org.id}/programs`, { ...money, type: 'loan' }, admin.token)).status, 400);
    const ok = await h.call('POST', `/api/orgs/${org.id}/programs`, money, admin.token);
    assert.equal(ok.status, 201);
    assert.equal(ok.body.type, 'money');
  } finally { h.close(); }
});

test('mosque coordinators: only a verified mosque group admin names them', async () => {
  const h = await boot();
  try {
    const admin = await h.signIn('Imam (demo)', '0130000001');
    const vol = await h.signIn('Hafiz (demo)', '0130000002');
    const rev = await h.signIn('Reviewer (demo)', '0130000009');
    await h.call('POST', '/api/demo/reviewer', null, rev.token);
    const m = (await h.call('POST', '/api/orgs', { name: 'Surau Al-Ikhlas (demo)', kind: 'mosque' }, admin.token)).body;
    const inv = (await h.call('POST', `/api/orgs/${m.id}/invites`, {}, admin.token)).body;
    await h.call('POST', `/api/invites/${inv.code}/accept`, null, vol.token);
    const name = () => h.call('POST', `/api/orgs/${m.id}/coordinators/${vol.user.id}`, {}, admin.token);
    assert.equal((await name()).body.code, 'not_verified');
    await h.call('POST', `/api/orgs/${m.id}/verification`, { reg_no: 'JAIM-DEMO' }, admin.token);
    await h.call('POST', `/api/review/orgs/${m.id}`, { decision: 'verified' }, rev.token);
    assert.equal((await h.call('POST', `/api/orgs/${m.id}/coordinators/${vol.user.id}`, {}, vol.token)).status, 403);
    assert.equal((await name()).status, 200);
    assert.equal(store.isCoordinator(h.db, vol.user.id), true);
    assert.equal(store.isCoordinator(h.db, vol.user.id, m.id), true);
    assert.equal(store.isCoordinator(h.db, admin.user.id), false);
    assert.equal((await h.call('GET', '/api/me', null, vol.token)).body.is_coordinator, true);
    // An NGO cannot name coordinators.
    const n = await ngo(h, true);
    assert.equal((await h.call('POST', `/api/orgs/${n.org.id}/coordinators/${n.member.user.id}`, {}, n.admin.token)).body.code, 'not_mosque');
  } finally { h.close(); }
});

test('actingAs refuses non-members', async () => {
  const h = await boot();
  try {
    const { admin, org } = await ngo(h, false);
    const out = await h.signIn('Outsider (demo)', '0120000007');
    assert.equal(store.actingAs(h.db, admin.user.id, org.id).role, 'admin');
    assert.throws(() => store.actingAs(h.db, out.user.id, org.id), e => e.status === 403);
    assert.throws(() => store.actingAs(h.db, admin.user.id, 'org_nope'), e => e.status === 404);
  } finally { h.close(); }
});

test('session tokens are stored hashed', async () => {
  const h = await boot();
  try {
    const a = await h.signIn('Aina (demo)', '0120000003');
    const rows = h.db.prepare('SELECT token_hash FROM sessions').all();
    assert.ok(rows.every(r => r.token_hash !== a.token));
  } finally { h.close(); }
});
