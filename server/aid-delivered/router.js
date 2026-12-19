// T13 · Aid delivered: Express routes.
// Mount in the main server:
//   app.use(require('./aid-delivered/router')({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));

const path = require('path');
const express = require('express');
const store = require('./store');

module.exports = function aidRouter({ db, now = () => Date.now(), simulated = () => false, noHelpS = store.NO_HELP_S, demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());
  const meta = () => ({ now: now(), simulated: !!simulated() });

  // Pages: NGO and helper list, and the person's own case.
  r.get('/aid/cases', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'ngo.html')));
  r.get('/aid/case/:id', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'person.html')));
  r.use('/aid-delivered-assets', express.static(path.join(__dirname, 'public')));

  // NGO / helper
  r.get('/api/aid/cases', (_q, s) => s.json({ ...meta(), cases: store.listCases(db, now()) }));
  r.get('/api/aid/waiting', (q, s) => {
    const h = Number(q.query.hours);
    const secs = Number.isFinite(h) && h >= 0 ? Math.round(h * 3600) : noHelpS;
    s.json({ ...meta(), no_help_s: secs, areas: store.waitingAreas(db, now(), secs) });
  });
  r.post('/api/aid/cases/:id/delivered', wrap((q, s) => {
    s.json({ ...meta(), case: store.markDelivered(db, q.params.id, q.body.actor, now()) });
  }));
  r.post('/api/aid/cases/:id/close', wrap((q, s) => {
    s.json({ ...meta(), case: store.closeByNgo(db, q.params.id, q.body.actor, q.body.reason, now()) });
  }));
  // T12 hook over HTTP. T12's allocate screen calls this (or store.allocateCase directly).
  r.post('/api/aid/cases/:id/allocate', wrap((q, s) => {
    s.json({ ...meta(), case: store.allocateCase(db, q.params.id, q.body, now()) });
  }));

  // The person
  r.get('/api/aid/cases/:id', wrap((q, s) => {
    const c = store.getCase(db, q.params.id, now());
    if (!c) throw store.httpError(404, 'Not found');
    s.json({ ...meta(), case: c });
  }));
  r.post('/api/aid/cases/:id/received', wrap((q, s) => {
    s.json({ ...meta(), case: store.markReceived(db, q.params.id, q.body.actor, q.body.code, now()) });
  }));
  r.post('/api/aid/cases/:id/not-received', wrap((q, s) => {
    s.json({ ...meta(), case: store.markNotReceived(db, q.params.id, q.body.actor, q.body.note, now()) });
  }));

  // Demo only: fictional cases until T10 / T12 feed real ones.
  if (demoRoutes) {
    r.post('/api/demo/aid/cases', wrap((q, s) => {
      const b = q.body || {};
      const t = now() - (Number(b.waitingHours) > 0 ? Number(b.waitingHours) * 3600 * 1000 : 0);
      const { case: c } = store.openCase(db, {
        area: b.area || 'Kampung Demo, Melaka (demo)',
        person: b.person || 'Puan Siti (demo)',
        household: b.household || 4,
        items: b.items || [{ item: 'Rice 5 kg', qty: 1 }, { item: 'Hygiene kit', qty: 2 }],
      }, t);
      let out = c;
      if (b.allocate) out = store.allocateCase(db, c.id, { ngo: 'Masjid Demo relief team', helper: 'Brother Imran (demo)' }, now());
      s.json({ ...meta(), case: out });
    }));
  }
  return r;
};

function wrap(fn) {
  return (q, s) => {
    try { q.body = q.body || {}; fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); }
  };
}
