// T21 · Official centres and safe routes. Routes and a plain web view.
// Mount in the S1/T0 server:
//   app.use(require('./saferoute/router')({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));

const path = require('path');
const express = require('express');
const store = require('./store');
const { planRoute } = require('./route');
const { buildTown } = require('./town');
const { DEMO_ORGS, actingOrg } = require('./orgs');

// Shown with every route and on every map. Not optional.
const ADVICE = {
  en: 'Advice only. Follow the authorities.',
  bm: 'Nasihat sahaja. Ikut arahan pihak berkuasa.',
};

module.exports = function safeRouteRouter({ db, now = () => Date.now(), simulated = () => false, demoRoutes = false, orgOf = actingOrg }) {
  store.ensureSchema(db);
  const town = buildTown();
  const r = express.Router();
  r.use(express.json());
  const meta = () => ({ now: now(), simulated: !!simulated(), advice: ADVICE });

  r.get('/saferoute', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'saferoute.html')));
  r.use('/saferoute-assets', express.static(path.join(__dirname, 'public')));

  r.get('/api/saferoute/orgs', (_q, s) => s.json({ orgs: DEMO_ORGS }));

  r.get('/api/saferoute/map', (_q, s) => {
    const t = now();
    s.json({
      ...meta(), town,
      centres: store.listCentres(db, town),
      hazards: store.listHazards(db, t),
      sources: store.listSources(db),
      data_as_of: store.dataAsOf(db),
    });
  });

  // The start point is used for this answer only and never stored.
  r.get('/api/saferoute/route', wrap((q, s) => {
    const x = Number(q.query.x), y = Number(q.query.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > town.width || y > town.height) {
      throw store.httpError(400, 'Start must be inside the map');
    }
    const t = now();
    const out = planRoute(town, {
      start: { x, y },
      centres: store.listCentres(db, town),
      hazards: store.listHazards(db, t),
      to: typeof q.query.to === 'string' ? q.query.to : '',
    });
    s.json({ ...meta(), ...out, data_as_of: store.dataAsOf(db) });
  }));

  r.post('/api/saferoute/hazards', wrap((q, s) => {
    s.status(201).json({ ...meta(), hazard: store.reportHazard(db, q.body || {}, orgOf(q.body), now(), town) });
  }));
  r.post('/api/saferoute/hazards/:id/confirm', wrap((q, s) => {
    s.json({ ...meta(), hazard: store.confirmHazard(db, q.params.id, orgOf(q.body), now()) });
  }));
  r.post('/api/saferoute/hazards/:id/clear', wrap((q, s) => {
    s.json({ ...meta(), hazard: store.clearHazard(db, q.params.id, orgOf(q.body), now()) });
  }));
  r.post('/api/saferoute/centres/:id/status', wrap((q, s) => {
    s.json({ ...meta(), centre: store.setCentreStatus(db, q.params.id, q.body?.status, orgOf(q.body), now(), town) });
  }));
  r.post('/api/saferoute/official/centres', wrap((q, s) => {
    const b = q.body || {};
    s.json({ ...meta(), centres: store.postOfficialCentres(db, { centres: b.centres, sourceName: b.source_name, sourceUrl: b.source_url }, orgOf(b), now(), town) });
  }));

  if (demoRoutes) {
    r.post('/api/demo/saferoute/reset', (_q, s) => {
      db.exec('DELETE FROM sr_centres; DELETE FROM sr_hazards; DELETE FROM sr_sources; DELETE FROM sr_events;');
      store.seedDemo(db, now());
      s.json({ ok: true });
    });
  }
  return r;
};

module.exports.ADVICE = ADVICE;

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); }
  };
}
