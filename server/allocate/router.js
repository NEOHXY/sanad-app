// T12 · Allocate routes, plus the Give list and share card that a posted shortage feeds.
// Mount in the S1/T0 server:
//   app.use(require('./allocate/router')({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));

const path = require('path');
const express = require('express');
const store = require('./store');
const { DEMO_ORGS, actingOrg } = require('./orgs');

module.exports = function allocateRouter({ db, now = () => Date.now(), simulated = () => false, demoRoutes = false, orgOf = actingOrg }) {
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());
  const meta = () => ({ now: now(), simulated: !!simulated() });

  r.get('/allocate', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'allocate.html')));
  r.get('/give', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'give.html')));
  r.use('/allocate-assets', express.static(path.join(__dirname, 'public')));

  // NGO mode. T1 will take the organisation from the session; today it is the "org" query or body field.
  r.get('/api/allocate/orgs', (_q, s) => s.json({ orgs: DEMO_ORGS.map(o => o.name) }));

  r.get('/api/allocate', wrap((q, s) => {
    const org = orgOf({ org: q.query.org });
    const t = now();
    s.json({
      ...meta(), org: org.name,
      centres: store.listCentres(db),
      needs: store.listNeeds(db, t).sort(store.compareNeeds),
      plan: store.suggestPlan(db, t, org.name),
      programs: store.listPrograms(db).filter(p => p.org === org.name),
    });
  }));

  r.post('/api/allocate/needs/:id/allocate', wrap((q, s) => {
    const org = orgOf(q.body);
    const need = store.allocate(db, q.params.id, { org: org.name, actor: q.body.actor, lines: q.body.lines }, now());
    s.json({ ...meta(), need, centres: store.listCentres(db) });
  }));

  r.post('/api/allocate/centres/:id/stock', wrap((q, s) => {
    orgOf(q.body);
    store.setStock(db, q.params.id, q.body.item, q.body.qty, now());
    s.json({ ...meta(), centres: store.listCentres(db) });
  }));

  r.post('/api/allocate/shortages', wrap((q, s) => {
    const org = orgOf(q.body);
    const out = store.postShortage(db, { ...q.body, org: org.name }, now());
    s.status(out.created ? 201 : 200).json({ ...meta(), ...out });
  }));

  // Give (T14 reads the same rows). Public: no names, no exact places.
  r.get('/api/give/programs', (_q, s) => s.json({ ...meta(), programs: store.listPrograms(db) }));
  r.get('/api/give/programs/:id', wrap((q, s) => {
    const p = store.getProgram(db, q.params.id);
    if (!p) throw store.httpError(404, 'Not found');
    s.json({ ...meta(), program: p });
  }));
  // Share card stub for T16: numbers read from the server at the moment it is opened.
  r.get('/share/:id', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'share.html')));

  if (demoRoutes) {
    r.post('/api/demo/allocate/seed', (_q, s) => { store.seedDemo(db, now()); s.json({ ok: true }); });
    r.post('/api/demo/allocate/checkin', wrap((q, s) => {
      s.json({ id: store.addNeed(db, q.body || {}, now()) });
    }));
  }
  return r;
};

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); }
  };
}
