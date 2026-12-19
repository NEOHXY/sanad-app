// T16: share cards (UI 2.9). Built on T14's program records (server/programs).
//
// Every card is made at the moment it is asked for, from programs/store.shareCard,
// so a card shared to WhatsApp shows the same amount as the app at that moment.
// Nothing here stores, rounds up or makes up a figure: a number only appears if
// it is in the program's record (goal, raised, items, volunteers).

const fs = require('fs');
const path = require('path');
const programs = require('../programs/store');

const TEXT = {
  en: {
    fundraising: 'Fundraising', volunteering: 'Volunteering', charity: 'Charity event',
    raised: 'raised', of: 'of', goal: 'Goal', pledged: 'pledged', needed: 'needed',
    people_needed: 'people needed', joined: 'joined', place: 'Place', when: 'When', theme: 'Theme',
    organiser: 'Organiser', verified: 'Verified organisation', not_verified: 'Community group · not verified',
    as_of: 'As of', open: 'Open in Sanad', simulated: 'Demo data. Simulated payments, no real money.',
  },
  bm: {
    fundraising: 'Kutipan dana', volunteering: 'Sukarelawan', charity: 'Acara amal',
    raised: 'terkumpul', of: 'daripada', goal: 'Sasaran', pledged: 'diikrar', needed: 'diperlukan',
    people_needed: 'orang diperlukan', joined: 'sertai', place: 'Tempat', when: 'Bila', theme: 'Tema',
    organiser: 'Penganjur', verified: 'Organisasi disahkan', not_verified: 'Kumpulan komuniti · belum disahkan',
    as_of: 'Setakat', open: 'Buka dalam Sanad', simulated: 'Data demo. Bayaran simulasi, tiada wang sebenar.',
  },
};

function lang(l) { return l === 'bm' ? 'bm' : 'en'; }

function rm(sen) {
  return 'RM ' + (sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function when(ms) {
  if (!ms) return null;
  // Malaysia time, fixed so the server's own zone never changes the card.
  return new Date(ms).toLocaleString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// The card's content: the program's data plus the lines to print, in one language.
// Throws 404 (from programs/store) if there is no such program.
function buildCard(db, id, now, { baseUrl = '', language = 'en' } = {}) {
  const c = programs.shareCard(db, id, now);
  const L = lang(language);
  const t = TEXT[L];
  const lines = [];
  let bar = null;

  if (c.kind === 'fundraising') {
    if (c.goal_sen > 0) {
      lines.push(`${rm(c.raised_sen)} ${t.raised} ${t.of} ${rm(c.goal_sen)}`);
      bar = c.progress;
    }
    for (const i of c.items) lines.push(`${i.label[L] || i.key}: ${i.pledged} / ${i.needed} ${i.unit}`);
    if (!(c.goal_sen > 0) && c.items.length) bar = c.progress;
  } else if (c.kind === 'volunteering') {
    if (c.place) lines.push(`${t.place}: ${c.place}`);
    if (c.starts_at) lines.push(`${t.when}: ${when(c.starts_at)}`);
    lines.push(`${c.volunteers_needed} ${t.people_needed} · ${c.volunteers_joined} ${t.joined}`);
  } else {
    if (c.place) lines.push(`${t.place}: ${c.place}`);
    if (c.starts_at) lines.push(`${t.when}: ${when(c.starts_at)}`);
    if (c.theme) lines.push(`${t.theme}: ${c.theme}`);
    if (c.details) lines.push(c.details);
  }

  const link = `${baseUrl}/p/${encodeURIComponent(c.id)}`;
  return {
    ...c,
    lang: L,
    kind_label: t[c.kind],
    verified: !!(c.organiser && c.organiser.verified),
    verified_label: c.organiser && c.organiser.verified ? t.verified : t.not_verified,
    organiser_line: `${t.organiser}: ${c.organiser.name}`,
    lines,
    bar,
    as_of_label: `${t.as_of} ${when(now)} (MYT)`,
    simulated_label: t.simulated,
    open_label: t.open,
    link,
    program_url: `${baseUrl}/programs#c-${encodeURIComponent(c.id)}`,
    image_url: `${baseUrl}/p/${encodeURIComponent(c.id)}/card.png?lang=${L}`,
    svg_url: `${baseUrl}/p/${encodeURIComponent(c.id)}/card.svg?lang=${L}`,
  };
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function cut(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

// Only photos served by us or over https go on the card.
function safePhoto(url) {
  if (!url) return null;
  return /^\/[^/]/.test(url) || /^https:\/\//.test(url) ? url : null;
}

// The image: 1080 × 1350 (Instagram portrait), Sanad logo at the top.
function cardSvg(card, { photoHref } = {}) {
  const W = 1080, H = 1350;
  const green = '#0f766e';
  const photo = photoHref !== undefined ? photoHref : safePhoto(card.photo_url);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Roboto, Arial, sans-serif">`);
  out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  // Logo band
  out.push(`<rect width="${W}" height="120" fill="${green}"/>`);
  out.push(`<circle cx="90" cy="60" r="32" fill="#fff"/><text x="90" y="73" text-anchor="middle" font-size="38" font-weight="700" fill="${green}">S</text>`);
  out.push(`<text x="140" y="76" font-size="44" font-weight="700" fill="#fff">SANAD</text>`);
  out.push(`<text x="${W - 50}" y="74" text-anchor="end" font-size="30" fill="#fff">${esc(card.kind_label)}</text>`);
  let y = 120;
  if (photo) {
    out.push(`<image x="0" y="${y}" width="${W}" height="480" preserveAspectRatio="xMidYMid slice" href="${esc(photo)}" xlink:href="${esc(photo)}"/>`);
    y += 480;
  }
  y += 80;
  out.push(`<text x="60" y="${y}" font-size="54" font-weight="700" fill="#111">${esc(cut(card.title, 34))}</text>`);
  y += 56;
  out.push(`<text x="60" y="${y}" font-size="30" fill="#333">${esc(cut(card.organiser_line, 60))}</text>`);
  y += 48;
  out.push(`<rect x="60" y="${y - 32}" rx="20" width="${card.verified ? 420 : 620}" height="44" fill="${card.verified ? '#dcfce7' : '#e5e7eb'}"/>`);
  // The tick is drawn, not typed, so the label keeps its font in the PNG renderer.
  if (card.verified) out.push(`<path d="M80 ${y - 10} l8 8 l16 -18" stroke="#166534" stroke-width="4" fill="none" data-verified="1"/>`);
  out.push(`<text x="${card.verified ? 114 : 80}" y="${y}" font-size="26" fill="${card.verified ? '#166534' : '#374151'}">${esc(card.verified_label)}</text>`);
  y += 70;
  for (const line of card.lines.slice(0, 6)) {
    out.push(`<text x="60" y="${y}" font-size="36" fill="#111">${esc(cut(line, 50))}</text>`);
    y += 54;
  }
  if (card.bar != null) {
    const w = W - 120;
    out.push(`<rect x="60" y="${y}" width="${w}" height="28" rx="14" fill="#e5e7eb"/>`);
    out.push(`<rect x="60" y="${y}" width="${Math.round(w * Math.max(0, Math.min(1, card.bar)))}" height="28" rx="14" fill="${green}"/>`);
    y += 70;
  }
  out.push(`<text x="60" y="${H - 110}" font-size="26" fill="#555">${esc(card.as_of_label)}</text>`);
  out.push(`<text x="60" y="${H - 70}" font-size="24" fill="#777">${esc(card.simulated_label)}</text>`);
  out.push(`<text x="60" y="${H - 30}" font-size="26" fill="${green}">${esc(card.link)}</text>`);
  out.push('</svg>');
  return out.join('\n');
}

// The PNG of the same card, for link previews (WhatsApp, Facebook and Threads
// don't show SVG). The renderer can't fetch URLs, so a photo we serve from T14's
// assets is read from disk and put inline; any other photo is left off the PNG.
const PROGRAM_ASSETS = path.join(__dirname, '..', 'programs', 'public');
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

function localPhoto(url) {
  const m = /^\/programs-assets\/([\w.-]+)$/.exec(url || '');
  if (!m) return null;
  const file = path.join(PROGRAM_ASSETS, m[1]);
  const type = MIME[path.extname(file).toLowerCase()];
  if (!type || !fs.existsSync(file)) return null;
  return `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
}

let Resvg;
function cardPng(card) {
  Resvg = Resvg || require('@resvg/resvg-js').Resvg;
  const svg = cardSvg(card, { photoHref: localPhoto(card.photo_url) });
  return new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render().asPng();
}

module.exports = { buildCard, cardSvg, cardPng, esc, rm, TEXT };
