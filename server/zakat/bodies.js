// T15: state zakat bodies that Sanad links to. Sanad never holds Zakat money:
// every Zakat button opens the body's own page.
//
// A real body is shown only once someone has checked its links on the body's
// own site and filled in `source` and `checked_on`. Until then it stays in
// CANDIDATES and is hidden. The demo body points at a local stand-in page that
// is clearly marked "(demo)".

const DEMO_BODY = {
  id: 'demo',
  name: 'Lembaga Zakat Negeri Contoh (demo)',
  state: 'Demo state',
  demo: true,
  links: {
    home: '/zakat/demo-body/demo',
    pay: '/zakat/demo-body/demo/pay',
    asnaf: '/zakat/demo-body/demo/asnaf',
    calculator: '/zakat/demo-body/demo/calculator',
  },
  // A made-up figure for the demo only. Not the real nisab of any state.
  nisab: { amount_rm: 20000, label: 'Demo value, not a real nisab', source: null, checked_on: null },
  source: null,
  checked_on: null,
};

// Fill in after checking on the body's own site, then move to VERIFIED.
// TODO verify: which state body to show for the demo (for example Pusat Zakat
// Melaka), its pay and asnaf pages, and how it sets the nisab.
const CANDIDATES = [
  {
    id: 'melaka',
    name: 'Pusat Zakat Melaka',
    state: 'Melaka',
    demo: false,
    links: { home: null, pay: null, asnaf: null, calculator: null }, // TODO verify
    nisab: null, // TODO verify: the body sets it; never guess
    source: null,
    checked_on: null,
  },
];

// Real bodies whose links someone has checked. Empty until then.
const VERIFIED = [];

const LINK_KEYS = ['home', 'pay', 'asnaf'];

// Returns a list of problems; empty means the body may be shown.
function problems(body) {
  const out = [];
  if (!body || !body.id || !body.name) return ['missing id or name'];
  for (const k of LINK_KEYS) {
    const url = body.links && body.links[k];
    if (!url) { out.push(`missing ${k} link`); continue; }
    if (body.demo) {
      if (!url.startsWith('/zakat/demo-body/')) out.push(`demo ${k} link must stay on the demo stand-in page`);
    } else {
      let u;
      try { u = new URL(url); } catch { out.push(`${k} link is not a full URL`); continue; }
      if (u.protocol !== 'https:') out.push(`${k} link must be https`);
    }
  }
  if (!body.demo) {
    if (!body.source) out.push('missing source');
    if (!body.checked_on) out.push('missing checked_on');
    if (/\(demo\)/.test(body.name)) out.push('a real body must not be named (demo)');
  } else if (!/\(demo\)/.test(body.name)) {
    out.push('a demo body must be named (demo)');
  }
  if (body.nisab && body.nisab.amount_rm != null) {
    if (!(Number(body.nisab.amount_rm) > 0)) out.push('nisab must be a positive amount');
    if (!body.demo && (!body.nisab.source || !body.nisab.checked_on)) out.push('nisab needs a source and checked_on');
  }
  return out;
}

// What the app may show. Bodies with any problem are left out.
function listBodies({ includeDemo = true, verified = VERIFIED } = {}) {
  const all = [...verified, ...(includeDemo ? [DEMO_BODY] : [])];
  return all.filter(b => problems(b).length === 0).map(publicBody);
}

function publicBody(b) {
  return {
    id: b.id, name: b.name, state: b.state, demo: !!b.demo,
    links: { ...b.links },
    nisab: b.nisab && b.nisab.amount_rm != null
      ? { amount_rm: Number(b.nisab.amount_rm), label: b.nisab.label || null, source: b.nisab.source || null, checked_on: b.nisab.checked_on || null }
      : null,
    source: b.source || null,
    checked_on: b.checked_on || null,
  };
}

module.exports = { DEMO_BODY, CANDIDATES, VERIFIED, problems, listBodies };
