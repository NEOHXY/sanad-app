// T6: alerts outside the app, and 999.
// Builds on S5 (incidents/store: shared row, timeline, deliveries) and T18 (activity: push with off switches).
//
// - alertOutside(): push the alert to the family contact and the mosque team (T18 pushAlert),
//   and write one incident_deliveries row per person with the real result. Nothing is called "sent"
//   unless a phone accepted it.
// - helpStatus(): the driver's steps (UI 1.6), with "This does not mean help is on the way yet".
// - call999Card(): a script the PERSON reads to the operator, and a tel: link the person taps.
//   SANAD never places the call and never sends anything to 999.
// - logCall(): the family's call log (UI 1.8). "Safe" / "needs help" stay on S5 setContactStatus().

const incidents = require('../incidents/store');
const { fmtMyt } = require('../incidents/template');
const bridge = require('../activity/incidents');
const activity = require('../activity/store');

// The only number SANAD shows. It is a link for a person to tap, never something the server dials.
const EMERGENCY_TEL = 'tel:999';

function ensureSchema(db) {
  incidents.ensureSchema(db);
  activity.ensureSchema(db);
}

function rowOf(db, id) {
  const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
  if (!row) throw incidents.httpError(404, 'Not found');
  return row;
}

function delivery(db, incidentId, at, recipient, result) {
  db.prepare(`INSERT INTO incident_deliveries (incident_id, at, channel, recipient, kind, language_source, result)
              VALUES (?, ?, 'push', ?, 'initial', 'template', ?)`).run(incidentId, at, recipient, result);
}

/**
 * Push the alert outside the app. recipients: [{ personId, role: 'contact'|'mosque', lang? }].
 * driver (optional): { personId, lang } — keeps the driver's Activity item and status pushes in step.
 * Safe to call again: T18 sends each person the alert once, and a repeat writes no new delivery row.
 */
async function alertOutside(db, incidentId, { recipients = [], driver = null } = {}, now, sender) {
  const row = rowOf(db, incidentId);
  if (row.coord_status === 'resolved') throw incidents.httpError(409, 'Case is closed');
  const results = await bridge.pushAlert(db, incidentId, recipients, now, sender);
  const out = recipients.map((r, i) => ({ personId: r.personId, role: r.role, result: results[i].status }));
  const fresh = out.filter(o => o.result !== 'duplicate');
  for (const o of fresh) delivery(db, incidentId, now, `${o.role}:${o.personId}`, o.result);
  if (fresh.length) {
    incidents.addTimeline(db, incidentId, now, 'server', 'system', 'push_alert',
      fresh.map(o => `${o.role} ${o.result}`).join('; '));
  }
  if (driver && driver.personId) await bridge.syncDriver(db, incidentId, driver, now, sender);
  return { incident_id: incidentId, recipients: out };
}

const STEPS = ['sent', 'received', 'notified', 'responding'];
const TEXT = {
  en: {
    steps: { sent: 'Sent', received: 'Received', notified: 'Your contact and the mosque team notified', responding: 'Someone is responding' },
    not_yet: 'This does not mean help is on the way yet.',
    closed: 'Case closed.',
  },
  bm: {
    steps: { sent: 'Dihantar', received: 'Diterima', notified: 'Kenalan anda dan pasukan masjid dimaklumkan', responding: 'Ada yang sedang membantu' },
    not_yet: 'Ini belum bermakna bantuan sedang dalam perjalanan.',
    closed: 'Kes ditutup.',
  },
};
function tx(lang) { return TEXT[lang] || TEXT.en; }

/**
 * Driver's help status (UI 1.6): Sent → received → contact and mosque notified → someone responding.
 * "received": the alert is in the shared record (inbox / mosque queue rows).
 * "notified": a contact or mosque person acted, or a push reached a phone.
 * "responding": only once a volunteer is assigned. Until then the "not yet" line is shown.
 */
function helpStatus(db, incidentId, lang = 'en') {
  const row = rowOf(db, incidentId);
  const t = tx(lang);
  const ds = db.prepare('SELECT channel, result FROM incident_deliveries WHERE incident_id = ?').all(incidentId);
  const received = ds.some(d => d.result === 'delivered');
  const pushed = ds.some(d => d.channel === 'push' && d.result === 'sent');
  const seen = !!row.contact_status || row.coord_status !== 'new';
  const responding = row.coord_status === 'assigned' || !!row.volunteer_id || (row.coord_status === 'resolved' && !!row.volunteer);
  const done = { sent: true, received, notified: received && (pushed || seen), responding };
  let reached = 0;
  STEPS.forEach((s, i) => { if (done[s] && reached === i) reached = i + 1; });
  return {
    incident_id: incidentId,
    closed: row.coord_status === 'resolved',
    steps: STEPS.map((s, i) => ({ key: s, label: t.steps[s], done: i < reached })),
    current: STEPS[Math.max(0, reached - 1)],
    note: row.coord_status === 'resolved' ? t.closed : (responding ? null : t.not_yet),
  };
}

const CARD = {
  en: {
    title: 'Call 999: what to say',
    you_call: 'You place this call yourself. Sanad does not call 999.',
    intro: name => `I am calling about ${name}. They may need help.`,
    manual: name => `${name} asked for help through the Sanad app.`,
    auto: name => `${name}'s phone sent an automatic alert. A crash has NOT been confirmed.`,
    reasons: r => `Why the alert was sent: ${r}.`,
    spot: (at, acc, age, addr) => `Last known location at ${at}${acc}${addr}. That was ${age} ago. It is the last known spot, not a confirmed crash site.`,
    acc: m => `, accurate to about ${m} metres`,
    coords: (lat, lng) => `Coordinates: ${lat}, ${lng}.`,
    no_spot: 'No location was received.',
    unknown_age: 'an unknown time',
    close: 'Answer the operator\'s questions. Stay on the line until they tell you.',
    tap: 'Call 999',
  },
  bm: {
    title: 'Hubungi 999: apa yang perlu dikatakan',
    you_call: 'Anda sendiri yang membuat panggilan ini. Sanad tidak menghubungi 999.',
    intro: name => `Saya menelefon tentang ${name}. Dia mungkin memerlukan bantuan.`,
    manual: name => `${name} meminta bantuan melalui aplikasi Sanad.`,
    auto: name => `Telefon ${name} menghantar amaran automatik. Kemalangan BELUM disahkan.`,
    reasons: r => `Sebab amaran dihantar: ${r}.`,
    spot: (at, acc, age, addr) => `Lokasi terakhir diketahui pada ${at}${acc}${addr}. Itu ${age} yang lalu. Ini lokasi terakhir diketahui, bukan lokasi kemalangan yang disahkan.`,
    acc: m => `, ketepatan kira-kira ${m} meter`,
    coords: (lat, lng) => `Koordinat: ${lat}, ${lng}.`,
    no_spot: 'Tiada lokasi diterima.',
    unknown_age: 'masa yang tidak diketahui',
    close: 'Jawab soalan operator. Jangan letak telefon sehingga diberitahu.',
    tap: 'Hubungi 999',
  },
};

function ageText(s, lang) {
  if (s == null) return null;
  const bm = lang === 'bm';
  if (s < 60) return bm ? `${s} saat` : `${s} seconds`;
  const m = Math.round(s / 60);
  return bm ? `${m} minit` : `${m} minute${m === 1 ? '' : 's'}`;
}

/**
 * The 999 card: lines for the person to read out, built only from facts on the incident.
 * Returns a tel: link for the person to tap. Nothing here dials, sends or records a call to 999.
 * Showing the card writes one timeline line (once per incident), so the team knows it was opened.
 */
function call999Card(db, incidentId, now, { lang = 'en', actor = 'Contact' } = {}) {
  const row = rowOf(db, incidentId);
  const inc = incidents.getIncident(db, incidentId, now);
  const c = CARD[lang] || CARD.en;
  const name = inc.facts.driver_name || 'the driver';
  const fix = inc.last_fix;
  const lines = [
    c.intro(name),
    row.kind === 'manual' ? c.manual(name) : c.auto(name),
    c.reasons(inc.reasons.join('; ')),
  ];
  if (fix) {
    lines.push(c.spot(
      fmtMyt(fix.captured_at) || inc.facts.last_update_myt,
      fix.accuracy_m != null ? c.acc(Math.round(fix.accuracy_m)) : '',
      ageText(fix.age_s, lang) || c.unknown_age,
      fix.address ? ` (${fix.address})` : '',
    ));
    lines.push(c.coords(fix.lat, fix.lng));
  } else {
    lines.push(c.no_spot);
  }
  lines.push(c.close);

  const opened = db.prepare(`SELECT 1 FROM incident_timeline WHERE incident_id = ? AND action = 'call_999_card_opened'`).get(incidentId);
  if (!opened) incidents.addTimeline(db, incidentId, now, String(actor).slice(0, 80), 'contact', 'call_999_card_opened', 'Script shown; the person places the call');

  return {
    incident_id: incidentId,
    title: c.title,
    you_call: c.you_call,
    lines,
    facts: {
      kind: row.kind,
      confirmed_crash: false,
      reasons: inc.reasons,
      last_fix: fix ? { lat: fix.lat, lng: fix.lng, accuracy_m: fix.accuracy_m, age_s: fix.age_s, address: fix.address } : null,
    },
    tel: EMERGENCY_TEL,
    tap_label: c.tap,
  };
}

const CALL_RESULTS = ['answered', 'no_answer', 'busy'];

/** Family call log (UI 1.8): the contact tried to call the driver. Not a call to 999. */
function logCall(db, incidentId, { actor, result, note }, now) {
  const row = rowOf(db, incidentId);
  if (row.coord_status === 'resolved') throw incidents.httpError(409, 'Case is closed');
  if (!CALL_RESULTS.includes(result)) throw incidents.httpError(400, 'result must be answered, no_answer or busy');
  const who = typeof actor === 'string' && actor.trim() ? actor.trim().slice(0, 80) : 'Contact';
  const detail = [result, typeof note === 'string' ? note.trim().slice(0, 200) : ''].filter(Boolean).join(': ');
  incidents.addTimeline(db, incidentId, now, who, 'contact', 'called_driver', detail);
  return callLog(db, incidentId);
}

function callLog(db, incidentId) {
  rowOf(db, incidentId);
  return db.prepare(`SELECT at, actor, detail FROM incident_timeline WHERE incident_id = ? AND action = 'called_driver' ORDER BY at, id`)
    .all(incidentId).map(r => ({ ...r }));
}

module.exports = {
  EMERGENCY_TEL, ensureSchema, alertOutside, helpStatus, call999Card, logCall, callLog, STEPS, CALL_RESULTS,
};
