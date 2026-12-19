// T16 tests. Done when: a card shared to WhatsApp shows the same amount as the
// app at that moment, and its link opens the program.
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const share = require('../router');
const { rm } = require('../store');
const programs = require('../../programs/store');
const { DEMO_ORGS } = require('../../programs/access');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);

async function setup() {
  const db = new DatabaseSync(':memory:');
  const clock = { t: T0 };
  const app = express();
  app.use(share({ db, now: () => clock.t, baseUrl: 'https://sanad.example' }));
  const server = await new Promise(res => { const s = app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async p => { const r = await fetch(base + p); return { status: r.status, headers: r.headers, text: await r.text() }; };
  return { db, clock, base, get, close: () => server.close() };
}

function fundraiser(db) {
  return programs.createProgram(db, {
    kind: 'fundraising', title: 'Flood relief Kampung Demo (demo)', goal_rm: 5000,
    items: [{ key: 'rice', needed: 40, unit: 'bag' }], photo_url: '/programs-assets/demo-flood.svg',
  }, DEMO_ORGS.kasih, 'kasih-admin', T0);
}

test('card amount matches the app at that moment, and moves when a gift comes in', async () => {
  const s = await setup();
  try {
    const p = fundraiser(s.db);
    programs.createPledge(s.db, p.id, { kind: 'cash', amount_rm: 120.5 }, T0);

    const app1 = programs.getProgram(s.db, p.id).totals;
    let r = await s.get(`/api/share/${p.id}`);
    assert.strictEqual(r.status, 200);
    let card = JSON.parse(r.text).card;
    assert.strictEqual(card.raised_sen, app1.raised_sen);
    assert.strictEqual(card.goal_sen, app1.goal_sen);
    assert.strictEqual(card.progress, app1.progress);
    assert.match(r.headers.get('cache-control'), /no-store/);

    let svg = (await s.get(`/p/${p.id}/card.svg`)).text;
    assert.ok(svg.includes(rm(12050)), 'image shows RM 120.50');
    assert.ok(svg.includes(rm(500000)), 'image shows the goal');

    programs.createPledge(s.db, p.id, { kind: 'cash', amount_rm: 79.5 }, T0 + 1000);
    programs.createPledge(s.db, p.id, { kind: 'item', item_key: 'rice', qty: 5 }, T0 + 2000);
    const app2 = programs.getProgram(s.db, p.id).totals;
    card = JSON.parse((await s.get(`/api/share/${p.id}`)).text).card;
    assert.strictEqual(card.raised_sen, app2.raised_sen);
    assert.strictEqual(card.raised_sen, 20000);
    svg = (await s.get(`/p/${p.id}/card.svg`)).text;
    assert.ok(svg.includes(rm(20000)));
    assert.ok(!svg.includes(rm(12050)), 'old amount is gone');
    assert.ok(svg.includes('5 / 40 bag'));
  } finally { s.close(); }
});

test('the link opens the program, with a preview for WhatsApp and friends', async () => {
  const s = await setup();
  try {
    const p = fundraiser(s.db);
    const card = JSON.parse((await s.get(`/api/share/${p.id}`)).text).card;
    assert.strictEqual(card.link, `https://sanad.example/p/${p.id}`);

    const page = await s.get(`/p/${p.id}`);
    assert.strictEqual(page.status, 200);
    assert.match(page.text, new RegExp(`<meta property="og:url" content="https://sanad.example/p/${p.id}">`));
    assert.match(page.text, /<meta property="og:image" content="https:\/\/sanad.example\/p\/PRG-[^/]+\/card.png\?lang=en">/);
    assert.match(page.text, /<meta property="og:title" content="Flood relief Kampung Demo \(demo\)">/);
    assert.ok(page.text.includes(`href="https://sanad.example/programs#c-${p.id}"`), 'opens the program');

    assert.strictEqual((await s.get('/p/PRG-NOPE-NOPE')).status, 404);
    assert.strictEqual((await s.get('/api/share/PRG-NOPE-NOPE')).status, 404);
  } finally { s.close(); }
});

test('the PNG preview is a real image of the current card, and changes when the amount does', async () => {
  const s = await setup();
  try {
    const p = fundraiser(s.db);
    const png = async () => {
      const r = await fetch(`${s.base}/p/${p.id}/card.png`);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.headers.get('content-type'), 'image/png');
      assert.match(r.headers.get('cache-control'), /no-store/);
      return Buffer.from(await r.arrayBuffer());
    };
    const a = await png();
    assert.deepStrictEqual([...a.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.strictEqual(a.readUInt32BE(16), 1080);
    assert.strictEqual(a.readUInt32BE(20), 1350);
    assert.ok(a.equals(await png()), 'same data, same image');
    programs.createPledge(s.db, p.id, { kind: 'cash', amount_rm: 50 }, T0 + 1000);
    assert.ok(!a.equals(await png()), 'new amount, new image');
    assert.strictEqual((await fetch(`${s.base}/p/PRG-NOPE-NOPE/card.png`)).status, 404);
  } finally { s.close(); }
});

test('no made-up figures: a goods-only drive shows no money, unverified groups are labelled', async () => {
  const s = await setup();
  try {
    const p = programs.createProgram(s.db, {
      kind: 'fundraising', title: 'Blankets for the PPS (demo)', items: [{ key: 'blanket', needed: 30, unit: 'pc' }],
    }, DEMO_ORGS.rimbun, 'rimbun-admin', T0);
    const svg = (await s.get(`/p/${p.id}/card.svg`)).text;
    assert.ok(!svg.includes('RM '), 'no money on a goods-only card');
    assert.ok(svg.includes('0 / 30 pc'));
    assert.ok(svg.includes('not verified'));
    assert.ok(!svg.includes('data-verified'), 'no tick');

    const bm = JSON.parse((await s.get(`/api/share/${p.id}?lang=bm`)).text).card;
    assert.strictEqual(bm.verified, false);
    assert.match(bm.verified_label, /belum disahkan/);
  } finally { s.close(); }
});

test('volunteering and charity cards carry place, time, people and organiser', async () => {
  const s = await setup();
  try {
    const v = programs.createProgram(s.db, {
      kind: 'volunteering', title: 'Clean-up crew (demo)', place: 'Dewan Demo', starts_at: T0 + 86400000, volunteers_needed: 12,
    }, DEMO_ORGS.surau, 'surau-admin', T0);
    programs.joinProgram(s.db, v.id, 'p1', 'Ali (demo)', T0);
    const vc = JSON.parse((await s.get(`/api/share/${v.id}`)).text).card;
    assert.deepStrictEqual([vc.volunteers_needed, vc.volunteers_joined], [12, 1]);
    assert.ok(vc.lines.includes('12 people needed · 1 joined'));
    assert.strictEqual(vc.organiser.name, 'Surau Taman Rimbun (demo)');

    const ch = programs.createProgram(s.db, {
      kind: 'charity', title: 'Iftar for families (demo)', place: 'Surau Demo', starts_at: T0, theme: 'Iftar', details: 'Bring a dish.',
    }, DEMO_ORGS.kasih, 'kasih-admin', T0);
    const cc = JSON.parse((await s.get(`/api/share/${ch.id}`)).text).card;
    assert.ok(cc.lines.includes('Theme: Iftar'));
    assert.ok(cc.lines.includes('Bring a dish.'));
    assert.strictEqual(cc.bar, null);
  } finally { s.close(); }
});

test('text in a program cannot break the image or page', async () => {
  const s = await setup();
  try {
    const p = programs.createProgram(s.db, {
      kind: 'charity', title: '<script>alert(1)</script> (demo)', place: 'A & B "hall"', starts_at: T0,
      photo_url: 'javascript:alert(1)',
    }, DEMO_ORGS.kasih, 'kasih-admin', T0);
    const svg = (await s.get(`/p/${p.id}/card.svg`)).text;
    assert.ok(!svg.includes('<script>'));
    assert.ok(!svg.includes('javascript:'), 'unsafe photo left off');
    const page = (await s.get(`/p/${p.id}`)).text;
    assert.ok(!page.includes('<script>alert'));
  } finally { s.close(); }
});
