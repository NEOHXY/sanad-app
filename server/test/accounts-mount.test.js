'use strict';
// T1 mounted on the S1 server: sign in, then use the T2 profile with that token. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createClock } = require('../src/clock');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');

test('sign-in on the main app works, and its token opens /api/profile/me and /profile', async (t) => {
  const app = createApp({ db: openDb(':memory:'), clock: createClock(), config: loadConfig({}) });
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const r = await fetch(base + '/api/auth/signin', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Siti (demo)', phone: '0120000101' }),
  });
  assert.equal(r.status, 200);
  const { token } = await r.json();

  const me = await fetch(base + '/api/profile/me', { headers: { authorization: 'Bearer ' + token } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.name, 'Siti (demo)');

  assert.equal((await fetch(base + '/profile')).status, 200);
  assert.equal((await fetch(base + '/review')).status, 200);
});
