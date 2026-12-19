// Express routes for T24: request aid (UI 2.5), NGO review (2.6), aid status (2.7).
// Mount in the S1 server:
//   app.use(require('./aid/router')({ db, now: () => clock.now(), auth: t1Auth }));
// Until T1 lands, `auth` defaults to ./auth-stub (fictional demo people).

const path = require('path');
const express = require('express');
const store = require('./store');
const stub = require('./auth-stub');

module.exports = function aidRouter({ db, now = () => Date.now(), auth = stub, demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());

  const wrap = fn => (q, s) => {
    try { fn(q, s, auth.identify(q)); } catch (e) {
      s.status(e.status || 500).json({ error: e.status ? e.message : 'Server error' });
      if (!e.status) console.error(e);
    }
  };

  // Pages
  r.get('/aid', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'request.html')));
  r.get('/aid/review', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'review.html')));
  r.use('/aid-assets', express.static(path.join(__dirname, 'public')));

  r.get('/api/aid/me', wrap((_q, s, user) => {
    s.json({ user, can_review: store.canReview(user), categories: store.CATEGORIES, checks: store.CHECKS });
  }));

  // The person (UI 2.5, 2.7)
  r.post('/api/aid/requests', wrap((q, s, user) => {
    s.status(201).json({ request: store.createRequest(db, user, q.body || {}, now()) });
  }));
  r.get('/api/aid/requests', wrap((_q, s, user) => {
    s.json({ now: now(), requests: store.listForRequester(db, user) });
  }));
  r.get('/api/aid/requests/:id', wrap((q, s, user) => {
    s.json({ now: now(), request: store.getForRequester(db, user, q.params.id) });
  }));
  r.post('/api/aid/requests/:id/info', wrap((q, s, user) => {
    s.json({ request: store.addInfo(db, user, q.params.id, q.body || {}, now()) });
  }));

  // Verified NGO (UI 2.6)
  r.get('/api/aid/review', wrap((_q, s, user) => {
    s.json({ now: now(), requests: store.listForReviewer(db, user) });
  }));
  r.get('/api/aid/review/:id', wrap((q, s, user) => {
    s.json({ now: now(), request: store.getForReviewer(db, user, q.params.id) });
  }));
  const b = q => q.body || {};
  r.post('/api/aid/review/:id/start', wrap((q, s, u) => s.json({ request: store.startReview(db, u, q.params.id, now()) })));
  r.post('/api/aid/review/:id/save', wrap((q, s, u) => s.json({ request: store.saveReview(db, u, q.params.id, b(q), now()) })));
  r.post('/api/aid/review/:id/more-info', wrap((q, s, u) => s.json({ request: store.askMoreInfo(db, u, q.params.id, b(q).message, now()) })));
  r.post('/api/aid/review/:id/approve', wrap((q, s, u) => s.json({ request: store.approve(db, u, q.params.id, b(q).note, now()) })));
  r.post('/api/aid/review/:id/reject', wrap((q, s, u) => s.json({ request: store.reject(db, u, q.params.id, b(q).reason, now()) })));
  r.post('/api/aid/review/:id/delivered', wrap((q, s, u) => s.json({ request: store.markDelivered(db, u, q.params.id, b(q).note, now()) })));

  // Demo only: list the fictional people from the T1 stub so the pages can switch between them.
  if (demoRoutes && auth === stub) {
    r.get('/api/aid/demo/users', (_q, s) => s.json({ users: Object.values(stub.USERS) }));
  }

  return r;
};
