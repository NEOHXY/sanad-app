'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const express = require('express');
const incidents = require('../../incidents/store');
const push = require('../../activity/push');
const store = require('../store');
const outreachRouter = require('../router');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const PEOPLE = [
  { personId: 'aina', role: 'contact' },
  { personId: 'kamal', role: 'mosque' },
];

function fresh() {
  const db = new DatabaseSync(':memory:');
  store.ensureSchema(db);
  return db;
}
function alert(db, kind = 'auto') {
  return incidents.createAlert(db, {
    tripId: 'trip-' + Math.random().toString(36).slice(2), kind,
    reasons: ['No signal for 4 min after a hard stop'],
    driverName: 'Mak Siti (demo)', contactName: 'Aina (demo)',
    lastFix: { lat: 2.1896, lng: 102.2501, accuracy_m: 35, captured_at: T0 - 120000, address: 'Jalan Demo, Melaka (demo)' },
  }, T0).incident;
}
function phones(db) {
  for (const p of PEOPLE) push.registerDevice(db, { personId: p.personId, token: p.personId + '-phone' }, T0);
}

// Done when: an alert reaches a phone with the app closed.
// A push goes to the phone's token through the sender, not to an open app; the app is not involved.
test('alert reaches the contact and mosque phones as a push, recorded in deliveries and timeline', async () => {
  const db = fresh();
  phones(db);
  const inc = alert(db);
  const sender = push.memorySender();
  const out = await store.alertOutside(db, inc.id, { recipients: PEOPLE }, T0 + 1000, sender);
  assert.deepEqual(out.recipients.map(r => r.result), ['sent', 'sent']);
  assert.deepEqual(sender.sent.map(m => m.token).sort(), ['aina-phone', 'kamal-phone']);
  assert.ok(sender.sent.every(m => m.data.incident_id === inc.id && m.data.kind === 'alert'));
  // Lock-screen safe: no coordinates in the push text.
  assert.ok(sender.sent.every(m => !/2\.18|102\.25/.test(m.title + m.body)));

  const full = incidents.getIncident(db, inc.id, T0 + 1000);
  const pushRows = full.deliveries.filter(d => d.channel === 'push');
  assert.deepEqual(pushRows.map(d => [d.recipient, d.result]), [['contact:aina', 'sent'], ['mosque:kamal', 'sent']]);
  assert.ok(full.timeline.some(t => t.action === 'push_alert'));
});

test('sending again notifies nobody twice and adds no delivery rows', async () => {
  const db = fresh();
  phones(db);
  const inc = alert(db);
  const sender = push.memorySender();
  await store.alertOutside(db, inc.id, { recipients: PEOPLE }, T0, sender);
  const again = await store.alertOutside(db, inc.id, { recipients: PEOPLE }, T0 + 5000, sender);
  assert.deepEqual(again.recipients.map(r => r.result), ['duplicate', 'duplicate']);
  assert.equal(sender.sent.length, 2);
  assert.equal(incidents.getIncident(db, inc.id, T0).deliveries.filter(d => d.channel === 'push').length, 2);
});

test('honest results: no phone, a failed phone and an off switch are never recorded as sent', async () => {
  const db = fresh();
  push.registerDevice(db, { personId: 'aina', token: 'bad-phone' }, T0);
  push.setPref(db, 'kamal', 'alert', false, T0);
  const inc = alert(db);
  const sender = push.memorySender({ failTokens: ['bad-phone'] });
  const out = await store.alertOutside(db, inc.id, {
    recipients: [...PEOPLE, { personId: 'nobody', role: 'contact' }],
  }, T0, sender);
  assert.deepEqual(out.recipients.map(r => r.result), ['failed', 'off', 'no_device']);
  assert.equal(sender.sent.length, 0);
  const rows = incidents.getIncident(db, inc.id, T0).deliveries.filter(d => d.channel === 'push');
  assert.ok(rows.every(d => d.result !== 'sent'));
});

test('help status goes sent → received → notified → responding, with "not yet" until a volunteer is sent', async () => {
  const db = fresh();
  phones(db);
  const inc = alert(db);
  let st = store.helpStatus(db, inc.id);
  assert.deepEqual(st.steps.map(s => s.done), [true, true, false, false]);
  assert.equal(st.note, 'This does not mean help is on the way yet.');

  await store.alertOutside(db, inc.id, { recipients: PEOPLE }, T0, push.memorySender());
  st = store.helpStatus(db, inc.id);
  assert.deepEqual(st.steps.map(s => s.done), [true, true, true, false]);
  assert.equal(st.note, 'This does not mean help is on the way yet.');

  db.prepare(`UPDATE incidents SET coord_status = 'assigned', volunteer = 'Imran (demo)' WHERE id = ?`).run(inc.id);
  st = store.helpStatus(db, inc.id);
  assert.equal(st.current, 'responding');
  assert.equal(st.note, null);
  assert.equal(store.helpStatus(db, inc.id, 'bm').steps[3].label, 'Ada yang sedang membantu');
});

test('999 card: facts for the person to read, never "confirmed crash", and only a tel: link', () => {
  const db = fresh();
  const inc = alert(db);
  const card = store.call999Card(db, inc.id, T0 + 60000, { actor: 'Aina (demo)' });
  const text = card.lines.join(' ');
  assert.match(text, /A crash has NOT been confirmed/);
  assert.match(text, /No signal for 4 min after a hard stop/);
  assert.match(text, /about 35 metres/);
  assert.match(text, /3 minutes ago/);                      // fix taken 2 min before T0, card at T0 + 1 min
  assert.match(text, /2\.1896, 102\.2501/);
  assert.match(text, /not a confirmed crash site/);
  assert.doesNotMatch(text.replace(/NOT been confirmed|not a confirmed crash site/g, ''), /confirmed crash/i);
  assert.equal(card.facts.confirmed_crash, false);
  assert.equal(card.tel, 'tel:999');
  assert.match(card.you_call, /does not call 999/);

  const manual = store.call999Card(db, alert(db, 'manual').id, T0, { lang: 'bm' });
  assert.match(manual.lines.join(' '), /meminta bantuan/);

  // Opening the card twice writes one timeline line, and nothing is delivered anywhere.
  store.call999Card(db, inc.id, T0 + 90000);
  const full = incidents.getIncident(db, inc.id, T0);
  assert.equal(full.timeline.filter(t => t.action === 'call_999_card_opened').length, 1);
  assert.ok(full.deliveries.every(d => !/999/.test(d.recipient) && d.channel !== 'call'));
});

test('no code path dials or sends to 999', async () => {
  // 1) The outreach code has no way to place calls or reach the network itself.
  const dir = path.join(__dirname, '..');
  for (const f of ['store.js', 'router.js', 'public/outreach.html']) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(src, /child_process|require\(['"](node:)?(http|https|net|dgram)['"]\)|twilio|sms/i, f);
    // The only 999 in code is the tel: link and the words of the script.
    // (Comments and names like call999Card / call-999 / call_999_card_opened are not numbers.)
    const code999 = src.split('\n')
      .filter(l => !/^\s*(\/\/|\*|\/\*\*)/.test(l))
      .map(l => l.replace(/call999\w*|call-999|call_999\w*|tel:999|Call 999|Hubungi 999|call 999|menghubungi 999|status and 999|999px/g, ''))
      .filter(l => /999/.test(l));
    assert.deepEqual(code999, [], f);
  }
  // The page never navigates to the tel: link by itself (no location/open/click on it).
  const html = fs.readFileSync(path.join(dir, 'public/outreach.html'), 'utf8');
  assert.doesNotMatch(html, /location\.(href|assign|replace)\s*=|window\.open|\.click\(\)/);

  // 2) Running every route sends nothing to 999.
  const db = fresh();
  phones(db);
  const inc = alert(db);
  const sender = push.memorySender();
  const app = express().use(outreachRouter({ db, now: () => T0, sender }));
  const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    assert.equal((await post(`/api/outreach/incidents/${inc.id}/alert`, { recipients: PEOPLE })).status, 200);
    assert.equal((await fetch(`${base}/api/outreach/incidents/${inc.id}/call-999`)).status, 200);
    assert.equal((await fetch(`${base}/api/outreach/incidents/${inc.id}/status`)).status, 200);
    assert.equal((await post(`/api/outreach/incidents/${inc.id}/calls`, { actor: 'Aina (demo)', result: 'no_answer' })).status, 200);
  } finally { server.close(); }
  assert.ok(sender.sent.length > 0);
  assert.ok(sender.sent.every(m => !/999/.test(JSON.stringify(m))));
  const tokens = db.prepare('SELECT token FROM push_devices').all().map(r => r.token);
  assert.ok(tokens.every(t => !/999/.test(t)));
});

test('family call log: tries are on the timeline; bad result is 400; closed case is 409', () => {
  const db = fresh();
  const inc = alert(db);
  store.logCall(db, inc.id, { actor: 'Aina (demo)', result: 'no_answer' }, T0);
  const calls = store.logCall(db, inc.id, { actor: 'Aina (demo)', result: 'answered', note: 'She is at home' }, T0 + 60000);
  assert.deepEqual(calls.map(c => c.detail), ['no_answer', 'answered: She is at home']);
  assert.throws(() => store.logCall(db, inc.id, { result: 'dialled_999' }, T0), e => e.status === 400);
  db.prepare(`UPDATE incidents SET coord_status = 'resolved' WHERE id = ?`).run(inc.id);
  assert.throws(() => store.logCall(db, inc.id, { result: 'answered' }, T0), e => e.status === 409);
});

test('router: phone registers through the T18 routes, then the alert reaches it; demo sender is labelled', async () => {
  const db = fresh();
  const inc = alert(db);
  const app = express().use(outreachRouter({ db, now: () => T0 }));
  const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) });
  try {
    assert.equal((await post('/api/push/contact-demo/devices', { token: 'demo-phone-1' })).status, 204);
    const out = await (await post(`/api/outreach/incidents/${inc.id}/alert`)).json();
    assert.equal(out.demo_sender, true);
    assert.equal(out.recipients.find(r => r.personId === 'contact-demo').result, 'sent');
    assert.equal(out.recipients.find(r => r.personId === 'mosque-demo').result, 'no_device');
    const sent = await (await fetch(`${base}/api/demo/outreach/push-sent`)).json();
    assert.deepEqual(sent.sent.map(m => m.token), ['demo-phone-1']);
    assert.equal((await fetch(`${base}/api/outreach/incidents/NOPE/status`)).status, 404);
    assert.equal((await fetch(`${base}/outreach`)).status, 200);
  } finally { server.close(); }
});
