// Stand-alone runner for T24 until the S1/T0 server is up.
// Uses Node's built-in SQLite (Node 22.13+), so only express is needed.
//   cd server/aid && npm install && npm start
//   http://localhost:3024/aid?as=u-aina            (person asking for aid)
//   http://localhost:3024/aid/review?as=u-siti     (verified NGO officer)
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const aid = require('./router');

const db = new DatabaseSync(process.env.AID_DB || ':memory:');
const app = express();
app.use(aid({ db, demoRoutes: true }));
app.get('/', (_q, s) => s.redirect('/aid?as=u-aina'));

const port = Number(process.env.PORT) || 3024;
app.listen(port, () => console.log(`Request aid: http://localhost:${port}/aid?as=u-aina  NGO review: http://localhost:${port}/aid/review?as=u-siti`));
