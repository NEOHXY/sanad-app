// Stand-alone runner for T13 until the main server is up.
// Uses Node's built-in SQLite (Node 22.13+), so only express is needed.
//   cd server/aid-delivered && npm install && npm start
//   http://localhost:3013/aid/cases
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const aid = require('./router');

const db = new DatabaseSync(process.env.AID_DB || ':memory:');
const app = express();
app.use(aid({ db, demoRoutes: true }));
app.get('/', (_q, s) => s.redirect('/aid/cases'));

const port = Number(process.env.PORT) || 3013;
app.listen(port, () => console.log(`NGO and helper: http://localhost:${port}/aid/cases`));
