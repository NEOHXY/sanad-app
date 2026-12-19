// T19: offline SOS relay. Mount in the S1 server:
//   app.use(require('../relay/router')({ db, now }));
// Page: /relay.html (driver "make QR" + "Send by SMS", passer-by "upload").
// The server never sends SMS and never calls 999.

const path = require('path');
const express = require('express');
const tripsStore = require('../trips/store');
const incidentsStore = require('../incidents/store');
const store = require('./store');

module.exports = function relayRouter({ db, now = () => Date.now() } = {}) {
  tripsStore.ensureSchema(db);
  incidentsStore.ensureSchema(db);
  const r = express.Router();

  r.get('/relay.html', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'relay.html')));
  // Vendored from npm so the QR maker works with no signal (no CDN).
  r.get('/relay-assets/qrcode.js', (_q, s) => s.sendFile(require.resolve('qrcode-generator/qrcode.js')));

  r.post('/api/relay/sos', express.json({ limit: '8kb' }), (q, s) => {
    try {
      s.status(201).json(store.relaySos(db, q.body, now()));
    } catch (e) {
      if (!e.status) console.error(e);
      s.status(e.status || 500).json({ error: e.status ? e.message : 'server_error' });
    }
  });

  r.use('/api/relay', (err, _q, s, next) => {
    if (err && err.type === 'entity.parse.failed') return s.status(400).json({ error: 'bad_json' });
    next(err);
  });

  return r;
};
