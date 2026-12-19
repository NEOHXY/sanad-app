// T15: Zakat and Sadaqah (UI row 3). Read-only routes: Sanad never takes
// Zakat money, so this router has no route that accepts a payment.
//
//   const zakat = require('./zakat/router');
//   app.use(zakat({ programs: t14Programs }));   // T14's programs service
//
// Without `programs`, a "(demo)" stub stands in until T14 lands.

const path = require('path');
const express = require('express');
const bodies = require('./bodies');
const { estimateSavings } = require('./estimate');
const { createStub } = require('./programs-stub');

const ORGANISER_TYPES = new Set(['verified_ngo', 'mosque_group', 'community_group']);

module.exports = function zakatRouter({ programs, includeDemo = true, verified } = {}) {
  const r = express.Router();
  const source = programs || createStub();
  const list = () => bodies.listBodies({ includeDemo, verified });

  r.get('/zakat', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'zakat.html')));
  r.use('/zakat-assets', express.static(path.join(__dirname, 'public')));

  r.get('/api/zakat/bodies', (_q, s) => s.json({ bodies: list() }));

  // GET so nothing is ever posted: the estimate needs no record.
  r.get('/api/zakat/estimate', (q, s) => {
    const body = q.query.body ? list().find(b => b.id === q.query.body) : null;
    if (q.query.body && !body) return s.status(404).json({ error: 'unknown zakat body' });
    const nisab = q.query.nisab !== undefined && q.query.nisab !== '' ? q.query.nisab : body && body.nisab ? body.nisab.amount_rm : null;
    const result = estimateSavings({ savings: q.query.savings, nisab, heldFullYear: q.query.held !== 'no' });
    if (result.status === 'invalid') return s.status(400).json(result);
    s.json({
      ...result,
      nisab_from: q.query.nisab ? 'you' : body && body.nisab ? body.id : null,
      body: body ? { id: body.id, name: body.name, demo: body.demo, calculator: body.links.calculator || body.links.home, pay: body.links.pay } : null,
    });
  });

  // Sadaqah for flood families, from T14 programs. Never labelled as Zakat.
  r.get('/api/zakat/sadaqah', (_q, s) => {
    let items = [];
    try { items = source.list({ purpose: 'sadaqah' }) || []; } catch (e) { return s.status(502).json({ error: 'programs unavailable' }); }
    s.json({ from_stub: !!source.stub, programs: items.map(cleanProgram).filter(Boolean) });
  });

  // Stand-in for a state body's own site, for the demo only.
  r.get('/zakat/demo-body/:id/:page?', (q, s) => {
    const b = list().find(x => x.id === q.params.id && x.demo);
    if (!b) return s.status(404).send('Not found');
    s.sendFile(path.join(__dirname, 'public', 'demo-body.html'));
  });

  return r;
};

function cleanProgram(p) {
  if (!p || !p.id || !p.title || !p.link) return null;
  if (!ORGANISER_TYPES.has(p.organiser_type)) return null;
  if (!(p.link.startsWith('/programs/') || p.link.startsWith('https://'))) return null;
  const num = v => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    id: String(p.id), title: String(p.title), organiser: String(p.organiser || ''),
    organiser_type: p.organiser_type, situation: p.situation || null,
    goal_rm: num(p.goal_rm), raised_rm: num(p.raised_rm), simulated: p.simulated !== false,
    link: p.link, kind: 'sadaqah',
  };
}
