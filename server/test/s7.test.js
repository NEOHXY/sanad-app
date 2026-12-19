'use strict';
// S7 · Nebius alert text. No network: the Nebius client gets a fake fetch.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createClock } = require('../src/clock');
const incidents = require('../incidents/store');
const { createNebiusClient } = require('../src/nebius');
const { createAiText, validate, factsForModel } = require('../src/aiText');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);   // 13:00:00 MYT
const config = { NOTIFY_AI_TIMEOUT_S: 0.2 };

function setup({ kind = 'auto', fix = true } = {}) {
  const db = openDb(':memory:');
  const clock = createClock(() => T0);
  const { incident } = incidents.createAlert(db, {
    tripId: 'trip-1', episodeKey: 'ep1', kind,
    reasons: kind === 'auto' ? ['R2: abnormal motion then silence'] : [],
    driverName: 'Aina (demo)', contactName: 'Mum (demo)',
    lastFix: fix ? { lat: 2.2741, lng: 102.2486, accuracy_m: 15, captured_at: T0 - 60_000 } : null,
  }, T0);
  return { db, clock, id: incident.id };
}

function fakeFetch(reply) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
    if (typeof reply === 'function') return reply(init);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: reply } }] }) };
  };
  fn.calls = calls;
  return fn;
}

const GOOD = JSON.stringify({
  en: 'Please check on Aina (demo). Her phone may have lost connection after a sudden stop. A crash has not been confirmed. Last known spot at 12:59 MYT, within about 15 m. This is not a crash site. The mosque team was told at the same time.',
  bm: 'Sila hubungi Aina (demo). Telefonnya mungkin terputus selepas berhenti mengejut. Kemalangan belum disahkan. Lokasi terakhir pada 12:59 MYT, dalam lingkungan 15 m. Ini bukan lokasi kemalangan. Pasukan masjid dimaklumkan pada masa yang sama.',
});

const row = (db, id) => db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
const aiLog = (db, id) => db.prepare("SELECT result, language_source FROM incident_deliveries WHERE incident_id = ? AND kind = 'ai_update'").all(id);

test('template goes to inbox and mosque queue before any AI call', () => {
  const { db, id } = setup();
  const d = db.prepare("SELECT channel, kind, language_source FROM incident_deliveries WHERE incident_id = ? ORDER BY id").all(id);
  assert.deepEqual(d.map((x) => x.channel), ['inbox', 'coordinator_queue']);
  assert.ok(d.every((x) => x.kind === 'initial' && x.language_source === 'template'));
  assert.equal(row(db, id).text_source, 'template');
});

test('AI success updates the same entry, logs it, and is tried once', async () => {
  const { db, clock, id } = setup();
  const f = fakeFetch(GOOD);
  const ai = createAiText({ db, clock, config, nebius: createNebiusClient({ apiKey: 'test-key', fetchImpl: f }) });
  assert.deepEqual(await ai.enhance(id), { ok: true, result: 'delivered' });
  const r = row(db, id);
  assert.equal(r.text_source, 'ai');
  assert.match(r.text_en, /not been confirmed/);
  assert.deepEqual(aiLog(db, id), [{ result: 'delivered', language_source: 'ai' }]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM incident_deliveries WHERE incident_id = ? AND kind = 'initial'").get(id).n, 2);
  // Only the fact set + template were sent; no driver description or battery context.
  const sent = JSON.parse(f.calls[0].body.messages[1].content);
  assert.deepEqual(Object.keys(sent).sort(), ['accuracy_m', 'driver_name', 'kind', 'last_update_myt', 'location_received', 'reasons', 'template']);
  await ai.scan();
  assert.equal(f.calls.length, 1);
});

test('no key: template kept, skipped is logged', async () => {
  const { db, clock, id } = setup();
  const ai = createAiText({ db, clock, config, nebius: createNebiusClient({}) });
  await ai.enhance(id);
  assert.equal(row(db, id).text_source, 'template');
  assert.deepEqual(aiLog(db, id), [{ result: 'skipped: NEBIUS_API_KEY not set', language_source: 'ai' }]);
});

test('timeout keeps the template and logs failed', async () => {
  const { db, clock, id } = setup();
  const hang = fakeFetch((init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))));
  const ai = createAiText({ db, clock, config, nebius: createNebiusClient({ apiKey: 'k', fetchImpl: hang }) });
  const started = Date.now();
  await ai.enhance(id);
  assert.ok(Date.now() - started < 2000);
  assert.equal(row(db, id).text_source, 'template');
  assert.match(aiLog(db, id)[0].result, /^failed: timeout/);
});

test('HTTP error and malformed JSON keep the template', async () => {
  for (const reply of [() => ({ ok: false, status: 500, json: async () => ({}) }), 'not json at all']) {
    const { db, clock, id } = setup();
    const ai = createAiText({ db, clock, config, nebius: createNebiusClient({ apiKey: 'k', fetchImpl: fakeFetch(reply) }) });
    await ai.enhance(id);
    assert.equal(row(db, id).text_source, 'template');
    assert.match(aiLog(db, id)[0].result, /^failed: /);
    assert.doesNotMatch(aiLog(db, id)[0].result, /Bearer|k$/);
  }
});

test('AI text that confirms a crash, adds injuries, or drops numbers is rejected', async () => {
  const good = JSON.parse(GOOD);
  const bads = [
    { ...good, en: good.en.replace('A crash has not been confirmed.', 'The crash has been confirmed.') },
    { ...good, en: good.en + ' She may be injured.' },
    { ...good, bm: good.bm.replace('15 m', 'beberapa meter') },
    { ...good, en: good.en.replace('12:59', 'about 1pm') },
    { ...good, en: good.en + ' Call 999 now.' },
    { en: good.en },
  ];
  for (const bad of bads) {
    const { db, clock, id } = setup();
    const ai = createAiText({ db, clock, config, nebius: createNebiusClient({ apiKey: 'k', fetchImpl: fakeFetch(JSON.stringify(bad)) }) });
    await ai.enhance(id);
    assert.equal(row(db, id).text_source, 'template', JSON.stringify(bad).slice(0, 80));
    assert.match(aiLog(db, id)[0].result, /^failed: (rejected|malformed)/);
  }
});

test('manual "Get help now" without a fix: no "not confirmed" needed, no-location text required facts only', () => {
  const { db, id } = setup({ kind: 'manual', fix: false });
  const facts = factsForModel(row(db, id));
  assert.equal(facts.location_received, false);
  assert.equal(validate({ en: 'Aina (demo) asked for help. No location received. The mosque team was told.', bm: 'Aina (demo) meminta bantuan. Tiada lokasi diterima.' }, facts), null);
});

test('a reason added while the AI call runs is not overwritten', async () => {
  const { db, clock, id } = setup();
  let release;
  const slow = fakeFetch(() => new Promise((res) => { release = () => res({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: GOOD } }] }) }); }));
  const ai = createAiText({ db, clock, config: { NOTIFY_AI_TIMEOUT_S: 5 }, nebius: createNebiusClient({ apiKey: 'k', fetchImpl: slow }) });
  const p = ai.enhance(id);
  await new Promise((r) => setImmediate(r));
  incidents.createAlert(db, { tripId: 'trip-1', episodeKey: 'ep1', kind: 'auto', reasons: ['R1: possible impact, no cancellation received'] }, T0 + 1000);
  release();
  assert.equal((await p).result, 'stale');
  assert.equal(row(db, id).text_source, 'template');
});

test('scan picks up alerts created by any path (worker or S2 help)', async () => {
  const { db, clock, id } = setup({ kind: 'manual' });
  const f = fakeFetch(JSON.stringify({
    en: 'Aina (demo) asked for help. Last known spot at 12:59 MYT, within about 15 m. This is not a crash site. The mosque team was told at the same time.',
    bm: 'Aina (demo) meminta bantuan. Lokasi terakhir pada 12:59 MYT, dalam lingkungan 15 m. Ini bukan lokasi kemalangan. Pasukan masjid dimaklumkan.',
  }));
  const ai = createAiText({ db, clock, config, nebius: createNebiusClient({ apiKey: 'k', fetchImpl: f }) });
  await ai.scan();
  assert.equal(row(db, id).text_source, 'ai');
  assert.equal(f.calls[0].auth, 'Bearer k');
  assert.match(f.calls[0].url, /tokenfactory\.nebius\.com\/v1\/chat\/completions$/);
});
