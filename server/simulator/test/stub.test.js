'use strict';
// Drives the stub with the same payload builders the page uses, so a payload change
// that breaks the contract shows up here.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../public/logic.js');
const { createStub } = require('./stub-server.js');

// SIM_API=http://localhost:3006 runs the same checks against the real S2 server.
const REAL = process.env.SIM_API;

async function withStub(fn) {
  const stub = REAL ? null : createStub({ quiet: true });
  if (stub) await new Promise((r) => stub.server.listen(0, r));
  const base = REAL || `http://127.0.0.1:${stub.server.address().port}`;
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  try { await fn(call, stub, base); } finally { if (stub) await new Promise((r) => stub.server.close(r)); }
}

test('start trip returns a receipt with config; retry with the same request_id is idempotent', () =>
  withStub(async (call) => {
    const req = L.buildTripRequest();
    const a = await call('POST', '/api/trips', req);
    const b = await call('POST', '/api/trips', req);
    assert.equal(a.status, 201);
    assert.ok(L.isReceipt(a.body));
    assert.equal(a.body.config.cancel_window_s, 30);
    assert.equal(b.body.trip_id, a.body.trip_id);
  }));

test('heartbeats: rising seq is live, stale seq is not, last-fix follows, 409 after end', () =>
  withStub(async (call) => {
    const { body: { trip_id } } = await call('POST', '/api/trips', L.buildTripRequest());
    const p = L.routePoint(0);
    const s = { lat: p.lat, lng: p.lng, accuracy_m: 10, speed_kmh: 65, heading: p.heading, peak_g: 1, battery_pct: 80, signal: 'good' };
    const h1 = await call('POST', `/api/trips/${trip_id}/heartbeats`, L.buildHeartbeat({ ...s, seq: 1 }, Date.now()));
    const h0 = await call('POST', `/api/trips/${trip_id}/heartbeats`, L.buildHeartbeat({ ...s, seq: 1 }, Date.now()));
    assert.equal(h1.status, 202);
    assert.equal(h1.body.live, true);
    assert.equal(h0.body.live, false);
    const fix = await call('GET', `/api/trips/${trip_id}/last-fix`);
    assert.equal(fix.status, 200);
    assert.equal(fix.body.lat, p.lat);
    assert.equal(typeof fix.body.age_s, 'number');
    const end = await call('POST', `/api/trips/${trip_id}/end`, L.buildEnd());
    assert.equal(end.body.status, 'ended');
    const late = await call('POST', `/api/trips/${trip_id}/heartbeats`, L.buildHeartbeat({ ...s, seq: 2 }, Date.now()));
    assert.equal(late.status, 409);
  }));

test('impact then cancel is acknowledged; help returns one incident for retries', () =>
  withStub(async (call) => {
    const { body: { trip_id } } = await call('POST', '/api/trips', L.buildTripRequest());
    const imp = await call('POST', `/api/trips/${trip_id}/impact`, L.buildImpact({ peak_g: 6.5, speed_kmh: 65 }, Date.now()));
    assert.equal(imp.status, 202);
    assert.ok(imp.body.cancel_deadline);
    const cxl = await call('POST', `/api/trips/${trip_id}/cancel`, L.buildCancel(Date.now()));
    assert.ok(L.cancelAcknowledged(cxl.body));
    assert.equal(cxl.body.late, false);
    assert.equal(cxl.body.resolved_evidence.impact_events, 1);
    assert.equal(typeof cxl.body.resolved_evidence.heartbeats, 'number');
    const help = L.buildHelp('manual_sos');
    const h1 = await call('POST', `/api/trips/${trip_id}/help`, help);
    const h2 = await call('POST', `/api/trips/${trip_id}/help`, help);
    assert.equal(h1.status, 201);
    assert.equal(h2.body.incident_id, h1.body.incident_id);
    const state = await call('GET', `/api/trips/${trip_id}`);
    assert.equal(state.body.open_incident_id, h1.body.incident_id);
  }));

test('after End: heartbeat and impact get 409 trip_ended; cancel and help still work', () =>
  withStub(async (call) => {
    const { body: { trip_id } } = await call('POST', '/api/trips', L.buildTripRequest());
    await call('POST', `/api/trips/${trip_id}/end`, L.buildEnd());
    const hb = await call('POST', `/api/trips/${trip_id}/heartbeats`, L.buildHeartbeat({ seq: 1 }, Date.now()));
    const imp = await call('POST', `/api/trips/${trip_id}/impact`, L.buildImpact({ peak_g: 6.5, speed_kmh: 65 }, Date.now()));
    assert.deepEqual([hb.status, hb.body.error, imp.status, imp.body.error], [409, 'trip_ended', 409, 'trip_ended']);
    const cxl = await call('POST', `/api/trips/${trip_id}/cancel`, L.buildCancel(Date.now()));
    assert.ok(L.cancelAcknowledged(cxl.body));
    const help = await call('POST', `/api/trips/${trip_id}/help`, L.buildHelp('manual_sos'));
    assert.equal(help.status, 201);
  }));

test('a wrong-typed reading is a 400; nulls are accepted', () =>
  withStub(async (call) => {
    const { body: { trip_id } } = await call('POST', '/api/trips', L.buildTripRequest());
    const bad = await call('POST', `/api/trips/${trip_id}/heartbeats`, { ...L.buildHeartbeat({ seq: 1 }, Date.now()), lat: '2.27' });
    assert.deepEqual([bad.status, bad.body.error], [400, 'bad_lat']);
    const nulls = await call('POST', `/api/trips/${trip_id}/heartbeats`, L.buildHeartbeat({ seq: 2 }, Date.now()));
    assert.equal(nulls.status, 202);
    const missing = await call('GET', '/api/trips/trip_nope');
    assert.deepEqual([missing.status, missing.body.error], [404, 'trip_not_found']);
  }));

test('offline switch drops requests (used to show "not delivered")', { skip: !!REAL }, () =>
  withStub(async (call, stub) => {
    stub.setOffline(true);
    await assert.rejects(call('POST', '/api/trips', L.buildTripRequest()));
  }));
