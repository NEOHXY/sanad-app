'use strict';
// End to end on the S1 server: driver calls (S2) → worker R1/R2 (S3) → one shared
// incident in the Contact Inbox (S5) and the Coordinator View (S6). Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createClock } = require('../src/clock');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');
const { startWorker } = require('../src/worker');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

async function start() {
  const real = { t: T0 };
  const clock = createClock(() => real.t);
  const config = loadConfig({ WORKER_INTERVAL_S: '3600' });   // ticks come from the clock endpoint
  const db = openDb(':memory:');
  const app = createApp({ db, clock, config });
  const worker = startWorker({ db, clock, config, app });
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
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
  const get = (p) => call('GET', p);
  const h = {
    db, real, post, get,
    wait: (s) => { real.t += s * 1000; },                       // real time passes
    advance: (s) => post('/api/demo/clock/advance', { seconds: s }),   // demo clock + worker tick
    inbox: async () => (await get('/api/inbox/incidents')).body.incidents,
    coordinator: async () => (await get('/api/coordinator/incidents')).body.incidents,
    close: () => { worker.stop(); server.close(); },
  };
  h.trip = async () => (await post('/api/trips', {
    request_id: 'start-' + Math.random(), driver_name: 'Aina (demo)', contact_name: 'Mum (demo)',
    backup_name: 'Ayah (demo)', consent_mosque: true,
  })).body.trip_id;
  h.hb = (id, seq, extra = {}) => post(`/api/trips/${id}/heartbeats`, {
    seq, captured_at: real.t, lat: 2.2741, lng: 102.2486, accuracy_m: 15, speed_kmh: 65,
    heading: 90, peak_g: 1.0, battery_pct: 60, signal: 'good', ...extra,
  });
  h.drive = async (id, from, to) => {
    for (let s = from; s <= to; s++) { await h.hb(id, s); h.wait(5); }
  };
  return h;
}

test('S1 server mounts S2, S5 and S6; the driver API uses the S1 config', async (t) => {
  const h = await start(); t.after(h.close);
  const r = await h.post('/api/trips', { request_id: 'a', driver_name: 'Aina (demo)', contact_name: 'Mum (demo)', consent_mosque: true });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.config, { heartbeat_interval_s: 5, cancel_window_s: 30, impact_g_threshold: 4, impact_min_speed_kmh: 20 });
  assert.equal((await h.get('/api/inbox/incidents')).status, 200);
  assert.equal((await h.get('/api/coordinator/incidents')).status, 200);
  const cols = h.db.prepare("SELECT name FROM pragma_table_info('incident_timeline')").all().map((c) => c.name);
  assert.ok(cols.includes('incident_id') && cols.includes('role'));
});

test('R1: impact with no I\'m safe alerts after the cancel window, once', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 3);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-1', captured_at: h.real.t, peak_g: 6.5, speed_kmh: 65 });

  await h.advance(20);
  assert.equal((await h.inbox()).length, 0, 'still inside the cancel window');

  await h.advance(15);
  const list = await h.inbox();
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'auto');
  assert.deepEqual(list[0].reasons, ['R1: possible impact, no cancellation received']);
  assert.equal(list[0].contact.name, 'Mum (demo)');
  assert.equal(list[0].last_fix.lat, 2.2741);
  assert.equal((await h.coordinator()).length, 1);
  assert.equal((await h.get(`/api/trips/${id}`)).body.open_incident_id, list[0].id);

  await h.advance(10);
  const again = await h.inbox();
  assert.equal(again.length, 1);
  assert.equal(again[0].deliveries.filter((d) => d.kind === 'initial').length, 2);
});

test('I\'m safe inside the window: no R1, and no R2 later on the same event', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 3);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-1', captured_at: h.real.t, peak_g: 6.5, speed_kmh: 65 });
  await h.hb(id, 4, { peak_g: 6.5, speed_kmh: 5 });
  h.wait(5);
  const c = await h.post(`/api/trips/${id}/cancel`, { request_id: 'safe-1', captured_at: h.real.t });
  assert.equal(c.body.late, false);

  await h.advance(120);
  assert.equal((await h.inbox()).length, 0);
});

test('R2: abrupt slowdown then silence alerts, using the speed from before the slowdown', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 3);                                   // 65 km/h
  await h.hb(id, 4, { abrupt_slowdown: true, speed_kmh: 5 }); // sent at once, off the 5 s beat
  // Phone goes quiet.
  await h.advance(50);
  assert.equal((await h.inbox()).length, 0);
  await h.advance(15);
  const list = await h.inbox();
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].reasons, ['R2: abnormal motion then silence']);
  assert.equal(list[0].facts.context.preEventSpeed, 65);
});

test('control: normal driving then silence makes no alert', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 4);
  await h.advance(300);
  assert.equal((await h.inbox()).length, 0);
});

test('R1 and R2 on the same event: one alert with both reasons, one initial notification', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 3);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-1', captured_at: h.real.t, peak_g: 6.5, speed_kmh: 65 });
  await h.hb(id, 4, { peak_g: 6.5, speed_kmh: 3 });
  await h.advance(31);                                       // R1 first
  await h.advance(31);                                       // then R2
  const list = await h.inbox();
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].reasons, ['R1: possible impact, no cancellation received', 'R2: abnormal motion then silence']);
  assert.equal(list[0].deliveries.filter((d) => d.kind === 'initial').length, 2);
});

test('Get help now joins the worker alert; a late I\'m safe sends one correction', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 2);
  const help = await h.post(`/api/trips/${id}/help`, { request_id: 'h1', source: 'get_help_now' });
  assert.equal(help.status, 201);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-1', captured_at: h.real.t, peak_g: 6.5, speed_kmh: 65 });
  await h.advance(31);
  let list = await h.inbox();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, help.body.incident_id);
  assert.deepEqual(list[0].reasons, ['Help requested by driver', 'R1: possible impact, no cancellation received']);

  const c = await h.post(`/api/trips/${id}/cancel`, { request_id: 's1', captured_at: h.real.t });
  assert.equal(c.body.late, true);
  list = await h.inbox();
  assert.equal(list[0].deliveries.filter((d) => d.kind === 'correction' && d.channel === 'inbox').length, 1);
});

test('a case the mosque team closed does not reopen on the same evidence; a new event does', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 3);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-1', captured_at: h.real.t, peak_g: 6.5, speed_kmh: 65 });
  await h.advance(31);
  const first = (await h.inbox())[0];
  const r = await h.post(`/api/coordinator/incidents/${first.id}/resolve`, { actor: 'Ustaz Kamal (demo)', note: 'Driver reached by phone', outcome: 'safe' });
  assert.equal(r.status, 200);

  await h.advance(120);
  assert.equal((await h.inbox()).length, 1);

  await h.drive(id, 4, 6);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-2', captured_at: h.real.t, peak_g: 7, speed_kmh: 65 });
  await h.advance(31);
  const list = await h.inbox();
  assert.equal(list.length, 2);
  assert.notEqual(list[0].id, first.id);
});

test('End Trip stops the worker for that trip; the open alert stays; backup is told after 300 s', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  await h.drive(id, 1, 3);
  await h.post(`/api/trips/${id}/impact`, { event_id: 'ev-1', captured_at: h.real.t, peak_g: 6.5, speed_kmh: 65 });
  await h.advance(31);
  const e = await h.post(`/api/trips/${id}/end`, { request_id: 'end-1' });
  assert.equal(e.body.status, 'ended');

  await h.advance(301);
  const list = await h.inbox();
  assert.equal(list.length, 1);
  assert.equal(list[0].coordinator.status, 'new');
  assert.ok(list[0].trip_ended_at);
  assert.equal(list[0].backup.name, 'Ayah (demo)');
  assert.ok(list[0].backup.notified_at, 'backup contact told');
});

test('T7: S1 server serves the volunteer list, so the coordinator page can assign; the volunteer gets the task', async (t) => {
  const h = await start(); t.after(h.close);
  const id = await h.trip();
  const { incident_id: inc } = (await h.post(`/api/trips/${id}/help`, { request_id: 'h', source: 'manual_sos' })).body;
  const list = await h.get(`/api/coordinator/volunteers?incident=${inc}`);
  assert.equal(list.status, 200);
  const vol = list.body.volunteers[0];
  const checks = { family_tried: true, location_recent: true, not_duplicate: true, no_im_safe: true };
  assert.equal((await h.post(`/api/coordinator/incidents/${inc}/verify`, { actor: 'Ustaz Kamal (demo)', checks })).status, 200);
  assert.equal((await h.post(`/api/coordinator/incidents/${inc}/assign`, { actor: 'Ustaz Kamal (demo)', volunteer_id: vol.id })).status, 200);
  const tasks = await h.get(`/api/volunteer/tasks?as=${vol.id}`);
  assert.equal(tasks.status, 200);
  assert.deepEqual(tasks.body.incidents.map((i) => i.id), [inc]);
});
