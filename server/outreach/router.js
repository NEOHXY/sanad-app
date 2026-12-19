// T6 routes. Mount in the S1 server with one line:
//   app.use(require('../outreach/router')({ db, now }));
//
// It also mounts the T18 Activity/push routes (device tokens, off switches, Activity list),
// because a phone must register its token before an alert can reach it with the app closed.
// Pass withActivity: false if server/activity/router is mounted on its own.
//
// No push service is chosen yet (docs/roles-and-flows.md, "Open questions"). Until it is, the
// default sender is T18's memorySender: it records what a phone WOULD get, and nothing leaves the
// machine. Every reply that used it says demo_sender: true.
//
// Until T1 (accounts), the acting person is named in the request. Demo only.

const path = require('path');
const express = require('express');
const store = require('./store');
const push = require('../activity/push');
const activityRouter = require('../activity/router');

const DEMO_RECIPIENTS = [
  { personId: 'contact-demo', role: 'contact', lang: 'en' },
  { personId: 'mosque-demo', role: 'mosque', lang: 'en' },
];
const DEMO_DRIVER = { personId: 'driver-demo', lang: 'en' };

module.exports = function outreachRouter({ db, now = () => Date.now(), sender = null, withActivity = true }) {
  const demoSender = !sender;
  const send = sender || push.memorySender();
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());

  if (withActivity) r.use(activityRouter({ db, sender: send, now, demoRoutes: true }));

  r.get('/outreach', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'outreach.html')));

  // Push the alert to the contact and mosque team. Body: { recipients?, driver? }; demo people if left out.
  r.post('/api/outreach/incidents/:id/alert', wrapAsync(async (q, s) => {
    const body = q.body || {};
    const recipients = Array.isArray(body.recipients) && body.recipients.length ? body.recipients.map(cleanRecipient) : DEMO_RECIPIENTS;
    const driver = body.driver && body.driver.personId ? { personId: String(body.driver.personId), lang: body.driver.lang } : DEMO_DRIVER;
    const out = await store.alertOutside(db, q.params.id, { recipients, driver }, now(), send);
    s.json({ ...out, demo_sender: demoSender });
  }));

  r.get('/api/outreach/incidents/:id/status', wrap((q, s) => {
    s.json(store.helpStatus(db, q.params.id, q.query.lang));
  }));

  r.get('/api/outreach/incidents/:id/call-999', wrap((q, s) => {
    s.json(store.call999Card(db, q.params.id, now(), { lang: q.query.lang, actor: q.query.as || 'Contact' }));
  }));

  r.get('/api/outreach/incidents/:id/calls', wrap((q, s) => s.json({ calls: store.callLog(db, q.params.id) })));

  r.post('/api/outreach/incidents/:id/calls', wrap((q, s) => {
    const b = q.body || {};
    s.json({ calls: store.logCall(db, q.params.id, { actor: b.actor, result: b.result, note: b.note }, now()) });
  }));

  // What the demo sender "delivered" to phones. Empty when a real sender is plugged in.
  r.get('/api/demo/outreach/push-sent', (_q, s) => s.json({ demo_sender: demoSender, sent: demoSender ? send.sent : [] }));

  return r;
};

function cleanRecipient(x) {
  const role = x && x.role === 'mosque' ? 'mosque' : 'contact';
  return { personId: String((x && x.personId) || '').slice(0, 80), role, lang: x && x.lang === 'bm' ? 'bm' : 'en' };
}

function wrap(fn) {
  return (q, s) => { try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); } };
}
function wrapAsync(fn) {
  return (q, s) => { fn(q, s).catch(e => s.status(e.status || 500).json({ error: e.message })); };
}
