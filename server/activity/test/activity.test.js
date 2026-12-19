const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const push = require('../push');
const activity = require('../store');
const bridge = require('../incidents');
const incidents = require('../../incidents/store');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
function fresh() {
  const db = new DatabaseSync(':memory:');
  activity.ensureSchema(db);
  incidents.ensureSchema(db);
  return db;
}
function withPhone(db, personId, token = personId + '-phone') {
  push.registerDevice(db, { personId, token }, T0);
}

test('activity lists what a person sent, gave or joined, newest first, and filters by kind', () => {
  const db = fresh();
  activity.upsert(db, { personId: 'p1', kind: 'gave', refType: 'pledge', refId: 'A', title: 'Rice', status: 'pledged' }, T0);
  activity.upsert(db, { personId: 'p1', kind: 'joined', refType: 'program', refId: 'B', title: 'Packing', status: 'pending' }, T0 + 1000);
  activity.upsert(db, { personId: 'p2', kind: 'sent', refType: 'checkin', refId: 'C', title: 'Check-in', status: 'sent' }, T0);
  assert.deepEqual(activity.list(db, 'p1').map(i => i.ref_id), ['B', 'A']);
  assert.deepEqual(activity.list(db, 'p1', { kind: 'gave' }).map(i => i.ref_id), ['A']);
  assert.equal(activity.list(db, 'p2').length, 1);
});

test('same status twice is one history entry; a new status adds one', () => {
  const db = fresh();
  const base = { personId: 'p1', kind: 'gave', refType: 'pledge', refId: 'A', title: 'Rice' };
  activity.upsert(db, { ...base, status: 'pledged' }, T0);
  const again = activity.upsert(db, { ...base, status: 'pledged' }, T0 + 1);
  assert.equal(again.changed, false);
  const moved = activity.upsert(db, { ...base, status: 'received' }, T0 + 2);
  assert.equal(moved.changed, true);
  assert.deepEqual(moved.item.history.map(h => h.status), ['pledged', 'received']);
});

test('one event never notifies twice', async () => {
  const db = fresh();
  const sender = push.memorySender();
  withPhone(db, 'mum');
  const ev = { personId: 'mum', kind: 'alert', eventKey: 'incident:X:alert', title: 't', body: 'b' };
  const [a, b] = await Promise.all([push.notify(db, ev, T0, sender), push.notify(db, ev, T0, sender)]);
  assert.deepEqual([a.status, b.status].sort(), ['duplicate', 'sent']);
  assert.equal((await push.notify(db, ev, T0 + 5000, sender)).status, 'duplicate');
  assert.equal(sender.sent.length, 1);
});

test('each kind has its own off switch', async () => {
  const db = fresh();
  const sender = push.memorySender();
  withPhone(db, 'p1');
  assert.deepEqual(push.getPrefs(db, 'p1'), { alert: true, warning: true, status: true });
  push.setPref(db, 'p1', 'warning', false, T0);
  assert.deepEqual(push.getPrefs(db, 'p1'), { alert: true, warning: false, status: true });
  const w = await push.notify(db, { personId: 'p1', kind: 'warning', eventKey: 'warning:1', title: 'w', body: 'b' }, T0, sender);
  const s = await push.notify(db, { personId: 'p1', kind: 'status', eventKey: 's:1', title: 's', body: 'b' }, T0, sender);
  assert.equal(w.status, 'off');
  assert.equal(s.status, 'sent');
  assert.deepEqual(sender.sent.map(m => m.data.kind), ['status']);
  assert.throws(() => push.setPref(db, 'p1', 'ads', false, T0), /Unknown kind/);
});

test('a failed or missing phone is recorded as such, never as sent', async () => {
  const db = fresh();
  const sender = push.memorySender({ failTokens: ['bad'] });
  push.registerDevice(db, { personId: 'p1', token: 'bad' }, T0);
  const r1 = await push.notify(db, { personId: 'p1', kind: 'alert', eventKey: 'e1', title: 't', body: 'b' }, T0, sender);
  const r2 = await push.notify(db, { personId: 'nobody', kind: 'alert', eventKey: 'e1', title: 't', body: 'b' }, T0, sender);
  assert.equal(r1.status, 'failed');
  assert.equal(r2.status, 'no_device');
  assert.deepEqual(push.listEvents(db, 'p1').map(e => e.result), ['failed']);
});

const alertInput = {
  tripId: 'trip-1', kind: 'auto', reasons: ['R1: possible impact, no cancellation received'],
  driverName: 'Aina (demo)', contactName: 'Mum (demo)',
  lastFix: { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: T0 - 40000 },
};

test('a crash alert pushes the family and the mosque once each, with no location in the push', async () => {
  const db = fresh();
  const sender = push.memorySender();
  withPhone(db, 'mum'); withPhone(db, 'mosque');
  const { incident } = incidents.createAlert(db, alertInput, T0);
  const to = [{ personId: 'mum', role: 'contact' }, { personId: 'mosque', role: 'mosque', lang: 'bm' }];
  await bridge.pushAlert(db, incident.id, to, T0, sender);
  // R2 qualifies later for the same incident: createAlert only appends a reason, and a repeat push is a no-op.
  incidents.createAlert(db, { ...alertInput, reasons: ['R2: abnormal motion then silence'] }, T0 + 10000);
  await bridge.pushAlert(db, incident.id, to, T0 + 10000, sender);
  assert.equal(sender.sent.length, 2);
  assert.match(sender.sent[0].title, /Aina \(demo\)/);
  assert.match(sender.sent[0].body, /not confirmed/);
  assert.match(sender.sent[1].body, /belum disahkan/);
  for (const m of sender.sent) assert.doesNotMatch(m.title + m.body, /102\.2|2\.27|±|accuracy/);
});

test('late "I\'m safe" pushes one correction', async () => {
  const db = fresh();
  const sender = push.memorySender();
  withPhone(db, 'mum');
  const { incident } = incidents.createAlert(db, alertInput, T0);
  const to = [{ personId: 'mum', role: 'contact' }];
  assert.deepEqual(await bridge.pushCorrection(db, incident.id, to, T0, sender), []);
  incidents.recordLateSafe(db, 'trip-1', T0 + 1000);
  await bridge.pushCorrection(db, incident.id, to, T0 + 1000, sender);
  await bridge.pushCorrection(db, incident.id, to, T0 + 2000, sender);
  assert.equal(sender.sent.length, 1);
  assert.match(sender.sent[0].title, /safe/);
});

test('driver activity follows the incident and pushes once per status', async () => {
  const db = fresh();
  const sender = push.memorySender();
  withPhone(db, 'aina');
  const { incident } = incidents.createAlert(db, alertInput, T0);
  const who = { personId: 'aina' };
  const first = await bridge.syncDriver(db, incident.id, who, T0, sender);
  assert.equal(first.item.status, 'notified');
  assert.equal(first.pushed, null); // the driver just sent it; no push about their own action

  incidents.setContactStatus(db, incident.id, 'acknowledged', 'Mum (demo)', T0 + 1000);
  await bridge.syncDriver(db, incident.id, who, T0 + 1000, sender);
  await bridge.syncDriver(db, incident.id, who, T0 + 1500, sender); // no change, no push
  incidents.setContactStatus(db, incident.id, 'checking', 'Mum (demo)', T0 + 2000);
  await bridge.syncDriver(db, incident.id, who, T0 + 2000, sender); // still "seen"

  db.prepare("UPDATE incidents SET coord_status = 'assigned' WHERE id = ?").run(incident.id);
  await bridge.syncDriver(db, incident.id, who, T0 + 3000, sender);
  db.prepare("UPDATE incidents SET coord_status = 'resolved' WHERE id = ?").run(incident.id);
  const last = await bridge.syncDriver(db, incident.id, who, T0 + 4000, sender);

  assert.deepEqual(last.item.history.map(h => h.status), ['notified', 'seen', 'responding', 'closed']);
  assert.deepEqual(sender.sent.map(m => m.data.status), ['seen', 'responding', 'closed']);
  assert.match(sender.sent[0].body, /does not mean help is on the way/);
});

test('a warning reaches each person once and respects the off switch', async () => {
  const db = fresh();
  const sender = push.memorySender();
  withPhone(db, 'a'); withPhone(db, 'b');
  push.setPref(db, 'b', 'warning', false, T0);
  const w = { warningId: 'W1', title: 'Flood warning (demo)', body: 'Demo area' };
  await bridge.pushWarning(db, w, ['a', 'b'], T0, sender);
  await bridge.pushWarning(db, w, ['a', 'b'], T0 + 1, sender);
  assert.deepEqual(sender.sent.map(m => m.token), ['a-phone']);
});
