// Stand-alone runner for T14 until the T0 server is up.
// Uses Node's built-in SQLite (Node 22.13+).
//   cd server/programs && npm install && npm start
//   http://localhost:3014/programs
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const programs = require('./router');

const db = new DatabaseSync(process.env.PROGRAMS_DB || ':memory:');
const app = express();
app.use(programs({ db, demoRoutes: true }));
app.get('/', (_q, s) => s.redirect('/programs'));

const port = Number(process.env.PORT) || 3014;
app.listen(port, () => console.log(`Programs: http://localhost:${port}/programs`));
