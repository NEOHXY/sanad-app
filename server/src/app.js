'use strict';
const path = require('node:path');
const express = require('express');
const { listTables } = require('./db');

// Builds the Express app. Later tickets add their routers here:
//   S2 → trips, heartbeats, impact, cancel, help, end   (Neoh)
//   S5 → contact inbox                                  (Celine)
//   S6 → coordinator                                    (Celine)
function createApp({ db, clock, config, nebiusConfigured = false }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.locals = { ...app.locals, db, clock, config };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      tables: listTables(db),
      nebiusConfigured,               // true/false only — never the key
      clock: clock.state(),
    });
  });

  app.get('/api/config', (_req, res) => res.json(config));

  // Demo clock (Req 4.3). Neither driver client may depend on it (Req 12.2).
  app.get('/api/demo/clock', (_req, res) => res.json(clock.state()));

  app.post('/api/demo/clock/advance', (req, res) => {
    try {
      const state = clock.advance(req.body && req.body.seconds);
      if (typeof app.locals.onClockAdvance === 'function') app.locals.onClockAdvance(state);
      res.json(state);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/demo/clock/reset', (_req, res) => res.json(clock.reset()));

  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });

  return app;
}

module.exports = { createApp };
