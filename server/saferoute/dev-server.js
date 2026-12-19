// Stand-alone runner for T21 until the T0 server is up. Node 22.13+ (built-in SQLite).
//   cd server/saferoute && npm install && npm start
//   http://localhost:3021/saferoute
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const saferoute = require('./router');
const store = require('./store');

const db = new DatabaseSync(process.env.SAFEROUTE_DB || ':memory:');
const app = express();
app.use(saferoute({ db, demoRoutes: true }));
store.seedDemo(db, Date.now());
app.get('/', (_q, s) => s.redirect('/saferoute'));

const port = Number(process.env.PORT) || 3021;
app.listen(port, () => console.log(`Safe routes: http://localhost:${port}/saferoute`));
