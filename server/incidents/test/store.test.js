const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const base = {
  tripId: 'trip-1', kind: 'auto', reasons: ['R1: possible impact, no cancellation received'],
  driverName: 'Aina (demo)', contactName: 'Mum (demo)', backupName: 'Ayah (demo)',
  lastFix: { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: T0 - 40000 },
};
function fresh() { const db = new DatabaseSync(':memory:'); store.ensureSchema(db); return db; }

test('alert goes to inbox and mosque queue at the same time, template first', () => {
  const db = fresh();
  const { incident, created } = store.createAlert(db, base, T0);
  assert.equal(created, true);
  const initial = incident.deliveries.filter(d => d.kind === 'initial');
  assert.deepEqual(initial.map(d => d.channel).sort(), ['coordinator_queue', 'inbox']);
  assert.ok(initial.every(d => d.at === T0 && d.language_source === 'template'));
  assert.equal(incident.text.source, 'template');
  assert.match(incident.text.en, /not been confirmed/);
  assert.match(incident.text.bm, /belum disahkan/);
  assert.equal(incident.facts.last_update_myt, '12:59:20 MYT');
  assert.ok(incident.facts.map_link);
  assert.equal(incident.last_fix.age_s, 40);
});

test('no map link without a valid fix', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, { ...base, lastFix: { lat: null, lng: 5 } }, T0);
  assert.equal(incident.facts.map_link, null);
  assert.equal(incident.last_fix, null);
  assert.match(incident.text.en, /No location received/);
});

test('second rule appends reason to the same alert, no second notification', () => {
  const db = fresh();
  store.createAlert(db, base, T0);
  const { incident, created } = store.createAlert(db, { ...base, reasons: ['R2: abnormal motion then silence'] }, T0 + 10000);
  assert.equal(created, false);
  assert.equal(incident.reasons.length, 2);
  assert.equal(incident.deliveries.length, 2);
  assert.equal(store.listIncidents(db, T0).length, 1);
});

test('contact steps go in order and each is saved with who and when', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  assert.throws(() => store.setContactStatus(db, incident.id, 'checking', 'Mum', T0), /order/);
  assert.throws(() => store.setContactStatus(db, incident.id, 'safe', 'Mum', T0), /order/);
  store.setContactStatus(db, incident.id, 'acknowledged', 'Mum', T0 + 1000);
  store.setContactStatus(db, incident.id, 'checking', 'Mum', T0 + 2000);
  store.setContactStatus(db, incident.id, 'mosque_updated', 'Mum', T0 + 3000);
  const inc = store.setContactStatus(db, incident.id, 'safe', 'Mum', T0 + 4000);
  assert.equal(inc.contact.ack_at, T0 + 1000);
  assert.equal(inc.safety_confirmed_by, 'Mum');
  const steps = inc.timeline.filter(e => e.role === 'contact');
  assert.deepEqual(steps.map(e => [e.action, e.actor, e.at]), [
    ['contact_acknowledged', 'Mum', T0 + 1000], ['contact_checking', 'Mum', T0 + 2000],
    ['contact_mosque_updated', 'Mum', T0 + 3000], ['contact_safe', 'Mum', T0 + 4000]]);
  assert.throws(() => store.setContactStatus(db, incident.id, 'assistance_required', 'Mum', T0 + 5000), /Already/);
});

test('acknowledgement is kept apart from safety confirmation', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  const inc = store.setContactStatus(db, incident.id, 'acknowledged', 'Mum', T0);
  assert.equal(inc.contact.ack_at, T0);
  assert.equal(inc.safety_confirmed_by, null);
});

test('backup contact alerted after 300 s without acknowledgement, once', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  assert.equal(store.checkBackupContacts(db, T0 + 299000), 0);
  assert.equal(store.checkBackupContacts(db, T0 + 300000), 1);
  assert.equal(store.checkBackupContacts(db, T0 + 400000), 0);
  const inc = store.getIncident(db, incident.id, T0 + 400000);
  assert.ok(inc.deliveries.find(d => d.recipient === 'Ayah (demo)' && d.kind === 'backup'));
});

test('no backup alert once the default contact acknowledged', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  store.setContactStatus(db, incident.id, 'acknowledged', 'Mum', T0 + 100000);
  assert.equal(store.checkBackupContacts(db, T0 + 600000), 0);
});

test('reconnecting and ending the trip never close the alert', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  store.updateLastFix(db, 'trip-1', { lat: 2.28, lng: 102.25, accuracy_m: 10, captured_at: T0 + 5000 }, T0 + 5000);
  store.recordTripEnded(db, 'trip-1', T0 + 6000);
  const inc = store.getIncident(db, incident.id, T0 + 7000);
  assert.equal(inc.coordinator.status, 'new');
  assert.equal(inc.last_fix.accuracy_m, 10);
  assert.ok(inc.trip_ended_at);
});

test('late "I\'m safe" sends exactly one correction', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  store.recordLateSafe(db, 'trip-1', T0 + 1000);
  store.recordLateSafe(db, 'trip-1', T0 + 2000);
  const inc = store.getIncident(db, incident.id, T0 + 3000);
  assert.equal(inc.deliveries.filter(d => d.kind === 'correction' && d.channel === 'inbox').length, 1);
  assert.equal(store.listIncidents(db, T0).length, 1);
});

test('manual SOS is labelled as requested by driver', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, { ...base, kind: 'manual', reasons: [] }, T0);
  assert.equal(incident.label, 'driver_requested');
  assert.deepEqual(incident.reasons, ['Help requested by driver']);
  assert.match(incident.text.en, /asked for help/);
});

test('AI text updates the same entry without a new delivery', () => {
  const db = fresh();
  const { incident } = store.createAlert(db, base, T0);
  store.setAiText(db, incident.id, 'EN ai', 'BM ai', T0 + 3000);
  const inc = store.getIncident(db, incident.id, T0 + 3000);
  assert.equal(inc.text.source, 'ai');
  assert.equal(inc.deliveries.length, 2);
});
