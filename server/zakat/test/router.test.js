const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const zakat = require('../router');
const bodies = require('../bodies');

async function serve(opts) {
  const app = express();
  app.use(zakat(opts));
  const server = await new Promise(res => { const s = app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise(r => server.close(r)), get: p => fetch(base + p) };
}

const REAL = {
  id: 'real', name: 'Real Body', state: 'X', demo: false,
  links: { home: 'https://zakat.example.org/', pay: 'https://zakat.example.org/pay', asnaf: 'https://zakat.example.org/asnaf' },
  nisab: null, source: 'https://zakat.example.org/', checked_on: '2026-12-19',
};

test('no Zakat money passes through Sanad: the router only answers GET', () => {
  const r = zakat();
  for (const layer of r.stack) {
    if (!layer.route) continue;
    assert.deepEqual(Object.keys(layer.route.methods), ['get'], layer.route.path);
  }
});

test('POST to any zakat path is not accepted', async () => {
  const s = await serve();
  try {
    for (const p of ['/api/zakat/estimate', '/api/zakat/bodies', '/zakat/demo-body/demo/pay']) {
      const r = await fetch(s.base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"amount":100}' });
      assert.equal(r.status, 404, p);
    }
  } finally { await s.close(); }
});

test('every Zakat button opens the body\'s own page', async () => {
  const s = await serve({ verified: [REAL] });
  try {
    const { bodies: list } = await (await s.get('/api/zakat/bodies')).json();
    assert.deepEqual(list.map(b => b.id), ['real', 'demo']);
    for (const b of list) {
      for (const k of ['home', 'pay', 'asnaf']) {
        const url = b.links[k];
        if (b.demo) assert.ok(url.startsWith('/zakat/demo-body/'), url);
        else assert.equal(new URL(url).hostname, 'zakat.example.org');
        assert.ok(!url.startsWith('/api/'), url);
      }
    }
    const demo = await s.get('/zakat/demo-body/demo/pay');
    assert.equal(demo.status, 200);
    assert.match(await demo.text(), /\(demo\)/);
  } finally { await s.close(); }
});

test('real bodies without checked links are hidden', () => {
  assert.equal(bodies.listBodies({ includeDemo: false, verified: bodies.CANDIDATES }).length, 0);
  assert.ok(bodies.problems({ ...REAL, checked_on: null }).includes('missing checked_on'));
  assert.ok(bodies.problems({ ...REAL, links: { ...REAL.links, pay: 'http://zakat.example.org/pay' } }).includes('pay link must be https'));
  assert.ok(bodies.problems({ ...REAL, name: 'Fake (demo)' }).length > 0);
  assert.ok(bodies.problems({ ...REAL, nisab: { amount_rm: 30000 } }).includes('nisab needs a source and checked_on'));
  assert.deepEqual(bodies.problems(bodies.DEMO_BODY), []);
});

test('estimate uses the body nisab, or the one the person typed', async () => {
  const s = await serve();
  try {
    let r = await (await s.get('/api/zakat/estimate?body=demo&savings=40000')).json();
    assert.equal(r.status, 'due');
    assert.equal(r.amount_rm, 1000);
    assert.equal(r.nisab_from, 'demo');
    assert.equal(r.body.pay, '/zakat/demo-body/demo/pay');

    r = await (await s.get('/api/zakat/estimate?body=demo&savings=40000&nisab=50000')).json();
    assert.equal(r.status, 'below_nisab');
    assert.equal(r.nisab_from, 'you');

    r = await (await s.get('/api/zakat/estimate?savings=40000')).json();
    assert.equal(r.status, 'need_nisab');

    r = await (await s.get('/api/zakat/estimate?body=demo&savings=40000&held=no')).json();
    assert.equal(r.status, 'no_haul');

    assert.equal((await s.get('/api/zakat/estimate?savings=abc&nisab=1')).status, 400);
    assert.equal((await s.get('/api/zakat/estimate?body=nope&savings=1')).status, 404);
  } finally { await s.close(); }
});

test('Sadaqah comes from T14 programs, marked Sadaqah and simulated', async () => {
  const programs = {
    list: ({ purpose }) => purpose === 'sadaqah' ? [
      { id: 'p1', title: 'Rice (demo)', organiser: 'Kasih Relief (demo)', organiser_type: 'verified_ngo', goal_rm: 100, raised_rm: 40, simulated: true, link: '/programs/p1' },
      { id: 'p2', title: 'Bad link', organiser_type: 'verified_ngo', link: '/api/pay' },
      { id: 'p3', title: 'Unknown organiser', organiser_type: 'someone', link: '/programs/p3' },
    ] : [],
  };
  const s = await serve({ programs });
  try {
    const r = await (await s.get('/api/zakat/sadaqah')).json();
    assert.equal(r.from_stub, false);
    assert.deepEqual(r.programs.map(p => p.id), ['p1']);
    assert.equal(r.programs[0].kind, 'sadaqah');
    assert.equal(r.programs[0].simulated, true);
  } finally { await s.close(); }
});

test('until T14 lands, a labelled demo stub stands in', async () => {
  const s = await serve();
  try {
    const r = await (await s.get('/api/zakat/sadaqah')).json();
    assert.equal(r.from_stub, true);
    assert.ok(r.programs.length > 0);
    assert.ok(r.programs.every(p => /\(demo\)/.test(p.title) && /\(demo\)/.test(p.organiser) && p.simulated));
  } finally { await s.close(); }
});

test('a broken programs service does not break the page', async () => {
  const s = await serve({ programs: { list() { throw new Error('down'); } } });
  try {
    assert.equal((await s.get('/api/zakat/sadaqah')).status, 502);
    assert.equal((await s.get('/api/zakat/bodies')).status, 200);
  } finally { await s.close(); }
});
