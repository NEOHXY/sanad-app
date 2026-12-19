'use strict';
// T10 · Flood check-in routes. Mount in server/src/app.js:
//   app.use(require('../checkin/router')({ db, now }));
// Check-in never waits for sign-in: send `X-Device-Id: <8–80 chars>` (made once on the phone),
// or a T1 Bearer token. The responder map needs a token of a verified organisation's member.

const path = require('node:path');
const express = require('express');
const { auth } = require('../accounts/router');
const store = require('./store');
const accounts = require('../accounts/store');
const warnings = require('../warnings/store');

function checkinRouter({ db, now = () => Date.now(), demoRoutes = false }) {
  store.ensureSchema(db);
  const r = express.Router();
  const { optional, required } = auth(db);
  r.use('/api/checkin', express.json(), optional);
  const who = (q) => store.personOf(q.user, q.get('x-device-id') || (q.body && q.body.device_id));

  r.get('/checkin', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'checkin.html')));

  r.post('/api/checkin', wrap((q, s) => {
    const out = store.checkIn(db, who(q), q.body, now());
    s.status(out.duplicate ? 200 : 201).json(out);
  }));
  r.post('/api/checkin/families', wrap((q, s) => s.status(201).json(store.createFamily(db, who(q), q.body || {}, now()))));
  r.post('/api/checkin/families/join', wrap((q, s) =>
    s.json(store.joinFamily(db, who(q), (q.body || {}).code, q.body || {}, now()))));
  // Signed in: the board is your T2 trusted contacts who accepted (both ways).
  r.get('/api/checkin/family', required, wrap((q, s) => s.json(store.contactsBoard(db, q.user.id))));
  r.get('/api/checkin/families/:id', wrap((q, s) => s.json(store.familyBoard(db, who(q), q.params.id))));

  r.get('/api/checkin/map', required, wrap((q, s) => s.json(store.responderMap(db, q.user, { warningId: q.query.warning_id }))));
  if (demoRoutes) {
    // Demo only: a token for the fictional verified sender, so the page can show the responder map.
    r.post('/api/demo/checkin/responder', wrap((_q, s) => {
      warnings.demoSender(db, now());
      s.json(accounts.signIn(db, { name: 'Flood desk (demo)', phone: warnings.DEMO_PHONE }, now()));
    }));
  }
  r.get('/api/checkin/totals', wrap((q, s) => s.json(store.totals(db, q.query.warning_id))));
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

module.exports = checkinRouter;
module.exports.store = store;
