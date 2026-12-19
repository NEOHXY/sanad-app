// T1 · Express routes for accounts, roles and organisations.
// Mount in the S1/T0 server:
//   const accounts = require('./accounts/router');
//   app.use(accounts({ db, now: () => clock.now() }));
// Then guard other routes with accounts.auth(db).optional / .required.
// SOS and check-in routes must use .optional (or nothing): they never wait for sign-in.

const path = require('path');
const express = require('express');
const store = require('./store');

function bearer(q) {
  const h = q.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/** Middleware for any router. optional never refuses; required sends 401 when signed out. */
function auth(db) {
  const optional = (q, _s, next) => { q.user = store.userFromToken(db, bearer(q)); next(); };
  const required = (q, s, next) => {
    q.user = store.userFromToken(db, bearer(q));
    if (!q.user) return s.status(401).json({ error: 'Sign in first', code: 'signed_out' });
    next();
  };
  return { optional, required };
}

function accountsRouter({ db, now = () => Date.now(), demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  const { optional, required } = auth(db);
  r.use('/api/auth', express.json());
  r.use('/api/me', express.json());
  r.use('/api/orgs', express.json());
  r.use('/api/invites', express.json());
  r.use('/api/review', express.json());
  r.use('/api/demo/reviewer', express.json());

  // Pages
  r.get('/review', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'review.html')));

  // Sign-in (demo: name + phone, no SMS code yet).
  r.post('/api/auth/signin', wrap((q, s) => s.json(store.signIn(db, q.body || {}, now()))));
  r.post('/api/auth/signout', (q, s) => { store.signOut(db, bearer(q)); s.json({ ok: true }); });

  r.get('/api/me', required, wrap((q, s) => s.json(store.me(db, q.user.id))));

  // Organisations
  r.post('/api/orgs', required, wrap((q, s) => s.status(201).json(store.createOrg(db, q.user.id, q.body || {}, now()))));
  r.get('/api/orgs/:id', optional, wrap((q, s) => s.json(store.getOrg(db, q.params.id, q.user && q.user.id))));

  r.post('/api/orgs/:id/invites', required, wrap((q, s) =>
    s.status(201).json(store.createInvite(db, q.user.id, q.params.id, (q.body || {}).role, now()))));
  r.post('/api/invites/:code/accept', required, wrap((q, s) =>
    s.json(store.acceptInvite(db, q.user.id, q.params.code, now()))));

  r.post('/api/orgs/:id/members/:userId/role', required, wrap((q, s) =>
    s.json(store.setRole(db, q.user.id, q.params.id, q.params.userId, (q.body || {}).role, now()))));
  r.delete('/api/orgs/:id/members/:userId', required, wrap((q, s) => {
    store.removeMember(db, q.user.id, q.params.id, q.params.userId, now());
    s.json({ ok: true });
  }));
  r.post('/api/orgs/:id/coordinators/:userId', required, wrap((q, s) =>
    s.json(store.setCoordinator(db, q.user.id, q.params.id, q.params.userId, (q.body || {}).on !== false, now()))));

  // Verification
  r.post('/api/orgs/:id/verification', required, wrap((q, s) =>
    s.json(store.applyForVerification(db, q.user.id, q.params.id, q.body || {}, now()))));
  r.get('/api/review/orgs', required, wrap((q, s) => s.json({ orgs: store.reviewQueue(db, q.user.id) })));
  r.post('/api/review/orgs/:id', required, wrap((q, s) =>
    s.json(store.review(db, q.user.id, q.params.id, q.body || {}, now()))));

  // Programs ("Post as {NGO}"). The money check lives in store.canPublish.
  r.get('/api/orgs/:id/programs', wrap((q, s) => s.json({ programs: store.listPrograms(db, q.params.id) })));
  r.post('/api/orgs/:id/programs', required, wrap((q, s) =>
    s.status(201).json(store.publishProgram(db, q.user.id, q.params.id, q.body || {}, now()))));

  // Demo only: become a reviewer for the "(demo)" reviewer screen.
  if (demoRoutes) {
    r.post('/api/demo/reviewer', required, (q, s) => s.json(store.makeReviewer(db, q.user.id)));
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

module.exports = accountsRouter;
module.exports.auth = auth;
module.exports.store = store;
