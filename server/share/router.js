// Express routes for T16: share cards.
// Mount in the server:
//   app.use(require('../share/router')({ db, now }));
//
// Reads T14's tables (server/programs); makes them if they're not there yet.
// No caching anywhere: every card is made from the program's data at that moment.

const fs = require('fs');
const path = require('path');
const express = require('express');
const programs = require('../programs/store');
const { buildCard, cardSvg, cardPng, esc } = require('./store');

const PAGE = fs.readFileSync(path.join(__dirname, 'public', 'share.html'), 'utf8');

module.exports = function shareRouter({ db, now = () => Date.now(), baseUrl = process.env.SANAD_PUBLIC_URL || '' }) {
  programs.ensureSchema(db);
  const r = express.Router();

  // The link needs a real web address (TODO decide). Until then, use the host that was asked.
  const base = q => (baseUrl || `${q.protocol}://${q.get('host')}`).replace(/\/$/, '');
  const card = q => buildCard(db, q.params.id, now(), { baseUrl: base(q), language: q.query.lang });
  const noStore = s => s.set('cache-control', 'no-store');

  const handle = fn => (q, s) => {
    try { noStore(s); fn(q, s); } catch (e) {
      if (e.status) return s.status(e.status).json({ error: e.message });
      throw e;
    }
  };

  r.use('/share-assets', express.static(path.join(__dirname, 'public')));

  // Card data for the app (Share sheet, Copy link, Save image).
  r.get('/api/share/:id', handle((q, s) => s.json({ card: card(q) })));

  // The image as SVG (sharp at any size, for the app and the page).
  r.get('/p/:id/card.svg', handle((q, s) => {
    s.type('image/svg+xml');
    if (q.query.download) s.attachment(`sanad-${q.params.id}.svg`);
    s.send(cardSvg(card(q)));
  }));

  // The same card as a PNG: link previews (WhatsApp, Facebook, Threads don't show SVG), Instagram and Save image.
  r.get('/p/:id/card.png', handle((q, s) => {
    const png = cardPng(card(q));
    s.type('image/png');
    if (q.query.download) s.attachment(`sanad-${q.params.id}.png`);
    s.send(png);
  }));

  // The public link. Open Graph tags give WhatsApp, Telegram, Facebook and Threads a preview.
  r.get('/p/:id', (q, s) => {
    noStore(s);
    let c;
    try { c = card(q); } catch (e) {
      if (e.status === 404) return s.status(404).type('html').send('<!doctype html><meta charset="utf-8"><title>Sanad</title><p>Program not found. / Program tidak dijumpai.</p>');
      throw e;
    }
    const description = [c.organiser_line, c.verified_label, ...c.lines.slice(0, 2)].join(' · ');
    const html = PAGE
      .replace(/{{lang}}/g, c.lang)
      .replace(/{{title}}/g, esc(c.title))
      .replace(/{{description}}/g, esc(description))
      .replace(/{{link}}/g, esc(c.link))
      .replace(/{{image}}/g, esc(c.image_url))
      .replace(/{{program_url}}/g, esc(c.program_url))
      .replace(/{{open}}/g, esc(c.open_label))
      .replace(/{{card_json}}/g, JSON.stringify({ id: c.id, title: c.title, link: c.link, image: c.image_url, lang: c.lang })
        .replace(/</g, '\\u003c'));
    s.type('html').send(html);
  });

  return r;
};
