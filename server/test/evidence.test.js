'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createClock } = require('../src/clock');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');

// A real camera photo is over the 100 KB limit of the other routes. An unknown kind is refused
// after the body is read, so this checks the size limit without writing a file.
test('evidence route reads a photo-sized body', async (t) => {
  const app = createApp({ db: openDb(':memory:'), clock: createClock(), config: loadConfig() });
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  t.after(() => server.close());
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/evidence`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'unknown', data: 'x'.repeat(3 * 1024 * 1024) }),
  });
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: 'bad_kind' });
});
