'use strict';
// T24 (request aid, server/aid) and T13 (aid delivered, server/aid-delivered) on one app and one
// database. They once shared a folder, a page path and a table name. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { openDb } = require('../src/db');
const requestAid = require('../aid/router');
const aidDelivered = require('../aid-delivered/router');
const cases = require('../aid-delivered/store');

for (const order of ['T24 first', 'T13 first']) {
  test(`request aid and aid delivered run side by side (${order})`, async (t) => {
    const db = openDb(':memory:');
    const app = express();
    const routers = [() => requestAid({ db }), () => aidDelivered({ db })];
    if (order === 'T13 first') routers.reverse();
    for (const make of routers) app.use(make());
    const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
    t.after(() => server.close());
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = async (method, path, body, as) => {
      const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(as ? { 'x-sanad-user': as } : {}) }, body: body && JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    const page = async (path) => { const r = await fetch(base + path); return { status: r.status, text: await r.text() }; };

    // T24: ask for aid, and a verified NGO starts the review.
    const asked = await call('POST', '/api/aid/requests', { category: 'food', description: 'Rice for the family', household_size: 4 }, 'u-aina');
    assert.equal(asked.status, 201);
    assert.equal((await call('POST', `/api/aid/review/${asked.body.request.id}/start`, {}, 'u-siti')).status, 200);

    // T13: help is allocated, delivered, then the person confirms with the code.
    const { case: c } = cases.openCase(db, { area: 'Kampung Demo', person: 'Puan Siti (demo)' }, Date.now());
    assert.equal((await call('POST', `/api/aid/cases/${c.id}/allocate`, { ngo: 'Masjid Demo', helper: 'Brother Imran (demo)' })).status, 200);
    const code = (await call('POST', `/api/aid/cases/${c.id}/delivered`, {})).body.case.receipt_code;
    const done = await call('POST', `/api/aid/cases/${c.id}/received`, { code });
    assert.equal(done.body.case.status, 'received');

    // Each page loads its own files.
    for (const [path, assets] of [['/aid', '/aid-assets/'], ['/aid/review', '/aid-assets/'], ['/aid/cases', '/aid-delivered-assets/'], [`/aid/case/${c.id}`, '/aid-delivered-assets/']]) {
      const p = await page(path);
      assert.equal(p.status, 200, path);
      assert.ok(p.text.includes(assets), path);
      assert.equal((await page(assets + 'aid.js')).status, 200);
    }
  });
}
