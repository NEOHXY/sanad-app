// Stand-alone runner for T1 until the T0 server is up.
// Uses Node's built-in SQLite (Node 22.13+), so only express is needed.
//   cd server/accounts && npm install && npm start
//   http://localhost:3006/review  (reviewer screen, demo)
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const accounts = require('./router');

const db = new DatabaseSync(process.env.ACCOUNTS_DB || ':memory:');
const app = express();
app.use(accounts({ db, demoRoutes: true }));
app.get('/', (_q, s) => s.redirect('/review'));

const port = Number(process.env.PORT) || 3006;
app.listen(port, () => console.log(`Reviewer (demo): http://localhost:${port}/review`));
