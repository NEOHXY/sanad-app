'use strict';
// T16 on top of T14, in the real server app (createApp, better-sqlite3).
// Done when: a card shared to WhatsApp shows the same amount as the app at that
// moment, and its link opens the program. Fictional demo data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createClock } = require('../src/clock');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');

test('T16 + T14 in the server: share link opens the program; card amount equals the app after a pledge', async (t) => {
  const db = openDb(':memory:');
  const app = createApp({ db, clock: createClock(), config: loadConfig({}) });
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (path, opts) => { const r = await fetch(base + path, opts); return { status: r.status, body: await r.json() }; };

  const seeded = await json('/api/demo/programs/seed', { method: 'POST' });
  assert.equal(seeded.status, 200);
  const fund = seeded.body.programs.find((p) => p.kind === 'fundraising' && p.accepts_cash);
  assert.ok(fund, 'a demo fundraiser that takes cash');
  assert.match(fund.title, /\(demo\)/);

  const pledge = await json(`/api/programs/${fund.id}/pledges`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'cash', amount_rm: 42 }),
  });
  assert.equal(pledge.status, 201);

  const inApp = (await json(`/api/programs/${fund.id}`)).body.program.totals;
  const card = (await json(`/api/share/${fund.id}`)).body.card;
  assert.equal(card.raised_sen, inApp.raised_sen);
  assert.equal(card.goal_sen, inApp.goal_sen);

  const page = await fetch(base + `/p/${fund.id}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  const open = new URL(/class="open" href="([^"]+)"/.exec(html)[1]);
  assert.equal(open.hash, `#c-${fund.id}`);
  const programsPage = await fetch(base + open.pathname);
  assert.equal(programsPage.status, 200, 'Open in Sanad reaches the programs page');
  assert.match(await programsPage.text(), /<html/);

  const png = await fetch(base + `/p/${fund.id}/card.png`);
  assert.equal(png.headers.get('content-type'), 'image/png');
});
