// Stand-alone runner for T18 until it is mounted in the S1 server.
//   cd server/activity && npm install && npm start  ->  http://localhost:3006/activity
// Push goes to an in-memory sender: nothing leaves this machine.
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const push = require('./push');

const db = new DatabaseSync(process.env.ACTIVITY_DB || ':memory:');
const sender = push.memorySender();
const app = express();
app.use(require('./router')({ db, sender, demoRoutes: true }));
app.get('/api/demo/push-sent', (_q, s) => s.json({ sent: sender.sent }));
app.get('/', (_q, s) => s.redirect('/activity'));

const port = Number(process.env.PORT) || 3006;
app.listen(port, () => console.log(`Activity: http://localhost:${port}/activity`));
