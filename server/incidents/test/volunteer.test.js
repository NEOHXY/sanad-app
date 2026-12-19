// T7 · Volunteer tasks. Fictional data only (Req 13.1).
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const incidents = require('../router');
const coordinator = require('../coordinator');
const volunteer = require('../volunteer');

const T0 = Date.UTC(2026, 11, 19, 6, 0, 0);
const base = {
  tripId: 'trip-1', kind: 'auto', reasons: ['R1: possible impact, no cancellation received'],
  driverName: 'Aina (demo)', contactName: 'Mum (demo)', backupName: 'Ayah (demo)',
  lastFix: { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: T0 - 40000 },
  context: { battery: 12, signal: 'weak', medical: 'asthma (demo)' },
};
const ALL = { family_tried: true, location_recent: true, not_duplicate: true, no_im_safe: true };
const BOSS = 'Ustaz Kamal (demo)';

async function app() {
  const db = new DatabaseSync(':memory:');
  let clock = T0;
  const a = express();
  a.use(incidents({ db, now: () => clock }));
  a.use(coordinator({ db, now: () => clock }));
  a.use(volunteer({ db, now: () => clock }));
  const server = a.listen(0);
  await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = async (p, body) => {
    const r = await fetch(url + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    return { status: r.status, body: await r.json() };
  };
  return { db, server, call, tick: (ms) => { clock += ms; } };
}

async function verified(call, db) {
  const { incident } = store.createAlert(db, base, T0);
  await call(`/api/inbox/incidents/${incident.id}/status`, { status: 'acknowledged', actor: 'Mum (demo)' });
  assert.equal((await call(`/api/coordinator/incidents/${incident.id}/verify`, { checks: ALL, actor: BOSS })).status, 200);
  return incident.id;
}

test('coordinator sees skills, training and distance, nearest first', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  const id = await verified(call, db);
  const r = await call(`/api/coordinator/volunteers?incident=${id}`);
  assert.equal(r.status, 200);
  const v = r.body.volunteers;
  assert.equal(v.length, 3);
  assert.ok(v.every(x => Array.isArray(x.skills) && typeof x.rescue_trained === 'boolean' && x.distance_km > 0));
  assert.deepEqual(v.map(x => x.distance_km), v.map(x => x.distance_km).slice().sort((a, b) => a - b));
  assert.equal((await call('/api/coordinator/volunteers?incident=NOPE')).status, 404);
});

test('an untrained volunteer is never sent to a dangerous scene', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  const id = await verified(call, db);
  assert.equal((await call(`/api/coordinator/incidents/${id}/assign`, { volunteer_id: 'v-nurul', dangerous: true })).status, 400);
  assert.equal((await call(`/api/coordinator/incidents/${id}/assign`, { volunteer: 'Someone typed (demo)', dangerous: true })).status, 400);
  assert.equal((await call(`/api/coordinator/incidents/${id}/assign`, { volunteer_id: 'v-nobody' })).status, 400);
  const ok = await call(`/api/coordinator/incidents/${id}/assign`, { volunteer_id: 'v-imran', dangerous: true, actor: BOSS });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.incident.task, { status: 'assigned', dangerous: true, report: null, updated_at: T0 });
  // Untrained is fine for a welfare check that is not dangerous.
  assert.equal((await call(`/api/coordinator/incidents/${id}/assign`, { volunteer_id: 'v-nurul', actor: BOSS })).status, 200);
});

test('done when: the assigned task shows on the volunteer phone, and each step shows in the shared timeline', async (t) => {
  const { db, server, call, tick } = await app();
  t.after(() => server.close());
  const id = await verified(call, db);

  // Nothing before the assignment.
  assert.deepEqual((await call('/api/volunteer/tasks?as=v-imran')).body.incidents, []);
  assert.equal((await call('/api/volunteer/tasks?as=v-nobody')).status, 404);

  tick(1000);
  await call(`/api/coordinator/incidents/${id}/assign`, { volunteer_id: 'v-imran', actor: BOSS });
  const mine = await call('/api/volunteer/tasks?as=v-imran');
  assert.equal(mine.body.volunteer.name, 'Brother Imran (demo)');
  assert.equal(mine.body.incidents.length, 1);
  const task = mine.body.incidents[0];
  assert.equal(task.id, id);
  assert.equal(task.task.status, 'assigned');
  assert.deepEqual(task.last_fix, { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: T0 - 40000, age_s: 41 });
  // Same whitelist as the coordinator: no driver name, alert text or medical data.
  const text = JSON.stringify(mine.body.incidents);
  for (const bad of ['Aina', 'asthma', 'battery', 'text_en', 'facts', 'deliveries']) assert.ok(!text.includes(bad), `leaks "${bad}"`);
  // Someone else's phone does not get it and cannot act on it.
  assert.deepEqual((await call('/api/volunteer/tasks?as=v-nurul')).body.incidents, []);
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-nurul', step: 'on_way' })).status, 403);

  // Steps in order.
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'arrived' })).status, 409);
  tick(1000);
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'on_way' })).status, 200);
  tick(1000);
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'arrived' })).status, 200);
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'reported', found: 'crash', note: 'x' })).status, 400);
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'reported', found: 'safe', note: ' ' })).status, 400);
  tick(1000);
  const rep = await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'reported', found: 'safe', note: 'Driver at R&R, unhurt, car stalled' });
  assert.equal(rep.status, 200);
  assert.deepEqual(rep.body.incident.task.report, { found: 'safe', note: 'Driver at R&R, unhurt, car stalled' });
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'reported', found: 'safe', note: 'again' })).status, 409);

  // The coordinator and the family read the same row and timeline.
  const coord = (await call(`/api/coordinator/incidents/${id}`)).body.incident;
  assert.equal(coord.task.status, 'reported');
  const steps = coord.timeline.filter(e => e.role === 'volunteer');
  assert.deepEqual(steps.map(e => e.action), ['task_on_way', 'task_arrived', 'task_reported']);
  assert.ok(steps.every(e => e.actor === 'Brother Imran (demo)'));
  const inbox = (await call('/api/inbox/incidents')).body.incidents[0];
  assert.deepEqual(inbox.timeline, coord.timeline);

  // UI 1.12: close with the outcome and who confirmed safety. The family sees it.
  assert.equal((await call(`/api/coordinator/incidents/${id}/resolve`, { note: 'x', outcome: 'helped', confirmed_by: 'Brother Imran (demo)' })).status, 400);
  tick(1000);
  const z = await call(`/api/coordinator/incidents/${id}/resolve`, { note: 'Driver safe, family with her', outcome: 'safe', confirmed_by: 'Brother Imran (demo)', actor: BOSS });
  assert.equal(z.status, 200);
  const fam = (await call('/api/inbox/incidents')).body.incidents[0];
  assert.equal(fam.coordinator.status, 'resolved');
  assert.equal(fam.coordinator.outcome, 'safe');
  assert.equal(fam.coordinator.note, 'Driver safe, family with her');
  assert.equal(fam.safety_confirmed_by, 'Brother Imran (demo)');
  assert.equal(fam.timeline.at(-1).detail, 'safe · Driver safe, family with her · confirmed by Brother Imran (demo)');

  // After closing: the volunteer still sees it, marked closed, and can't change it.
  const after = (await call('/api/volunteer/tasks?as=v-imran')).body.incidents[0];
  assert.equal(after.status, 'resolved');
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'on_way' })).status, 409);
});

test('reassigning gives the new volunteer a fresh task, and the old one loses it', async (t) => {
  const { db, server, call } = await app();
  t.after(() => server.close());
  const id = await verified(call, db);
  await call(`/api/coordinator/incidents/${id}/assign`, { volunteer_id: 'v-imran' });
  await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'on_way' });
  await call(`/api/coordinator/incidents/${id}/assign`, { volunteer: 'Sister Nurul (demo)' });
  assert.deepEqual((await call('/api/volunteer/tasks?as=v-imran')).body.incidents, []);
  const n = (await call('/api/volunteer/tasks?as=v-nurul')).body.incidents;
  assert.equal(n.length, 1);
  assert.equal(n[0].task.status, 'assigned');
  assert.equal((await call(`/api/volunteer/tasks/${id}/step`, { volunteer_id: 'v-imran', step: 'arrived' })).status, 403);
});

test('a table made before T7 gets the new columns', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE incidents (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, episode_key TEXT NOT NULL, kind TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'high', reasons TEXT NOT NULL, facts TEXT NOT NULL, text_en TEXT NOT NULL, text_bm TEXT NOT NULL,
    text_source TEXT NOT NULL DEFAULT 'template', contact_name TEXT, backup_name TEXT, contact_status TEXT, contact_ack_at INTEGER,
    backup_notified_at INTEGER, coord_status TEXT NOT NULL DEFAULT 'new', verify TEXT NOT NULL DEFAULT '{}', volunteer TEXT,
    resolution_note TEXT, safety_confirmed_by TEXT, correction_sent_at INTEGER, trip_ended_at INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (trip_id, episode_key))`);
  store.ensureSchema(db);
  store.ensureSchema(db);
  const cols = db.prepare('PRAGMA table_info(incidents)').all().map(c => c.name);
  for (const c of ['volunteer_id', 'task_status', 'task_dangerous', 'task_report', 'task_updated_at', 'outcome']) assert.ok(cols.includes(c), c);
  const { incident } = store.createAlert(db, base, T0);
  assert.equal(incident.coordinator.task, null);
});
