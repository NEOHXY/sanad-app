// Express routes for T14: programs, giving and QR receipts.
// Mount in the S1/T0 server:
//   const programs = require('./programs/router');
//   app.use(programs({ db, now: () => clock.now(), getActor: req => t1.actor(req) }));
//
// Live updates: GET /api/programs/stream is a Server-Sent Events stream. Every
// pledge, scan or sign-up pushes the program's new totals to every open phone.

const path = require('path');
const { EventEmitter } = require('events');
const express = require('express');
const QRCode = require('qrcode');
const store = require('./store');
const access = require('./access');

module.exports = function programsRouter({ db, now = () => Date.now(), getActor = access.demoActor, demoRoutes = false }) {
  store.ensureSchema(db);
  const bus = new EventEmitter();
  bus.setMaxListeners(0);
  const changed = programId => bus.emit('program', store.getProgram(db, programId));

  const r = express.Router();
  r.use(express.json());

  // Pages
  r.get('/programs', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'programs.html')));
  r.get('/receipt', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'receipt.html')));
  r.get('/dropoff', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'dropoff.html')));
  r.use('/programs-assets', express.static(path.join(__dirname, 'public')));

  // ----- Read -----
  r.get('/api/programs', (q, s) => s.json({ now: now(), programs: store.listPrograms(db, { kind: q.query.kind }) }));

  r.get('/api/programs/stream', (q, s) => {
    s.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    s.flushHeaders();
    s.write('retry: 3000\n\n');
    const send = p => s.write(`event: program\ndata: ${JSON.stringify(p)}\n\n`);
    bus.on('program', send);
    const ping = setInterval(() => s.write(': ping\n\n'), 25000);
    q.on('close', () => { clearInterval(ping); bus.off('program', send); });
  });

  r.get('/api/programs/:id', wrap((q, s) => {
    const p = store.getProgram(db, q.params.id);
    if (!p) return s.status(404).json({ error: 'program_not_found' });
    s.json({ now: now(), program: p });
  }));

  r.get('/api/programs/:id/card', wrap((q, s) => s.json(store.shareCard(db, q.params.id, now()))));

  // ----- Publish (organisations only; money needs a verified org admin) -----
  r.post('/api/programs', wrap((q, s) => {
    const b = q.body || {};
    const actor = getActor(q);
    const ok = access.checkPublish(actor, b.org_id, store.takesMoney(b));
    if (!ok.ok) return s.status(ok.status).json({ error: ok.error });
    const p = store.createProgram(db, b, ok.org, actor.id, now());
    bus.emit('program', p);
    s.status(201).json({ program: p });
  }));

  // ----- Give (anyone, no sign-in needed) -----
  r.post('/api/programs/:id/pledges', wrap(async (q, s) => {
    const { pledge, token } = store.createPledge(db, q.params.id, q.body || {}, now());
    changed(q.params.id);
    s.status(201).json({ receipt: { ...pledge, qr: store.qrPayload(pledge.id, token) }, token,
      receipt_url: `/receipt?id=${encodeURIComponent(pledge.id)}&t=${token}` });
  }));

  r.post('/api/programs/:id/join', wrap((q, s) => {
    const actor = getActor(q);
    const b = q.body || {};
    const person = actor ? actor.id : b.device_id;
    const out = store.joinProgram(db, q.params.id, person, actor ? actor.name : b.name, now());
    changed(q.params.id);
    s.json(out);
  }));

  // ----- Receipt (the giver, with their token) -----
  r.get('/api/receipts/:id', wrap((q, s) => s.json({ receipt: store.getReceipt(db, q.params.id, q.query.t) })));

  r.get('/api/receipts/:id/qr.svg', wrap(async (q, s) => {
    const rec = store.getReceipt(db, q.params.id, q.query.t);
    const svg = await QRCode.toString(rec.qr, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    s.type('image/svg+xml').set('cache-control', 'no-store').send(svg);
  }));

  // ----- Drop-off desk (the program's own organisation) -----
  const memberOf = q => orgId => access.checkOrgMember(getActor(q), orgId);
  const actorName = q => (getActor(q) || {}).name || 'Organisation';

  r.post('/api/dropoff/scan', wrap((q, s) => {
    const out = store.scanAtDropoff(db, (q.body || {}).code, memberOf(q), actorName(q), now());
    if (!out.already) changed(out.receipt.program.id);
    s.json(out);
  }));

  r.post('/api/dropoff/pledges/:id/given', wrap((q, s) => {
    const out = store.markGiven(db, q.params.id, memberOf(q), actorName(q), (q.body || {}).note, now());
    if (!out.already) changed(out.receipt.program.id);
    s.json(out);
  }));

  r.get('/api/dropoff/programs/:id/pledges', wrap((q, s) => {
    const p = store.getProgram(db, q.params.id);
    if (!p) return s.status(404).json({ error: 'program_not_found' });
    const ok = access.checkOrgMember(getActor(q), p.organiser.id);
    if (!ok.ok) return s.status(ok.status).json({ error: ok.error });
    s.json({ pledges: store.listPledgesForOrg(db, p.id) });
  }));

  if (demoRoutes) {
    r.post('/api/demo/programs/seed', wrap((_q, s) => s.json({ programs: seed(db, now()) })));
  }

  return r;
};

// Fictional demo programs. All names end in "(demo)"; amounts are made up.
function seed(db, t) {
  if (store.listPrograms(db).length) return store.listPrograms(db);
  const A = access.DEMO_ACTORS;
  const day = 24 * 3600 * 1000;
  store.createProgram(db, {
    kind: 'fundraising', title: 'Flood relief for Taman Rimbun (demo)',
    summary: 'Food and blankets for families at the relief centre.', purpose: 'Food packs, blankets and hygiene kits.',
    place: 'Taman Rimbun relief centre (demo)', goal_rm: 5000, photo_url: '/programs-assets/demo-flood.svg',
    items: [
      { key: 'rice', needed: 40, unit: '5 kg bag' }, { key: 'oil', needed: 30, unit: 'bottle' },
      { key: 'blanket', needed: 25, unit: 'piece' }, { key: 'hygiene_kit', needed: 20, unit: 'kit' },
    ],
  }, A['kasih-admin'].orgs[0], 'kasih-admin', t);
  store.createProgram(db, {
    kind: 'volunteering', title: 'Clean-up after the flood (demo)', place: 'Surau Taman Rimbun (demo)',
    starts_at: t + 2 * day, volunteers_needed: 15, summary: 'Bring gloves and boots.',
  }, A['surau-admin'].orgs[0], 'surau-admin', t);
  store.createProgram(db, {
    kind: 'charity', title: 'Iftar for relief volunteers (demo)', place: 'Dewan Taman Rimbun (demo)',
    starts_at: t + 5 * day, theme: 'Thank you night', details: 'Dinner for volunteers and their families.',
    items: [{ key: 'water', needed: 50, unit: 'carton' }],
  }, A['rimbun-admin'].orgs[0], 'rimbun-admin', t);
  return store.listPrograms(db);
}

function wrap(fn) {
  return async (q, s) => {
    try { await fn(q, s); } catch (e) {
      const body = { error: e.status ? e.message : 'server_error' };
      if (e.still_needed != null) body.still_needed = e.still_needed;
      if (!e.status) console.error(e);
      s.status(e.status || 500).json(body);
    }
  };
}
