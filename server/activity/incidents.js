// T18 hooks for Crash SOS (S5/S6 incident record).
// - alertRecipients(): push the alert to the family contact and the mosque team.
// - syncDriver(): keep the driver's Activity item in step with the shared incident row,
//   and push the driver once per status (UI 1.6: sent, received, someone responding, closed).
//
// Push text stays short and shows no location or health details: it can appear on a lock screen.
// The full facts stay in the inbox, behind the app.

const push = require('./push');
const activity = require('./store');

const TEXT = {
  en: {
    alert_title: name => `Please check on ${name}`,
    alert_body: 'Possible crash, not confirmed. Open Sanad for the last known spot.',
    mosque_title: 'New alert for the mosque team',
    mosque_body: auto => auto ? 'Auto alert, unconfirmed. Open Sanad to verify.' : 'Help requested by driver. Open Sanad to verify.',
    safe_title: name => `${name} says they are safe`,
    safe_body: 'The driver tapped "I\'m safe" after the alert.',
    sos: 'SOS',
    status: {
      notified: ['Your alert was sent', 'Your contact and the mosque team were told.'],
      seen: ['Someone saw your alert', 'This does not mean help is on the way yet.'],
      responding: ['Someone is responding', 'A volunteer was sent.'],
      closed: ['Case closed', 'Open Sanad to see what happened.'],
    },
  },
  bm: {
    alert_title: name => `Sila semak keadaan ${name}`,
    alert_body: 'Mungkin kemalangan, belum disahkan. Buka Sanad untuk lokasi terakhir.',
    mosque_title: 'Amaran baharu untuk pasukan masjid',
    mosque_body: auto => auto ? 'Amaran auto, belum disahkan. Buka Sanad untuk sahkan.' : 'Bantuan diminta oleh pemandu. Buka Sanad untuk sahkan.',
    safe_title: name => `${name} berkata dia selamat`,
    safe_body: 'Pemandu menekan "Saya selamat" selepas amaran.',
    sos: 'SOS',
    status: {
      notified: ['Amaran anda dihantar', 'Kenalan anda dan pasukan masjid sudah dimaklumkan.'],
      seen: ['Ada yang melihat amaran anda', 'Ini belum bermakna bantuan sedang dalam perjalanan.'],
      responding: ['Ada yang sedang membantu', 'Seorang sukarelawan sudah dihantar.'],
      closed: ['Kes ditutup', 'Buka Sanad untuk lihat apa yang berlaku.'],
    },
  },
};

function tx(lang) { return TEXT[lang] || TEXT.en; }

function parse(v, d) { try { return v == null ? d : JSON.parse(v); } catch { return d; } }

/** Driver's view of the shared row (UI 1.6). Never says help is coming before a volunteer is sent. */
function driverStatus(row) {
  if (row.coord_status === 'resolved') return 'closed';
  if (row.coord_status === 'assigned') return 'responding';
  if (row.coord_status !== 'new' || row.contact_status) return 'seen';
  return 'notified';
}

/**
 * Push a new alert. recipients: [{ personId, role: 'contact'|'mosque', lang? }].
 * Call right after createAlert() returns created: true. Safe to call again: each person gets it once.
 */
async function pushAlert(db, incidentId, recipients, now, sender) {
  const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
  if (!row) throw push.httpError(404, 'Not found');
  const name = parse(row.facts, {}).driver_name || 'the driver';
  const out = [];
  for (const r of recipients) {
    const t = tx(r.lang);
    const mosque = r.role === 'mosque';
    out.push(await push.notify(db, {
      personId: r.personId, kind: 'alert', eventKey: `incident:${row.id}:alert`,
      title: mosque ? t.mosque_title : t.alert_title(name),
      body: mosque ? t.mosque_body(row.kind === 'auto') : t.alert_body,
      data: { incident_id: row.id },
    }, now, sender));
  }
  return out;
}

/** Late "I'm safe" (after recordLateSafe). Once per person. */
async function pushCorrection(db, incidentId, recipients, now, sender) {
  const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
  if (!row || !row.correction_sent_at) return [];
  const name = parse(row.facts, {}).driver_name || 'The driver';
  const out = [];
  for (const r of recipients) {
    const t = tx(r.lang);
    out.push(await push.notify(db, {
      personId: r.personId, kind: 'alert', eventKey: `incident:${row.id}:correction`,
      title: t.safe_title(name), body: t.safe_body, data: { incident_id: row.id },
    }, now, sender));
  }
  return out;
}

/**
 * Bring the driver's Activity item in step with the incident, and push on each new status.
 * Call after any change to the incident (createAlert, contact status, coordinator action).
 */
async function syncDriver(db, incidentId, { personId, lang }, now, sender) {
  const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
  if (!row) throw push.httpError(404, 'Not found');
  const t = tx(lang);
  return activity.track(db, {
    personId, kind: 'sent', refType: 'incident', refId: row.id,
    title: `${t.sos} · ${row.id}`, status: driverStatus(row),
  }, now, sender, status => {
    const m = t.status[status];
    return m ? { title: m[0], body: m[1] } : null;
  });
}

/** A flood warning (T9) to everyone in the area. Each person gets it once. */
async function pushWarning(db, { warningId, title, body }, personIds, now, sender) {
  const out = [];
  for (const personId of personIds) {
    out.push(await push.notify(db, {
      personId, kind: 'warning', eventKey: `warning:${warningId}`, title, body, data: { warning_id: String(warningId) },
    }, now, sender));
  }
  return out;
}

module.exports = { driverStatus, pushAlert, pushCorrection, syncDriver, pushWarning, TEXT };
