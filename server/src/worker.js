'use strict';
// S3 · Worker: rules R1 and R2, one alert per incident (spec Req 1a, 4, 5, 6, 7).
// Runs every WORKER_INTERVAL_S with no phone connected. Reads the tables S2 writes
// (server/trips) and raises alerts in the shared incident record (server/incidents),
// which the Contact Inbox (S5) and Coordinator View (S6) read.
//
// Driver actions are handled by S2 itself, straight into the incident record:
//   "Get help now" / manual SOS → POST /api/trips/:id/help → createAlert at once
//   "I'm safe"                  → POST /api/trips/:id/cancel → resolves evidence, one correction if late
//
// Hooks for later tickets (all optional):
//   hooks.onAlertCreated(incident)  → S7 can replace the template text with setAiText()
//   hooks.onReasonAdded(incident)   → the other rule joined the same alert (no second notification)

const { evaluate } = require('./rules');
const trips = require('../trips/store');
const incidents = require('../incidents/store');

const REASON_TEXT = {
  R1: 'R1: possible impact, no cancellation received',
  R2: 'R2: abnormal motion then silence',
};

// Builds the rules input from the S2 tables. Live heartbeats only (Req 2.4).
function loadTripState(db, tripId) {
  return {
    heartbeats: db.prepare(`SELECT seq, received_at, speed_kmh, peak_g, abrupt_slowdown, resolved_at, battery_pct,
                                   signal AS signal_quality
                            FROM trip_heartbeats WHERE trip_id = ? AND live = 1 ORDER BY seq ASC`).all(tripId),
    impacts: db.prepare('SELECT event_id AS id, received_at, resolved_at FROM trip_impacts WHERE trip_id = ? ORDER BY received_at')
      .all(tripId),
    // "I'm safe" is not tied to one impact: it covers all evidence captured before it (Req 5.3).
    cancellations: db.prepare(`SELECT request_id AS id, NULL AS impact_event_id, received_at FROM trip_actions
                               WHERE trip_id = ? AND kind = 'cancel' ORDER BY received_at`).all(tripId),
  };
}

// A case the mosque team closed must not reopen on the same evidence (Req 7.2).
function resolveClosedCaseEvidence(db, tripId, now) {
  const row = db.prepare(`SELECT MAX(t.at) AS at FROM incident_timeline t JOIN incidents i ON i.id = t.incident_id
                          WHERE i.trip_id = ? AND i.coord_status = 'resolved' AND t.action = 'resolved'`).get(tripId);
  if (row && row.at != null) trips.resolveEvidenceUpTo(db, tripId, row.at, 'case_closed', now);
}

function openReasons(db, tripId) {
  const row = db.prepare(`SELECT reasons FROM incidents WHERE trip_id = ? AND coord_status != 'resolved'
                          ORDER BY created_at DESC LIMIT 1`).get(tripId);
  return row ? JSON.parse(row.reasons) : null;
}

// One worker pass over every active trip. End Trip stops monitoring (Req 7.4).
function tick({ db, clock, config, hooks = {} }) {
  const now = clock.now();
  // Req 1a: tell the backup contact if nobody acknowledged in time.
  incidents.checkBackupContacts(db, now, config.CONTACT_ACK_TIMEOUT_S);

  const results = [];
  for (const trip of trips.listActiveTrips(db)) {
    resolveClosedCaseEvidence(db, trip.id, now);
    const { reasons, context } = evaluate(loadTripState(db, trip.id), now, config);
    if (reasons.length === 0) continue;

    const before = openReasons(db, trip.id) || [];
    const fix = trips.getTrip(db, trip.id, now).last_fix;
    const { incident, created } = incidents.createAlert(db, {
      tripId: trip.id,
      episodeKey: trips.episodeKeyFor(db, trip.id, 'auto-' + now),
      kind: 'auto',
      reasons: reasons.map((r) => REASON_TEXT[r]),
      driverName: trip.driver_name,
      contactName: trip.contact_name,
      backupName: trip.backup_name,
      lastFix: fix ? { lat: fix.lat, lng: fix.lng, accuracy_m: fix.accuracy_m, captured_at: fix.captured_at } : null,
      context,
    }, now);
    const added = incident.reasons.filter((r) => !before.includes(r));
    if (created && hooks.onAlertCreated) hooks.onAlertCreated(incident);
    else if (!created && added.length && hooks.onReasonAdded) hooks.onReasonAdded(incident);
    results.push({ tripId: trip.id, incidentId: incident.id, created, added: created ? incident.reasons : added });
  }
  return results;
}

function startWorker(deps) {
  const run = () => {
    try { return tick(deps); } catch (err) { console.error('worker tick failed', err); return []; }
  };
  const timer = setInterval(run, deps.config.WORKER_INTERVAL_S * 1000);
  if (deps.app) deps.app.locals.onClockAdvance = run;   // demo: evaluate right after the clock moves
  run();
  return { stop: () => clearInterval(timer), run };
}

module.exports = { tick, startWorker, loadTripState, REASON_TEXT };
