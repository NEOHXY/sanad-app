'use strict';
// T9 · Flood warnings routes. Mount in server/src/app.js:
//   app.use(require('../warnings/router')({ db, now, demoRoutes: true }));
// Sign-in is T1's (server/accounts): Authorization: Bearer <token> from /api/auth/signin.
// Reading warnings never needs sign-in.

const path = require('node:path');
const express = require('express');
const { auth } = require('../accounts/router');
const store = require('./store');

function warningsRouter({ db, now = () => Date.now(), demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  const { required } = auth(db);
  r.use('/api/warnings', express.json());
  r.use('/api/demo/warnings', express.json());

  r.get('/warnings', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'warnings.html')));
  r.use('/warnings-assets/leaflet', express.static(path.dirname(require.resolve('leaflet/dist/leaflet.js'))));

  // T10 uses these two.
  r.get('/api/warnings', wrap((_q, s) => s.json({ advice: store.ADVICE, now: now(), warnings: store.listActive(db, now()) })));
  r.get('/api/warnings/at', wrap((q, s) =>
    s.json({ advice: store.ADVICE, now: now(), warnings: store.activeAt(db, q.query.lat, q.query.lng, now()) })));

  r.get('/api/warnings/:id', wrap((q, s) => s.json(store.get(db, q.params.id, now()))));
  r.post('/api/warnings', required, wrap((q, s) => s.status(201).json(store.publish(db, q.user.id, q.body, now()))));
  r.post('/api/warnings/:id/end', required, wrap((q, s) => s.json(store.end(db, q.user.id, q.params.id, now()))));

  if (demoRoutes) {
    // The page's "Post as demo sender" button. Same publish check, as the fictional verified sender.
    r.post('/api/demo/warnings', wrap((q, s) => {
      const sender = store.demoSender(db, now());
      s.status(201).json(store.publish(db, sender.user_id, { ...(q.body || {}), org_id: sender.org_id }, now()));
    }));
    r.post('/api/demo/warnings/seed', wrap((_q, s) => s.json({ warnings: store.seedDemo(db, now()) })));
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

module.exports = warningsRouter;
module.exports.store = store;
