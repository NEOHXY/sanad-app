// S2 tests: the HTTP contract, run against trips + the Contact Inbox on one database.
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const trips = require('../router');
const store = require('../store');
const incidents = require('../../incidents/router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

async function setup() {
  const db = new DatabaseSync(':memory:');
  const clock = { t: T0 };
  const now = () => clock.t;
  const app = express();
  app.use(trips({ db, now }));
  app.use(incidents({ db, now }));
  const server = await new Promise(res => { const s = app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body) => {
    const r = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  };
  const post = (p, b) => call('POST', p, b);
  const get = p => call('GET', p);
  return { db, clock, base, post, get, close: () => server.close() };
}

const trip = {
  request_id: 'start-1', driver_name: 'Aina (demo)', contact_name: 'Mum (demo)',
  backup_name: 'Ayah (demo)', consent_mosque: true,
};
function hb(seq, extra = {}) {
  return {
    seq, captured_at: T0 + seq * 5000, lat: 2.2741, lng: 102.2486, accuracy_m: 12, speed_kmh: 80,
    heading: 90, peak_g: 1.0, battery_pct: 70, signal: 'good', ...extra,
  };
}

test('start trip: receipt with config, same request_id gives the same receipt, arrival fields stored', async t => {
  const h = await setup(); t.after(h.close);
  const a = await h.post('/api/trips', { ...trip, destination: 'Melaka (demo)', arrival_deadline: T0 + 3600e3, grace_min: 15 });
  assert.equal(a.status, 201);
  assert.match(a.body.trip_id, /^TRIP-/);
  assert.equal(a.body.status, 'active');
  assert.equal(a.body.receipt_at, T0);
  assert.deepEqual(a.body.config, { heartbeat_interval_s: 5, cancel_window_s: 30, impact_g_threshold: 4.0, impact_min_speed_kmh: 20 });

  h.clock.t += 2000;
  const b = await h.post('/api/trips', trip);
  assert.deepEqual(b.body, a.body);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM trips').get().n, 1);
  const row = h.db.prepare('SELECT * FROM trips').get();
  assert.equal(row.destination, 'Melaka (demo)');
  assert.equal(row.grace_min, 15);

  assert.equal((await h.post('/api/trips', { ...trip, request_id: 'x', driver_name: '' })).status, 400);
  assert.equal((await h.post('/api/trips', { ...trip, request_id: 'y', consent_mosque: 'yes' })).status, 400);
});

test('S2 done-when: trip, heartbeats and impact are stored; an old seq does not change live state', async t => {
  const h = await setup(); t.after(h.close);
  const { trip_id } = (await h.post('/api/trips', trip)).body;

  h.clock.t = T0 + 5000;
  const r1 = await h.post(`/api/trips/${trip_id}/heartbeats`, hb(1));
  assert.equal(r1.status, 202);
  assert.deepEqual(r1.body, { received_at: T0 + 5000, seq: 1, live: true });

  h.clock.t = T0 + 10000;
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(2, { lat: 2.28 }));

  // Old seq arrives late, with a different place. Audit only.
  h.clock.t = T0 + 12000;
  const old = await h.post(`/api/trips/${trip_id}/heartbeats`, hb(1, { lat: 9.9 }));
  assert.equal(old.status, 202);
  assert.equal(old.body.live, false);
  const same = await h.post(`/api/trips/${trip_id}/heartbeats`, hb(2, { lat: 8.8 }));
  assert.equal(same.body.live, false);

  const g = (await h.get(`/api/trips/${trip_id}`)).body;
  assert.equal(g.last_seq, 2);
  assert.equal(g.last_received_at, T0 + 10000);
  assert.equal(g.last_fix.lat, 2.28);
  assert.equal(g.status, 'active');
  assert.equal(g.consent_mosque, true);
  assert.equal(g.open_incident_id, null);

  const all = store.listHeartbeats(h.db, trip_id);
  assert.equal(all.length, 4);
  assert.deepEqual(all.map(x => [x.seq, x.live, x.received_at]),
    [[1, true, T0 + 5000], [2, true, T0 + 10000], [1, false, T0 + 12000], [2, false, T0 + 12000]]);
  assert.equal(store.getEvidence(h.db, trip_id).heartbeats.length, 2);

  h.clock.t = T0 + 13000;
  const imp = await h.post(`/api/trips/${trip_id}/impact`, { event_id: 'ev-1', captured_at: T0 + 12500, peak_g: 6.2, speed_kmh: 78 });
  assert.equal(imp.status, 202);
  assert.deepEqual(imp.body, { event_id: 'ev-1', received_at: T0 + 13000, cancel_deadline: T0 + 43000 });
  // Retry: same receipt, still one row.
  h.clock.t = T0 + 14000;
  assert.deepEqual((await h.post(`/api/trips/${trip_id}/impact`, { event_id: 'ev-1', captured_at: T0 + 12500, peak_g: 6.2, speed_kmh: 78 })).body, imp.body);
  const ev = store.getEvidence(h.db, trip_id);
  assert.equal(ev.impacts.length, 1);
  assert.equal(ev.impacts[0].lat, null);
  assert.deepEqual(store.listActiveTrips(h.db).map(x => x.id), [trip_id]);
});

test('missing readings are stored as null, never filled in; last fix keeps the last real spot', async t => {
  const h = await setup(); t.after(h.close);
  const { trip_id } = (await h.post('/api/trips', trip)).body;
  assert.deepEqual((await h.get(`/api/trips/${trip_id}/last-fix`)), { status: 404, body: { error: 'no_fix' } });

  h.clock.t = T0 + 5000;
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(1));
  h.clock.t = T0 + 10000;
  const r = await h.post(`/api/trips/${trip_id}/heartbeats`, { seq: 2, captured_at: T0 + 10000, lat: null, lng: null, signal: null });
  assert.equal(r.body.live, true);
  const row = store.listHeartbeats(h.db, trip_id)[1];
  for (const k of ['lat', 'lng', 'accuracy_m', 'speed_kmh', 'heading', 'peak_g', 'battery_pct', 'signal', 'abrupt_slowdown']) {
    assert.equal(row[k], null, k);
  }

  h.clock.t = T0 + 65000;
  const fix = (await h.get(`/api/trips/${trip_id}/last-fix`)).body;
  assert.deepEqual(fix, { lat: 2.2741, lng: 102.2486, accuracy_m: 12, captured_at: T0 + 5000, received_at: T0 + 5000, age_s: 60 });

  assert.equal((await h.post(`/api/trips/${trip_id}/heartbeats`, { seq: 3, lat: 'north' })).status, 400);
  assert.equal((await h.post(`/api/trips/${trip_id}/heartbeats`, { seq: 3, signal: 'great' })).status, 400);
  assert.equal((await h.post(`/api/trips/${trip_id}/heartbeats`, { lat: 1 })).status, 400);
  assert.equal((await h.get('/api/trips/TRIP-NOPE')).status, 404);
  assert.equal((await h.post('/api/trips/TRIP-NOPE/heartbeats', hb(1))).status, 404);
});

test('I\'m safe in time resolves earlier evidence only, no alert; retries are idempotent', async t => {
  const h = await setup(); t.after(h.close);
  const { trip_id } = (await h.post('/api/trips', trip)).body;
  h.clock.t = T0 + 5000;
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(1, { abrupt_slowdown: true }));
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(2, { peak_g: 5.5 }));
  await h.post(`/api/trips/${trip_id}/impact`, { event_id: 'ev-1', captured_at: T0 + 10000, peak_g: 6.2, speed_kmh: 78 });
  // Captured after the cancellation: stays open for the worker.
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(5, { abrupt_slowdown: true }));

  h.clock.t = T0 + 20000;
  const c = await h.post(`/api/trips/${trip_id}/cancel`, { request_id: 'safe-1', captured_at: T0 + 15000 });
  assert.equal(c.status, 200);
  assert.deepEqual(c.body, { acknowledged: true, received_at: T0 + 20000, late: false, resolved_evidence: { impact_events: 1, heartbeats: 2 } });

  h.clock.t = T0 + 21000;
  assert.deepEqual((await h.post(`/api/trips/${trip_id}/cancel`, { request_id: 'safe-1', captured_at: T0 + 15000 })).body, c.body);

  const ev = store.getEvidence(h.db, trip_id);
  assert.equal(ev.impacts.length, 0);
  assert.deepEqual(ev.slowdowns.map(x => x.seq), [5]);
  assert.equal(ev.high_g.length, 0);
  assert.equal((await h.get('/api/inbox/incidents')).body.incidents.length, 0);
});

test('Get help now: exactly one incident in the inbox, retries do not add one, a later fix moves the map', async t => {
  const h = await setup(); t.after(h.close);
  const { trip_id } = (await h.post('/api/trips', trip)).body;
  h.clock.t = T0 + 5000;
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(1, { battery_pct: 9, signal: 'weak' }));

  h.clock.t = T0 + 8000;
  const a = await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-1', source: 'get_help_now', description: 'Car in ditch (demo)' });
  assert.equal(a.status, 201);
  assert.equal(a.body.received_at, T0 + 8000);
  h.clock.t = T0 + 9000;
  const b = await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-1', source: 'get_help_now' });
  assert.equal(b.status, 201);
  assert.deepEqual(b.body, a.body);

  const list = (await h.get('/api/inbox/incidents')).body.incidents;
  assert.equal(list.length, 1);
  const inc = list[0];
  assert.equal(inc.id, a.body.incident_id);
  assert.equal(inc.trip_id, trip_id);
  assert.equal(inc.kind, 'manual');
  assert.equal(inc.label, 'driver_requested');
  assert.deepEqual(inc.reasons, ['Help requested by driver']);
  assert.equal(inc.contact.name, 'Mum (demo)');
  assert.equal(inc.backup.name, 'Ayah (demo)');
  assert.equal(inc.last_fix.lat, 2.2741);
  assert.deepEqual(inc.facts.context, { source: 'get_help_now', description: 'Car in ditch (demo)', battery_pct: 9, signal: 'weak' });
  assert.equal(inc.deliveries.filter(d => d.kind === 'initial').length, 2);

  assert.equal((await h.get(`/api/trips/${trip_id}`)).body.open_incident_id, inc.id);

  // A second press (new request_id) joins the same open alert.
  const c = await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-2', source: 'manual_sos' });
  assert.equal(c.body.incident_id, inc.id);
  assert.equal((await h.get('/api/inbox/incidents')).body.incidents.length, 1);

  h.clock.t = T0 + 10000;
  await h.post(`/api/trips/${trip_id}/heartbeats`, hb(2, { lat: 2.3 }));
  assert.equal((await h.get('/api/inbox/incidents')).body.incidents[0].last_fix.lat, 2.3);

  assert.equal((await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-3', source: 'call_999' })).status, 400);
});

test('late I\'m safe makes exactly one correction and no new incident', async t => {
  const h = await setup(); t.after(h.close);
  const { trip_id } = (await h.post('/api/trips', trip)).body;
  await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-1', source: 'manual_sos' });

  h.clock.t = T0 + 60000;
  const c1 = await h.post(`/api/trips/${trip_id}/cancel`, { request_id: 'safe-1', captured_at: T0 + 59000 });
  assert.equal(c1.body.late, true);
  h.clock.t = T0 + 61000;
  await h.post(`/api/trips/${trip_id}/cancel`, { request_id: 'safe-1', captured_at: T0 + 59000 });
  const c2 = await h.post(`/api/trips/${trip_id}/cancel`, { request_id: 'safe-2', captured_at: T0 + 60500 });
  assert.equal(c2.body.late, true);

  const list = (await h.get('/api/inbox/incidents')).body.incidents;
  assert.equal(list.length, 1);
  assert.equal(list[0].correction_sent_at, T0 + 60000);
  assert.equal(list[0].deliveries.filter(d => d.kind === 'correction' && d.channel === 'inbox').length, 1);
  assert.equal(list[0].timeline.filter(x => x.action === 'driver_said_safe').length, 1);
});

test('End Trip stops monitoring, the alert stays open; help still works after the end', async t => {
  const h = await setup(); t.after(h.close);
  const { trip_id } = (await h.post('/api/trips', trip)).body;
  const { incident_id } = (await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-1', source: 'get_help_now' })).body;

  h.clock.t = T0 + 30000;
  const e = await h.post(`/api/trips/${trip_id}/end`, { request_id: 'end-1' });
  assert.deepEqual(e, { status: 200, body: { status: 'ended', ended_at: T0 + 30000 } });
  h.clock.t = T0 + 31000;
  assert.deepEqual((await h.post(`/api/trips/${trip_id}/end`, { request_id: 'end-1' })).body, e.body);
  assert.deepEqual((await h.post(`/api/trips/${trip_id}/end`, { request_id: 'end-2' })).body, e.body);

  const g = (await h.get(`/api/trips/${trip_id}`)).body;
  assert.equal(g.status, 'ended');
  assert.equal(g.ended_at, T0 + 30000);
  assert.equal(g.open_incident_id, incident_id);
  assert.deepEqual(store.listActiveTrips(h.db), []);

  const inc = (await h.get('/api/inbox/incidents')).body.incidents[0];
  assert.equal(inc.coordinator.status, 'new');
  assert.equal(inc.trip_ended_at, T0 + 30000);
  assert.equal(inc.safety_confirmed_by, null);
  assert.equal(inc.timeline.filter(x => x.action === 'trip_ended').length, 1);

  const late = await h.post(`/api/trips/${trip_id}/heartbeats`, hb(1));
  assert.deepEqual(late, { status: 409, body: { error: 'trip_ended' } });
  assert.equal((await h.post(`/api/trips/${trip_id}/impact`, { event_id: 'ev-9' })).status, 409);

  const again = await h.post(`/api/trips/${trip_id}/help`, { request_id: 'help-2', source: 'manual_sos' });
  assert.equal(again.status, 201);
  assert.equal(again.body.incident_id, incident_id);
  assert.equal((await h.get('/api/inbox/incidents')).body.incidents.length, 1);
});

test('bad JSON is a 400 with { error }', async t => {
  const h = await setup(); t.after(h.close);
  const r = await fetch(h.base + '/api/trips', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: 'bad_json' });
});
