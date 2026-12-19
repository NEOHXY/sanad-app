// Stand-alone runner for S5 + S6 until the S1 server is up.
// Uses Node's built-in SQLite (Node 22.13+), so only express is needed.
//   cd server/incidents && npm install && npm start
//   http://localhost:3005/inbox, /coordinator and /volunteer?as=v-imran
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const incidents = require('./router');
const coordinator = require('./coordinator');
const volunteer = require('./volunteer');

const db = new DatabaseSync(process.env.INCIDENTS_DB || ':memory:');
const app = express();
app.use(incidents({ db, demoRoutes: true }));
app.use(coordinator({ db }));
app.use(volunteer({ db }));
app.get('/', (_q, s) => s.redirect('/inbox'));

const port = Number(process.env.PORT) || 3005;
app.listen(port, () => console.log(`Inbox: http://localhost:${port}/inbox  Mosque team: http://localhost:${port}/coordinator  Volunteer: http://localhost:${port}/volunteer?as=v-imran`));
