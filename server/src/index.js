'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Minimal .env loader (server/.env is git-ignored). Existing env vars win.
function loadDotEnv(file = path.join(__dirname, '..', '.env')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const value = m[2].replace(/^['"]|['"]$/g, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

loadDotEnv();

const { loadConfig } = require('./config');
const { createClock } = require('./clock');
const { openDb } = require('./db');
const { createApp } = require('./app');

const config = loadConfig();
const clock = createClock();
const db = openDb(process.env.SANAD_DB || undefined);
const nebiusConfigured = Boolean(process.env.NEBIUS_API_KEY);
const app = createApp({ db, clock, config, nebiusConfigured });

// S3 · worker: evaluates every active trip every WORKER_INTERVAL_S, and right after the demo clock moves.
// S5 adds hooks: { onAlertCreated, onReasonAdded, onCorrection }.
const hooks = {};
app.locals.hooks = hooks;
require('./worker').startWorker({ db, clock, config, app, hooks });

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`SANAD server on http://localhost:${port}`);
  console.log(`Nebius key ${nebiusConfigured ? 'found' : 'not set (template-only alerts)'}`);
});
