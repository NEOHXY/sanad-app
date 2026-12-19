// S6 · Coordinator View. Fictional data only (Req 13.1).
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const incidents = require('../router');
const coordinator = require('../coordinator');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const base = {
  tripId: 'trip-1', kind: 'auto', reasons: ['R1: possible impact, no cancellation received'],
  driverName: 'Aina (demo)', contactName: 'Mum (demo)', backupName: 'Ayah (demo)',
  lastFix: { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: T0 - 40000 },
  context: { battery: 12, signal: 'weak', medical: 'asthma (demo)' },
};
const ALL = { family_tried: true, location_recent: true, not_duplicate: true, no_im_safe: true };

async function app() {
  const db = new DatabaseSync(':memory:');
  let clock = T0;
  const a = express();
  a.use(incidents({ db, now: () => clock }));
  a.use(coordinator({ db, now: () => clock, simulated: () => true }));
  const server = a.listen(0);
  await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, body) => {
    const r = await fetch(url + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    return { status: r.status, body: await r.json() };
  };
  return { db, server, call, tick: (ms) => { clock += ms; } };
}

test('alert shows in the coordinator view at once, labelled, with no names or medical data', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  store.createAlert(db, base, T0);
  store.createAlert(db, { ...base, tripId: 'trip-2', kind: 'manual', reasons: [] }, T0);
  const r = await call('/api/coordinator/incidents');
  assert.equal(r.status, 200);
  assert.equal(r.body.simulated, true);
  assert.deepEqual(r.body.incidents.map(i => i.label).sort(), ['auto_unconfirmed', 'driver_requested']);
  const text = JSON.stringify(r.body);
  for (const bad of ['Aina', 'Mum', 'Ayah', 'asthma', 'battery', 'text_en', 'facts', 'deliveries']) {
    assert.ok(!text.includes(bad), `coordinator view leaks "${bad}"`);
  }
  const auto = r.body.incidents.find(i => i.kind === 'auto');
  assert.equal(auto.status, 'new');
  assert.deepEqual(auto.last_fix, { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: T0 - 40000, age_s: 40 });
});

test('demo test 8: verify, assign and resolve on the same record and timeline as the inbox', async (t) => {
  const { db, server, call, tick } = await app();
  t.after(() => server.close());
  const { incident } = store.createAlert(db, base, T0);
  const id = incident.id;

  // Family acts in the inbox first.
  tick(5000);
  assert.equal((await call(`/api/inbox/incidents/${id}/status`, { status: 'acknowledged', actor: 'Mum (demo)' })).status, 200);

  let d = await call(`/api/coordinator/incidents/${id}`);
  assert.deepEqual(d.body.hints, ALL);

  tick(1000);
  assert.equal((await call(`/api/coordinator/incidents/${id}/acknowledge`, { actor: 'Ustaz Kamal (demo)' })).status, 200);
  assert.equal((await call(`/api/coordinator/incidents/${id}/assign`, { volunteer: 'Brother Imran (demo)' })).status, 409, 'verify first');
  assert.equal((await call(`/api/coordinator/incidents/${id}/verify`, { checks: { ...ALL, no_im_safe: false } })).status, 400);
  tick(1000);
  assert.equal((await call(`/api/coordinator/incidents/${id}/verify`, { checks: ALL, actor: 'Ustaz Kamal (demo)' })).status, 200);
  assert.equal((await call(`/api/coordinator/incidents/${id}/assign`, { volunteer: '   ' })).status, 400);
  tick(1000);
  const a = await call(`/api/coordinator/incidents/${id}/assign`, { volunteer: ' Brother Imran (demo) ', actor: 'Ustaz Kamal (demo)' });
  assert.equal(a.body.incident.status, 'assigned');
  assert.equal(a.body.incident.volunteer, 'Brother Imran (demo)');
  assert.equal((await call(`/api/coordinator/incidents/${id}/resolve`, { note: '' })).status, 400);
  assert.equal((await call(`/api/coordinator/incidents/${id}/resolve`, { note: 'ok', outcome: 'crash_confirmed' })).status, 400);
  tick(1000);
  const z = await call(`/api/coordinator/incidents/${id}/resolve`, { note: 'Driver safe at R&R, family with her', outcome: 'safe', actor: 'Ustaz Kamal (demo)' });
  assert.equal(z.status, 200);
  assert.equal(z.body.incident.status, 'resolved');
  assert.equal((await call(`/api/coordinator/incidents/${id}/resolve`, { note: 'again' })).status, 409);

  // The inbox reads the same row: closed by the coordinator, same timeline, one incident.
  const inbox = (await call('/api/inbox/incidents')).body.incidents;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].coordinator.status, 'resolved');
  assert.equal(inbox[0].coordinator.volunteer, 'Brother Imran (demo)');
  assert.equal(inbox[0].coordinator.note, 'Driver safe at R&R, family with her');
  assert.equal(inbox[0].coordinator.outcome, 'safe');
  assert.deepEqual(inbox[0].timeline, z.body.incident.timeline);
  assert.deepEqual(inbox[0].timeline.map(e => e.action).slice(-5),
    ['contact_acknowledged', 'coordinator_acknowledged', 'coordinator_verified', 'volunteer_assigned', 'resolved']);
  assert.ok(inbox[0].timeline.filter(e => e.role === 'coordinator').every(e => e.actor === 'Ustaz Kamal (demo)'));
  // Closed by the coordinator: the inbox can no longer change it.
  assert.equal((await call(`/api/inbox/incidents/${id}/status`, { status: 'checking', actor: 'Mum (demo)' })).status, 409);
});

test('checklist hints flag a late "I\'m safe", an old fix, no family step and a duplicate', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  const { incident } = store.createAlert(db, { ...base, lastFix: { ...base.lastFix, captured_at: T0 - 900000 } }, T0);
  store.createAlert(db, { ...base, episodeKey: 'ep2' }, T0);
  store.recordLateSafe(db, 'trip-1', T0);
  const h = (await call(`/api/coordinator/incidents/${incident.id}`)).body.hints;
  assert.deepEqual(h, { family_tried: false, location_recent: false, not_duplicate: false, no_im_safe: false });
  // The coordinator can still close it with a note.
  assert.equal((await call(`/api/coordinator/incidents/${incident.id}/resolve`, { note: 'Driver said safe', outcome: 'false_alarm' })).status, 200);
  assert.equal((await call('/api/coordinator/incidents/NOPE')).status, 404);
  assert.equal((await call('/api/coordinator/incidents/NOPE/verify', { checks: ALL })).status, 404);
});
