'use strict';
// S7 · Nebius rewrite of the alert text (spec Req 8.3–8.7).
//
// The incidents store (S5/S6) already sends the fixed EN/BM template to the inbox and the
// mosque queue at the same time (Req 8.2). This module then, without blocking anything:
//   1. sends ONLY the fact set + the template to Nebius,
//   2. checks the answer (no new facts, no injuries/severity, "not confirmed" kept, time/accuracy kept),
//   3. on success calls incidents.setAiText() — same entry, no new notification (Req 8.3),
//   4. on failure / timeout (NOTIFY_AI_TIMEOUT_S) / no key keeps the template (Req 8.5).
// Every attempt is an incident_deliveries row: kind 'ai_update', language_source 'ai',
// result 'delivered' | 'failed: <reason>' | 'skipped: <reason>' (Req 8.6).
//
// Covers alerts from the worker (R1/R2) and from S2 "Get help now" / manual SOS, and
// re-runs when a reason is added (the store puts the template back in that case).

const incidents = require('../incidents/store');

const FORBIDDEN = [
  /crash\s+(is|was|has\s+been)\s+confirmed/i,
  /(?<!not\s+a\s+)confirmed\s+crash/i,
  /kemalangan\s+(telah|sudah)\s+disahkan/i,
  /injur|cedera|luka/i,
  /serious|severe|critical|parah|teruk|kritikal/i,
  /dead|died|death|meninggal|maut/i,
  /999|ambulance|ambulans|police|polis/i,
];

const SYSTEM_PROMPT = [
  'You rewrite a safety alert sent to a family member of a driver in Malaysia.',
  'You receive a JSON fact set and the current template text. Use ONLY these facts.',
  'Write short, calm, clear text in English ("en") and natural Bahasa Melayu ("bm").',
  'Rules:',
  '- Do NOT add any fact, cause, injury, severity, or advice that is not in the input.',
  '- Never say a crash happened or is confirmed. Do not mention 999, ambulance or police.',
  '- If kind is "auto": en MUST contain "A crash has not been confirmed." and bm MUST contain "Kemalangan belum disahkan."',
  '- If a location is given: keep the time and the accuracy number exactly, and keep "This is not a crash site." / "Ini bukan lokasi kemalangan."',
  '- If no location is given, say no location was received.',
  '- Keep the driver name exactly. Say the mosque team was told at the same time.',
  '- Each text under 400 characters.',
  'Return JSON only: {"en": "...", "bm": "..."}',
].join('\n');

function factsForModel(row) {
  const f = JSON.parse(row.facts || '{}');
  const fix = f.last_fix;
  // No driver-typed description or battery/signal context: the text goes to more than one view.
  return {
    kind: row.kind,
    driver_name: f.driver_name,
    reasons: f.reasons,
    location_received: Boolean(fix),
    last_update_myt: fix ? f.last_update_myt : null,
    accuracy_m: fix && fix.accuracy_m != null ? Math.round(fix.accuracy_m) : null,
    template: { en: row.text_en, bm: row.text_bm },
  };
}

function parseModelJson(content) {
  const s = String(content).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const obj = JSON.parse(s);
  if (!obj || typeof obj !== 'object') throw new Error('not an object');
  return obj;
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function hasToken(s, tok) { return new RegExp(`(^|[^0-9A-Za-z])${escapeRe(tok)}(?![0-9A-Za-z])`).test(s); }

// Returns null if OK, else a short reason.
function validate(out, facts) {
  for (const lang of ['en', 'bm']) {
    const s = out[lang];
    if (typeof s !== 'string' || !s.trim()) return `missing ${lang}`;
    if (s.length > 600) return `${lang} too long`;
    for (const re of FORBIDDEN) if (re.test(s)) return `${lang} has forbidden wording`;
    if (facts.driver_name && !s.includes(facts.driver_name)) return `${lang} dropped driver name`;
    if (facts.location_received) {
      const hhmm = facts.last_update_myt && facts.last_update_myt.slice(0, 5);
      if (hhmm && !s.includes(hhmm)) return `${lang} dropped time`;
      if (facts.accuracy_m != null && !hasToken(s, String(facts.accuracy_m))) return `${lang} dropped accuracy`;
    }
  }
  if (facts.kind === 'auto') {
    if (!/not\s+(been\s+)?confirmed/i.test(out.en)) return 'en missing "not confirmed"';
    if (!/belum\s+disahkan/i.test(out.bm)) return 'bm missing "belum disahkan"';
  }
  if (facts.location_received) {
    if (!/not\s+a\s+crash\s+site/i.test(out.en)) return 'en missing "not a crash site"';
    if (!/bukan\s+lokasi\s+kemalangan/i.test(out.bm)) return 'bm missing "bukan lokasi kemalangan"';
  }
  return null;
}

function shortError(err) {
  return String((err && err.message) || err).replace(/Bearer\s+\S+/gi, 'Bearer ***').slice(0, 120);
}

function withTimeout(fn, ms) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { ctrl.abort(); reject(new Error(`timeout after ${ms / 1000} s`)); }, ms);
  });
  return Promise.race([fn(ctrl.signal), timeout]).finally(() => clearTimeout(timer));
}

function createAiText({ db, clock, config, nebius }) {
  const attempted = new Map();   // incident id → template text_en already tried
  const inFlight = new Set();

  function log(row, result) {
    db.prepare(`INSERT INTO incident_deliveries (incident_id, at, channel, recipient, kind, language_source, result)
                VALUES (?, ?, 'inbox', ?, 'ai_update', 'ai', ?)`)
      .run(row.id, clock.now(), row.contact_name || 'Contact', result);
  }

  // Never throws. Resolves { ok, result }.
  async function enhance(id) {
    const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
    if (!row || row.text_source !== 'template' || row.coord_status === 'resolved') return { ok: false, result: 'not needed' };
    if (inFlight.has(id) || attempted.get(id) === row.text_en) return { ok: false, result: 'already tried' };
    attempted.set(id, row.text_en);

    if (!nebius || !nebius.configured) {
      log(row, 'skipped: NEBIUS_API_KEY not set');
      return { ok: false, result: 'skipped' };
    }
    inFlight.add(id);
    try {
      const facts = factsForModel(row);
      const content = await withTimeout((signal) => nebius.chat([
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify(facts) },
      ], { signal }), Number(config.NOTIFY_AI_TIMEOUT_S) * 1000);
      let out;
      try { out = parseModelJson(content); } catch { throw new Error('malformed JSON from model'); }
      const bad = validate(out, facts);
      if (bad) throw new Error(`rejected: ${bad}`);
      // Don't overwrite if the alert changed while we waited (e.g. a reason was added).
      const cur = db.prepare('SELECT text_en, text_source FROM incidents WHERE id = ?').get(id);
      if (!cur || cur.text_source !== 'template' || cur.text_en !== row.text_en) {
        log(row, 'failed: alert changed during AI call');
        return { ok: false, result: 'stale' };
      }
      incidents.setAiText(db, id, out.en.trim(), out.bm.trim(), clock.now());
      log(row, 'delivered');
      return { ok: true, result: 'delivered' };
    } catch (err) {
      const e = shortError(err);
      try { log(row, 'failed: ' + e); } catch { /* logging must not break alerts */ }
      console.warn(`S7: kept template for ${id} (${e})`);
      return { ok: false, result: 'failed' };
    } finally {
      inFlight.delete(id);
    }
  }

  // Finds open alerts still on template text that haven't been tried in this form.
  function scan() {
    const rows = db.prepare(`SELECT id, text_en FROM incidents WHERE text_source = 'template' AND coord_status != 'resolved'`).all();
    return Promise.all(rows.filter((r) => attempted.get(r.id) !== r.text_en && !inFlight.has(r.id)).map((r) => enhance(r.id)));
  }

  let timer = null;
  return {
    enhance,
    scan,
    start(intervalMs = 2000) { timer = setInterval(() => { scan().catch(() => {}); }, intervalMs); return this; },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
}

module.exports = { createAiText, validate, parseModelJson, factsForModel, SYSTEM_PROMPT };
