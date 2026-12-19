// T19: offline SOS by QR relay. A phone with no signal saves the SOS and shows
// it as a QR code; a passer-by scans it and uploads it here when they have signal.
// This reuses the manual SOS path (trips.help → incidents.createAlert), so there
// is still ONE incident system. The client-made SOS id is the help request_id,
// so the same payload uploaded twice, or by two passers-by, makes one incident.

const trips = require('../trips/store');
const incidents = require('../incidents/store');
const { fmtMyt } = require('../incidents/template');

const ID_RE = /^[A-Za-z0-9-]{6,40}$/;
const MAX_FUTURE_MS = 5 * 60 * 1000;   // phone clocks drift; more than this is a bad payload

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

/**
 * Parses and checks one offline SOS payload (README: "Offline SOS payload").
 * Accepts the QR text (a string) or the already parsed object.
 */
function parsePayload(raw, now) {
  let p = raw;
  if (typeof raw === 'string') {
    try { p = JSON.parse(raw.trim()); } catch { throw httpError(400, 'bad_payload'); }
  }
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw httpError(400, 'bad_payload');
  if (p.v !== 1 || p.k !== 'sos') throw httpError(400, 'bad_payload_version');
  if (typeof p.id !== 'string' || !ID_RE.test(p.id)) throw httpError(400, 'bad_sos_id');
  if (typeof p.t !== 'string' || !ID_RE.test(p.t)) throw httpError(400, 'bad_trip_id');
  if (!Number.isInteger(p.at) || p.at <= 0 || p.at > now + MAX_FUTURE_MS) throw httpError(400, 'bad_time');

  let fix = null;
  if (p.f != null) {
    const [lat, lng, acc, at] = Array.isArray(p.f) ? p.f : [];
    const ok = Array.isArray(p.f) && p.f.length === 4 &&
      Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
      Number.isFinite(lng) && lng >= -180 && lng <= 180 &&
      Number.isFinite(acc) && acc >= 0 && Number.isInteger(at) && at > 0 && at <= now + MAX_FUTURE_MS;
    if (!ok) throw httpError(400, 'bad_fix');
    fix = { lat, lng, accuracy_m: acc, captured_at: at };
  }
  if (p.n != null && typeof p.n !== 'string') throw httpError(400, 'bad_note');
  const note = (p.n || '').trim().slice(0, 200);
  return { sosId: p.id, tripId: p.t, at: p.at, fix, note };
}

// "12:58:00 MYT", with the date added when the SOS was made on an earlier MYT day.
function mytTime(at, now) {
  const day = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(ms));
  return day(at) === day(now) ? fmtMyt(at) : `${day(at)}, ${fmtMyt(at)}`;
}

function cleanName(s) {
  const n = typeof s === 'string' ? s.trim().slice(0, 60) : '';
  return n || 'passer-by (demo)';
}

/**
 * POST /api/relay/sos. Creates or joins the trip's one incident.
 * Returns { incident_id, received_at, duplicate }.
 */
function relaySos(db, body, now) {
  const b = body || {};
  const p = parsePayload(b.payload, now);
  const relayedBy = cleanName(b.relayed_by);

  const description = ('Offline SOS sent by QR relay. ' + p.note).trim();
  const r = trips.help(db, p.tripId, { request_id: 'relay-' + p.sosId, source: 'manual_sos', description }, now);
  // trips.help answers a repeat request_id with its saved response and created:false.
  const duplicate = r.created === false;

  if (duplicate) {
    incidents.addTimeline(db, r.incident_id, now, relayedBy, 'relay', 'relay_duplicate_ignored', p.sosId);
  } else {
    const sentAt = mytTime(p.at, now);
    incidents.addTimeline(db, r.incident_id, now, relayedBy, 'relay', 'sos_arrived_by_relay',
      `SOS ${p.sosId} made offline at ${sentAt}, uploaded by ${relayedBy}` + (p.note ? `. Note: ${p.note}` : ''));
    if (p.fix) useFixIfNewer(db, r.incident_id, p.tripId, p.fix, now);
  }
  return { incident_id: r.incident_id, received_at: now, duplicate };
}

// The phone's offline fix may be newer than the last heartbeat the server saw.
function useFixIfNewer(db, incidentId, tripId, fix, now) {
  const row = db.prepare('SELECT facts FROM incidents WHERE id = ?').get(incidentId);
  let facts = {};
  try { facts = JSON.parse(row.facts) || {}; } catch { /* keep {} */ }
  const old = facts.last_fix;
  if (old && old.captured_at && old.captured_at >= fix.captured_at) return;
  incidents.updateLastFix(db, tripId, { ...fix, address: null }, now);
  incidents.addTimeline(db, incidentId, now, 'server', 'system', 'last_fix_from_relay', null);
}

module.exports = { parsePayload, relaySos };
