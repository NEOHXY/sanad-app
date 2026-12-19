// T18 routes. Mount next to the incidents routers:
//   app.use(require('./activity/router')({ db, sender, now: () => clock.now() }));
//
// Until T1 (accounts) lands, the person is named in the URL. That is for the demo only:
// anyone who knows the ID can read that list. Put these behind sign-in before real use.

const path = require('path');
const express = require('express');
const push = require('./push');
const activity = require('./store');

module.exports = function activityRouter({ db, sender = null, now = () => Date.now(), demoRoutes = false }) {
  activity.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());

  r.get('/activity', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'activity.html')));

  r.get('/api/activity/:person', wrap((q, s) => {
    s.json({ now: now(), items: activity.list(db, q.params.person, { kind: q.query.kind || undefined }) });
  }));

  r.get('/api/push/:person/prefs', (q, s) => s.json({ prefs: push.getPrefs(db, q.params.person) }));

  r.put('/api/push/:person/prefs', wrap((q, s) => {
    s.json({ prefs: push.setPref(db, q.params.person, q.body.kind, q.body.enabled, now()) });
  }));

  r.post('/api/push/:person/devices', wrap((q, s) => {
    push.registerDevice(db, { personId: q.params.person, token: q.body.token, platform: q.body.platform }, now());
    s.status(204).end();
  }));

  r.delete('/api/push/devices/:token', wrap((q, s) => { push.removeDevice(db, q.params.token); s.status(204).end(); }));

  r.get('/api/push/:person/events', (q, s) => s.json({ events: push.listEvents(db, q.params.person) }));

  if (demoRoutes) {
    // Fictional items so the Activity tab has something to show.
    r.post('/api/demo/activity/:person', wrapAsync(async (q, s) => {
      const p = q.params.person;
      const t = now();
      const seed = [
        { kind: 'gave', refType: 'pledge', refId: 'PLG-DEMO-1', title: '10 kg rice · Banjir Melaka (demo)', status: 'pledged' },
        { kind: 'joined', refType: 'program', refId: 'PRG-DEMO-1', title: 'Relief centre packing (demo)', status: 'pending' },
        { kind: 'sent', refType: 'checkin', refId: 'CHK-DEMO-1', title: 'Flood check-in (demo)', status: 'sent' },
      ];
      for (const [i, it] of seed.entries()) activity.upsert(db, { personId: p, ...it }, t - (seed.length - i) * 60000);
      s.json({ items: activity.list(db, p) });
    }));

    // Move a demo item on, to show a status push.
    r.post('/api/demo/activity/:person/advance', wrapAsync(async (q, s) => {
      const p = q.params.person;
      const next = { pledged: 'received', received: 'given', pending: 'approved', sent: 'seen' };
      const out = [];
      for (const it of activity.list(db, p)) {
        if (!next[it.status] || it.ref_type === 'incident') continue;
        out.push(await activity.track(db, {
          personId: p, kind: it.kind, refType: it.ref_type, refId: it.ref_id, title: it.title, status: next[it.status],
        }, now(), sender, st => ({ title: it.title, body: 'Status: ' + st })));
      }
      s.json({ updated: out.length, items: activity.list(db, p) });
    }));
  }

  return r;
};

function wrap(fn) {
  return (q, s) => { try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); } };
}
function wrapAsync(fn) {
  return (q, s) => { fn(q, s).catch(e => s.status(e.status || 500).json({ error: e.message })); };
}
