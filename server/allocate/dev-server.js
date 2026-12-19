// Stand-alone runner for T12 until the T0 server is up. Node 22.13+ (built-in SQLite).
//   cd server/allocate && npm install && npm start
//   http://localhost:3012/allocate and http://localhost:3012/give
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const allocate = require('./router');
const store = require('./store');

const db = new DatabaseSync(process.env.ALLOCATE_DB || ':memory:');
const app = express();
app.use(allocate({ db, demoRoutes: true }));
store.seedDemo(db, Date.now());
app.get('/', (_q, s) => s.redirect('/allocate'));

const port = Number(process.env.PORT) || 3012;
app.listen(port, () => console.log(`Allocate: http://localhost:${port}/allocate  Give: http://localhost:${port}/give`));
