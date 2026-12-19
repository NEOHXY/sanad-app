// Express routes for the Contact Inbox (S5) and Coordinator View (S6).
// Mount in the S1 server:
//   const incidents = require('./incidents/router');
//   app.use(incidents({ db, now: () => demoClock.now(), simulated: () => demoClock.isSimulated() }));

const path = require('path');
const express = require('express');
const store = require('./store');

module.exports = function incidentsRouter({ db, now = () => Date.now(), simulated = () => false, demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());

  const meta = () => ({ now: now(), simulated: !!simulated() });

  // Pages
  r.get('/inbox', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'inbox.html')));
  r.use('/incidents-assets', express.static(path.join(__dirname, 'public')));
  r.use('/incidents-assets/leaflet', express.static(path.dirname(require.resolve('leaflet/dist/leaflet.js'))));

  // Contact Inbox: full fact set for the trip's contact.
  r.get('/api/inbox/incidents', (_q, s) => {
    s.json({ ...meta(), incidents: store.listIncidents(db, now()) });
  });

  r.post('/api/inbox/incidents/:id/status', wrap((q, s) => {
    const inc = store.setContactStatus(db, q.params.id, q.body.status, clean(q.body.actor) || 'Contact', now());
    s.json({ ...meta(), incident: inc });
  }));


  // Demo only: make a fictional alert without the worker, for testing the two views.
  if (demoRoutes) {
    r.post('/api/demo/incidents', wrap((q, s) => {
      const t = now();
      const b = q.body || {};
      const { incident } = store.createAlert(db, {
        tripId: b.tripId || 'demo-trip-' + t,
        kind: b.kind === 'manual' ? 'manual' : 'auto',
        reasons: b.reasons || (b.kind === 'manual' ? ['Help requested by driver'] : ['R1: possible impact, no cancellation received']),
        driverName: 'Aina (demo)',
        contactName: 'Mum (demo)',
        backupName: 'Ayah (demo)',
        lastFix: { lat: 2.2741, lng: 102.2486, accuracy_m: 35, captured_at: t - 40000 },
      }, t);
      s.json({ ...meta(), incident });
    }));
    r.post('/api/demo/tick', (_q, s) => {
      s.json({ ...meta(), backup_notified: store.checkBackupContacts(db, now()) });
    });
  }

  return r;
};

function clean(s) { return typeof s === 'string' ? s.trim().slice(0, 100) : ''; }

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); }
  };
}
