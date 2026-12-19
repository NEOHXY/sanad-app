'use strict';
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { listTables } = require('./db');
const tripsRouter = require('../trips/router');
const inboxRouter = require('../incidents/router');
const coordinatorRouter = require('../incidents/coordinator');
const volunteerRouter = require('../incidents/volunteer');
const outreachRouter = require('../outreach/router');
const profileRouter = require('../profile/router');
const warningsRouter = require('../warnings/router');
const checkinRouter = require('../checkin/router');
const accountsRouter = require('../accounts/router');
const hazardsRouter = require('../hazards/router');
const shareRouter = require('../share/router');
const programsRouter = require('../programs/router');
const relayRouter = require('../relay/router');
const responderRouter = require('../responder/router');

// Builds the Express app with every router on one database:
//   S2 → /api/trips: trips, heartbeats, impact, cancel, help, end   (Neoh)
//   S5 → /inbox, /api/inbox: contact inbox                          (Celine)
//   S6 → /coordinator, /api/coordinator: mosque team                (Celine)
//   T7 → /volunteer, /api/volunteer, /api/coordinator/volunteers: volunteer tasks
//   S4 → /simulator/: web driver simulator, if server/simulator/public exists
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

  // Every module reads time from the demo clock, so advancing it moves all timers.
  const now = () => clock.now();
  const simulated = () => clock.state().simulated;
  app.use(tripsRouter({
    db, now, simulated,
    config: {
      heartbeat_interval_s: config.HEARTBEAT_INTERVAL_S,
      cancel_window_s: config.CANCEL_WINDOW_S,
      impact_g_threshold: config.IMPACT_G_THRESHOLD,
      impact_min_speed_kmh: config.IMPACT_MIN_SPEED_KMH,
    },
  }));
  app.use(inboxRouter({ db, now, simulated }));
  app.use(coordinatorRouter({ db, now, simulated }));
  app.use(volunteerRouter({ db, now, simulated }));
  app.use(outreachRouter({ db, now }));   // T6: push outside the app, 999 card (also mounts T18 push routes)
  app.use(profileRouter({ db, now }));
  app.use(warningsRouter({ db, now, demoRoutes: true }));   // T9 flood warnings
  app.use(checkinRouter({ db, now, demoRoutes: true }));    // T10 flood check-in
  app.use(accountsRouter({ db, now, demoRoutes: true }));   // T1: demoRoutes adds the (demo) reviewer switch
  app.use(hazardsRouter({ db, now, simulated }));
  app.use(shareRouter({ db, now }));
  app.use(programsRouter({ db, now, demoRoutes: true })); // T14; demo actor header until T1 accounts are mounted
  app.use(relayRouter({ db, now }));
  app.use(responderRouter({ db, now, demoRoutes: true }));  // T11 responder map

  const simulatorDir = path.join(__dirname, '..', 'simulator', 'public');
  if (fs.existsSync(simulatorDir)) app.use('/simulator', express.static(simulatorDir));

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
