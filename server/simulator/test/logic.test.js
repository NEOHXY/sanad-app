'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../public/logic.js');

const T0 = Date.parse('2026-12-19T05:00:00.000Z');

test('trip request uses fictional defaults and a fresh request_id', () => {
  const a = L.buildTripRequest();
  const b = L.buildTripRequest();
  assert.equal(a.driver_name, 'Aina (demo)');
  assert.equal(a.contact_name, 'Mum (demo)');
  assert.equal(a.backup_name, 'Ayah (demo)');
  assert.equal(a.consent_mosque, true);
  assert.ok(a.request_id && a.request_id !== b.request_id);
});

test('trip request keeps request_id on retry and drops empty optionals', () => {
  const r = L.buildTripRequest({ backup_name: '  ', destination: '' }, 'trip_fixed');
  assert.equal(r.request_id, 'trip_fixed');
  assert.ok(!('backup_name' in r));
  assert.ok(!('destination' in r));
  assert.equal(L.validTripForm({ driver_name: 'A', contact_name: '' }), false);
  assert.equal(L.validTripForm(L.DEFAULT_TRIP), true);
});

test('only an active receipt with a trip_id counts as monitoring', () => {
  assert.equal(L.isReceipt({ trip_id: 't1', status: 'active' }), true);
  assert.equal(L.isReceipt({ trip_id: 't1', status: 'ended' }), false);
  assert.equal(L.isReceipt({ status: 'active' }), false);
  assert.equal(L.isReceipt(null), false);
  assert.equal(L.monitorState({ started: true }), 'local');
  assert.equal(L.monitorState({ started: true, trip_id: 't1' }), 'active');
  assert.equal(L.monitorState({ started: true, trip_id: 't1', closed: true }), 'closed');
  assert.equal(L.monitorState({ started: true, trip_id: 't1', ended: true }), 'ended');
  assert.equal(L.monitorState(null), 'idle');
});

test('heartbeat carries every contract field; missing readings are null', () => {
  const hb = L.buildHeartbeat({ seq: 3, lat: 2.27, lng: 102.24, accuracy_m: 12, speed_kmh: 65, heading: 60,
    peak_g: 1.234, battery_pct: 80, signal: 'good' }, T0);
  assert.deepEqual(Object.keys(hb).sort(), ['accuracy_m', 'battery_pct', 'captured_at', 'heading', 'lat', 'lng',
    'peak_g', 'seq', 'signal', 'speed_kmh'].sort());
  assert.equal(hb.captured_at, '2026-12-19T05:00:00.000Z');
  assert.equal(hb.peak_g, 1.23);
  const empty = L.buildHeartbeat({ seq: 4, signal: 'unknown', battery_pct: NaN }, T0);
  for (const k of ['lat', 'lng', 'accuracy_m', 'speed_kmh', 'heading', 'peak_g', 'battery_pct', 'signal']) {
    assert.equal(empty[k], null, k);
  }
});

test('abrupt_slowdown appears only when set', () => {
  assert.ok(!('abrupt_slowdown' in L.buildHeartbeat({ seq: 1 }, T0)));
  assert.equal(L.buildHeartbeat({ seq: 1, abrupt_slowdown: true }, T0).abrupt_slowdown, true);
});

test('impact triggers only when peak_g > 4.0 AND speed > 20 (both strict)', () => {
  assert.equal(L.shouldTriggerImpact(6.5, 65), true);
  assert.equal(L.shouldTriggerImpact(4.0, 65), false);
  assert.equal(L.shouldTriggerImpact(4.01, 20), false);
  assert.equal(L.shouldTriggerImpact(4.01, 20.5), true);
  assert.equal(L.shouldTriggerImpact(6.5, 10), false);
  assert.equal(L.shouldTriggerImpact(null, 65), false);
  assert.equal(L.shouldTriggerImpact(6.5, 30, { impact_min_speed_kmh: 40 }), false);
});

test('impact, cancel, help and end payloads match the contract', () => {
  const imp = L.buildImpact({ peak_g: 6.5, speed_kmh: 65, lat: 2.27, lng: 102.24, accuracy_m: 10 }, T0, 'imp_1');
  assert.deepEqual(imp, { event_id: 'imp_1', captured_at: '2026-12-19T05:00:00.000Z', peak_g: 6.5, speed_kmh: 65,
    lat: 2.27, lng: 102.24, accuracy_m: 10 });
  const noFix = L.buildImpact({ peak_g: 6.5, speed_kmh: 65 }, T0);
  assert.ok(!('lat' in noFix) && noFix.event_id);
  assert.deepEqual(L.buildCancel(T0, 'c1'), { request_id: 'c1', captured_at: '2026-12-19T05:00:00.000Z' });
  assert.deepEqual(L.buildHelp('manual_sos', '', 'h1'), { request_id: 'h1', source: 'manual_sos' });
  assert.equal(L.buildHelp('get_help_now', ' hurt ').description, 'hurt');
  assert.throws(() => L.buildHelp('call_999'));
  assert.deepEqual(L.buildEnd('e1'), { request_id: 'e1' });
});

test('countdown runs 30 s from the prompt and stops at 0', () => {
  assert.equal(L.countdownLeft(T0, T0, 30), 30);
  assert.equal(L.countdownLeft(T0, T0 + 20000, 30), 10);
  assert.equal(L.countdownLeft(T0, T0 + 29001, 30), 1);
  assert.equal(L.countdownLeft(T0, T0 + 45000, 30), 0);
});

test('cancellation is acknowledged only on acknowledged:true', () => {
  assert.equal(L.cancelAcknowledged({ acknowledged: true }), true);
  assert.equal(L.cancelAcknowledged({ acknowledged: 'yes' }), false);
  assert.equal(L.cancelAcknowledged(undefined), false);
});

test('server config overrides defaults; junk is ignored', () => {
  const c = L.mergeConfig({ cancel_window_s: 20, impact_g_threshold: 'x', extra: 1 });
  assert.equal(c.cancel_window_s, 20);
  assert.equal(c.impact_g_threshold, 4.0);
  assert.ok(!('extra' in c));
});

test('route moves along fictional points with a heading', () => {
  const a = L.routePoint(0);
  const b = L.routePoint(1);
  assert.notDeepEqual([a.lat, a.lng], [b.lat, b.lng]);
  assert.ok(a.heading >= 0 && a.heading < 360);
  const back = L.routePoint(L.ROUTE.length - 1);
  assert.equal(back.lat, L.ROUTE[L.ROUTE.length - 1][0]);
  assert.ok(back.heading > 180, 'turns around at the end');
});
