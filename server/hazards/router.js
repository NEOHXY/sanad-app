'use strict';
// T23 · Hazard reports: routes and the /hazards page.
// Mount: app.use(require('../hazards/router')({ db, now, simulated }));
// Sign-in comes from T1 (server/accounts): send Authorization: Bearer <token>.
// The T1 accounts router must be mounted for /api/auth/signin to exist.

const path = require('node:path');
const express = require('express');
const store = require('./store');
const { buildTown } = require('../saferoute/town');
const { auth } = require('../accounts/router');

module.exports = function hazardsRouter({ db, now = () => Date.now(), simulated = () => false, seed = true }) {
  store.ensureSchema(db);
  if (seed) store.seedDemo(db, now());
  const town = buildTown();
  const { optional, required } = auth(db);
  const r = express.Router();
  r.use('/api/hazards', express.json());
  const meta = () => ({ now: now(), simulated: !!simulated() });

  r.get('/hazards', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'hazards.html')));
  r.use('/hazards-assets/leaflet', express.static(path.dirname(require.resolve('leaflet/dist/leaflet.js'))));
  r.use('/hazards-assets', express.static(path.join(__dirname, 'public')));

  r.get('/api/hazards', optional, (_q, s) => s.json({ ...meta(), town, types: store.TYPES, hazards: store.list(db, now()) }));

  r.post('/api/hazards', required, wrap((q, s) => {
    const out = store.report(db, q.user, q.body || {}, now(), town);
    s.status(out.merged ? 200 : 201).json({ ...meta(), ...out });
  }));
  r.post('/api/hazards/:id/confirm', required, wrap((q, s) =>
    s.json({ ...meta(), hazard: store.confirm(db, q.user, q.params.id, (q.body || {}).org_id, now()) })));
  r.post('/api/hazards/:id/clear', required, wrap((q, s) =>
    s.json({ ...meta(), hazard: store.clear(db, q.user, q.params.id, (q.body || {}).org_id, now()) })));

  return r;
};

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) {
      if (!e.status) console.error(e);
      s.status(e.status || 500).json({ error: e.status ? e.message : 'Server error', code: e.code || 'server_error' });
    }
  };
}
