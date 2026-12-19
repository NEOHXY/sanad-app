// HTTP check of the same flow, with the T1 stub picking the person by header.
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const aid = require('../router');

test('HTTP: request, review, more info, approve, deliver; access rules hold', async () => {
  const app = express();
  app.use(aid({ db: new DatabaseSync(':memory:') }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (user, method, url, body) => {
    const res = await fetch(base + url, {
      method, headers: { 'content-type': 'application/json', ...(user ? { 'x-sanad-user': user } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  try {
    const c = await call('u-aina', 'POST', '/api/aid/requests', { category: 'shelter', description: 'Roof gone after flood', household_size: 3 });
    assert.equal(c.status, 201);
    const id = c.body.request.id;

    assert.equal((await call(null, 'GET', '/api/aid/review')).status, 401);
    assert.equal((await call('u-aina', 'GET', '/api/aid/review')).status, 403);
    assert.equal((await call('u-ravi', 'GET', '/api/aid/review')).status, 403);
    assert.equal((await call('u-hafiz', 'GET', '/api/aid/requests/' + id)).status, 404);

    const list = await call('u-siti', 'GET', '/api/aid/review');
    assert.equal(list.body.requests.length, 1);

    const status = async () => (await call('u-aina', 'GET', '/api/aid/requests/' + id)).body.request.status;
    assert.equal(await status(), 'submitted');
    assert.equal((await call('u-siti', 'POST', `/api/aid/review/${id}/start`)).status, 200);
    assert.equal(await status(), 'in_review');
    await call('u-siti', 'POST', `/api/aid/review/${id}/more-info`, { message: 'Photo of the house please' });
    assert.equal(await status(), 'more_info');
    await call('u-aina', 'POST', `/api/aid/requests/${id}/info`, { documents: ['House photo'] });
    assert.equal(await status(), 'in_review');
    assert.equal((await call('u-siti', 'POST', `/api/aid/review/${id}/approve`)).status, 409);
    await call('u-siti', 'POST', `/api/aid/review/${id}/save`, { checks: { identity: true, in_area: true, need_matches: true, not_duplicate: true } });
    assert.equal((await call('u-farah', 'POST', `/api/aid/review/${id}/approve`, { note: 'Tarpaulin and mats' })).status, 200);
    assert.equal(await status(), 'approved');
    await call('u-siti', 'POST', `/api/aid/review/${id}/delivered`);
    assert.equal(await status(), 'delivered');

    const me = await call('u-siti', 'GET', '/api/aid/me');
    assert.equal(me.body.can_review, true);
  } finally {
    server.close();
  }
});
