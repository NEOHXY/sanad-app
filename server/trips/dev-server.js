// Stand-alone runner for S2 until the S1 server is up.
// Mounts trips, the Contact Inbox and the Coordinator View on one in-memory
// database, so the whole flow runs together. Uses Node's built-in SQLite.
//   cd server/trips && npm install && npm start
const fs = require('fs');
const path = require('path');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');

let incidents, coordinator;
try {
  incidents = require('../incidents/router');
  coordinator = require('../incidents/coordinator');
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
  console.error('The incidents module needs its packages. Run: npm install --prefix ../incidents');
  process.exit(1);
}
const trips = require('./router');

const db = new DatabaseSync(process.env.TRIPS_DB || ':memory:');
const app = express();

// Dev only: let a page on another port (e.g. the simulator) call this API.
app.use((q, s, next) => {
  s.set('Access-Control-Allow-Origin', '*');
  s.set('Access-Control-Allow-Headers', 'content-type');
  s.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (q.method === 'OPTIONS') return s.sendStatus(204);
  next();
});

app.use(trips({ db }));
app.use(incidents({ db, demoRoutes: true }));
app.use(coordinator({ db }));

const simDir = path.join(__dirname, '..', 'simulator', 'public');
const hasSim = fs.existsSync(simDir);
if (hasSim) app.use('/simulator', express.static(simDir));
app.get('/', (_q, s) => s.redirect(hasSim ? '/simulator/' : '/inbox'));

const port = Number(process.env.PORT) || 3006;
app.listen(port, () => {
  const base = `http://localhost:${port}`;
  console.log(`Trips API: ${base}/api/trips`);
  console.log(`Inbox: ${base}/inbox`);
  console.log(`Mosque team: ${base}/coordinator`);
  console.log(hasSim ? `Simulator: ${base}/simulator/` : 'Simulator: not found (server/simulator/public)');
});
