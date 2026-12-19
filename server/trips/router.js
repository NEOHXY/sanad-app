// S2: the trip, heartbeat and impact API the driver client calls.
// Mount in the S1 server:
//   const trips = require('./trips/router');
//   app.use(trips({ db, now: () => clock.now(), simulated: () => clock.isSimulated() }));

const express = require('express');
const store = require('./store');

module.exports = function tripsRouter({ db, now = () => Date.now(), simulated = () => false, config } = {}) {
  store.ensureSchema(db);
  const cfg = { ...store.DEFAULT_CONFIG, ...(config || {}) };
  const r = express.Router();
  r.use('/api/trips', express.json());

  r.post('/api/trips', wrap((q, s) => {
    const { receipt } = store.startTrip(db, q.body || {}, now(), cfg);
    s.status(201).json(receipt);
  }));

  r.get('/api/trips/:id', wrap((q, s) => s.json(store.getTrip(db, q.params.id, now()))));

  r.get('/api/trips/:id/last-fix', wrap((q, s) => s.json(store.getLastFix(db, q.params.id, now()))));

  r.post('/api/trips/:id/heartbeats', wrap((q, s) => {
    s.status(202).json(store.addHeartbeat(db, q.params.id, q.body || {}, now()));
  }));

  r.post('/api/trips/:id/impact', wrap((q, s) => {
    s.status(202).json(store.addImpact(db, q.params.id, q.body || {}, now()));
  }));

  r.post('/api/trips/:id/cancel', wrap((q, s) => s.json(store.cancel(db, q.params.id, q.body || {}, now()))));

  r.post('/api/trips/:id/help', wrap((q, s) => {
    const { incident_id, received_at } = store.help(db, q.params.id, q.body || {}, now());
    s.status(201).json({ incident_id, received_at });
  }));

  r.post('/api/trips/:id/end', wrap((q, s) => s.json(store.endTrip(db, q.params.id, q.body || {}, now()))));

  // Bad JSON body: answer in the same { error } shape as everything else.
  r.use('/api/trips', (err, _q, s, next) => {
    if (err && err.type === 'entity.parse.failed') return s.status(400).json({ error: 'bad_json' });
    next(err);
  });

  return r;
};

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) {
      if (!e.status) console.error(e);
      s.status(e.status || 500).json({ error: e.status ? e.message : 'server_error' });
    }
  };
}
