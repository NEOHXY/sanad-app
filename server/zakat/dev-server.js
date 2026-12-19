// Stand-alone runner for T15 until it is mounted in the main server.
//   cd server/zakat && npm install && npm start   ->  http://localhost:3015/zakat
const express = require('express');
const zakat = require('./router');

const app = express();
app.use(zakat());
// T14 is not in yet: the "Give" button lands here instead of the program page.
app.get('/programs/:id', (q, s) => s.type('text').send(`Program ${q.params.id} (demo). Giving arrives with T14.`));
app.get('/', (_q, s) => s.redirect('/zakat'));

const port = Number(process.env.PORT) || 3015;
app.listen(port, () => console.log(`Zakat & Sadaqah: http://localhost:${port}/zakat`));
