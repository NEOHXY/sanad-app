// T2 · Express routes for the safety profile. Auth comes from T1 (server/accounts).
// Mount: app.use(require('../profile/router')({ db, now }));
// Every /api/profile route needs sign-in (Bearer token from T1's /api/auth/signin).

const path = require('path');
const express = require('express');
const { auth } = require('../accounts/router');
const store = require('./store');

function profileRouter({ db, now = () => Date.now() }) {
  store.ensureSchema(db);
  const r = express.Router();
  const { required } = auth(db);
  r.use('/api/profile', express.json());

  r.get('/profile', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'profile.html')));

  // Owner
  r.get('/api/profile/me', required, wrap((q, s) => s.json(store.ownProfile(db, q.user.id))));
  r.put('/api/profile/me/contacts/:slot', required, wrap((q, s) =>
    s.json(store.setContact(db, q.user.id, q.params.slot, q.body || {}, now()))));
  r.delete('/api/profile/me/contacts/:slot', required, wrap((q, s) =>
    s.json(store.removeContact(db, q.user.id, q.params.slot))));
  r.put('/api/profile/me/medical', required, wrap((q, s) => s.json(store.setMedical(db, q.user.id, q.body || {}, now()))));
  r.put('/api/profile/me/consent', required, wrap((q, s) => s.json(store.setConsent(db, q.user.id, q.body || {}, now()))));

  // The invited contact answers.
  r.post('/api/profile/invites/:code/accept', required, wrap((q, s) =>
    s.json(store.answerInvite(db, q.user.id, q.params.code, true, now()))));
  r.post('/api/profile/invites/:code/decline', required, wrap((q, s) =>
    s.json(store.answerInvite(db, q.user.id, q.params.code, false, now()))));

  // Coordinator (never medical) and case responders.
  r.get('/api/profile/:userId/coordinator', required, wrap((q, s) =>
    s.json(store.coordinatorView(db, q.user.id, q.params.userId))));
  r.post('/api/profile/:userId/responders', required, wrap((q, s) =>
    s.status(201).json(store.assignResponder(db, q.user.id, q.params.userId, q.body || {}, now()))));
  r.delete('/api/profile/:userId/responders/:responderId', required, wrap((q, s) =>
    s.json(store.unassignResponder(db, q.user.id, q.params.userId, q.params.responderId))));

  // Owner, or a verified responder on the case. Everyone else: 403.
  r.get('/api/profile/:userId', required, wrap((q, s) => s.json(store.viewProfile(db, q.user.id, q.params.userId))));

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

module.exports = profileRouter;
module.exports.store = store;
