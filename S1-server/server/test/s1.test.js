'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb, listTables, TABLES } = require('../src/db');
const { createClock } = require('../src/clock');
const { loadConfig, DEFAULTS } = require('../src/config');
const { createApp } = require('../src/app');

function start() {
  const db = openDb(':memory:');
  const clock = createClock();
  const app = createApp({ db, clock, config: loadConfig({}) });
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}`, db }));
  });
}

test('config has the spec defaults and env overrides', () => {
  assert.deepEqual(loadConfig({}), DEFAULTS);
  assert.equal(loadConfig({ CANCEL_WINDOW_S: '20' }).CANCEL_WINDOW_S, 20);
  assert.throws(() => loadConfig({ R2_SILENCE_S: 'abc' }));
});

test('all tables exist', () => {
  const tables = listTables(openDb(':memory:'));
  for (const t of TABLES) assert.ok(tables.includes(t), `missing ${t}`);
});

test('demo clock advances, resets and rejects bad input', () => {
  let real = 1_000_000;
  const clock = createClock(() => real);
  assert.equal(clock.state().label, 'Simulated time');
  clock.advance(60);
  assert.equal(clock.now(), 1_060_000);
  assert.equal(clock.state().simulated, true);
  assert.throws(() => clock.advance(0));
  assert.throws(() => clock.advance('x'));
  clock.reset();
  assert.equal(clock.now(), 1_000_000);
});

test('server starts; health, config and clock endpoints work', async () => {
  const { server, base } = await start();
  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.nebiusConfigured, false);
    assert.equal(health.clock.label, 'Simulated time');
    for (const t of TABLES) assert.ok(health.tables.includes(t));

    const cfg = await (await fetch(`${base}/api/config`)).json();
    assert.equal(cfg.WORKER_INTERVAL_S, 10);

    const before = (await (await fetch(`${base}/api/demo/clock`)).json()).nowMs;
    const adv = await (await fetch(`${base}/api/demo/clock/advance`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seconds: 60 }),
    })).json();
    assert.ok(adv.nowMs - before >= 60_000);
    assert.equal(adv.offsetSeconds, 60);

    const bad = await fetch(`${base}/api/demo/clock/advance`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seconds: -5 }),
    });
    assert.equal(bad.status, 400);

    const reset = await (await fetch(`${base}/api/demo/clock/reset`, { method: 'POST' })).json();
    assert.equal(reset.offsetSeconds, 0);

    assert.equal((await fetch(`${base}/api/nope`)).status, 404);
  } finally {
    server.close();
  }
});
