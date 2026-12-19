'use strict';
// T11 · Responder map routes. Mount in server/src/app.js:
//   app.use(require('../responder/router')({ db, now, demoRoutes: true }));
// Responder routes need a T1 Bearer token of a member of a verified organisation.
// /api/responder/public needs nothing and never returns a name or an exact place of a person.

const path = require('node:path');
const express = require('express');
const { auth } = require('../accounts/router');
const store = require('./store');

function responderRouter({ db, now = () => Date.now(), demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  const { required } = auth(db);
  r.use('/api/responder', express.json());

  r.get('/responder', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'responder.html')));

  r.get('/api/responder/public', wrap((_q, s) => s.json(store.publicMap(db, now()))));

  r.get('/api/responder/map', required, wrap((q, s) => s.json(store.responderMap(db, q.user, { warningId: q.query.warning_id }, now()))));
  r.get('/api/responder/near', required, wrap((q, s) => s.json(store.near(db, q.user, q.query, now()))));
  r.post('/api/responder/places', required, wrap((q, s) => s.status(201).json(store.addPlace(db, q.user, q.body, now()))));
  r.post('/api/responder/places/:id/status', required, wrap((q, s) =>
    s.json(store.setPlaceStatus(db, q.user, q.params.id, (q.body || {}).status, now()))));
  r.post('/api/responder/needs/:id/assign', required, wrap((q, s) => s.json(store.assign(db, q.user, q.params.id, q.body || {}, now()))));
  r.post('/api/responder/needs/:id/release', required, wrap((q, s) =>
    s.json({ assigned: store.setAssignment(db, q.user, q.params.id, 'release', now()) })));
  r.post('/api/responder/needs/:id/done', required, wrap((q, s) => s.json(store.setAssignment(db, q.user, q.params.id, 'done', now()))));

  if (demoRoutes) {
    r.post('/api/demo/responder/seed', wrap((_q, s) => s.json({ places: store.seedDemo(db, now()) })));
  }
  return r;
}

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) {
      if (!e.status) console.error(e);
      s.status(e.status || 500).json({ error: e.status ? e.message : 'Server error', code: e.code || 'server_error' });
    }
  };
}

module.exports = responderRouter;
module.exports.store = store;
