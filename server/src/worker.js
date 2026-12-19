'use strict';
// S3 · Worker: rules R1 and R2, one alert per incident (spec Req 4, 5, 6, 7, 11).
// Runs every WORKER_INTERVAL_S with no phone connected. Reads the tables S2 writes.
//
// Hooks for later tickets (all optional):
//   hooks.onAlertCreated(episode)   → S5 sends the EN/BM template to inbox + mosque queue at once
//   hooks.onReasonAdded(episode)    → S5/S6 refresh views (no second initial notification)
//   hooks.onCorrection(episode)     → S5 sends exactly one correction
// Functions S2 / S6 call directly:
//   raiseAlert(...)      "Get help now" / manual SOS → alert at once (origin 'driver')
//   applyCancellation()  after S2 stores an "I'm safe"
//   resolveEpisode(...)  S6 closes a case explicitly

const crypto = require('node:crypto');
const { evaluate } = require('./rules');

function loadTripState(db, tripId) {
  return {
    heartbeats: db.prepare(`SELECT seq, received_at, speed_kmh, peak_g, abrupt_slowdown, resolved_at, battery_pct, signal_quality
                            FROM heartbeats WHERE trip_id = ? AND is_live = 1 ORDER BY seq ASC`).all(tripId),
    impacts: db.prepare('SELECT id, received_at, resolved_at FROM impact_events WHERE trip_id = ? ORDER BY received_at').all(tripId),
    cancellations: db.prepare('SELECT id, impact_event_id, received_at FROM cancellations WHERE trip_id = ? ORDER BY received_at').all(tripId),
  };
}

function getOpenEpisode(db, tripId) {
  return db.prepare("SELECT * FROM alert_episodes WHERE trip_id = ? AND status = 'open' ORDER BY created_at LIMIT 1").get(tripId);
}

function nextIncidentId(db) {
  const n = db.prepare('SELECT COUNT(*) AS n FROM alert_episodes').get().n;
  return `INC-${String(419 + n).padStart(4, '0')}`;
}

function addTimeline(db, episodeId, at, actor, action, detail) {
  db.prepare('INSERT INTO incident_timeline (episode_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)')
    .run(episodeId, at, actor, action, detail == null ? null : JSON.stringify(detail));
}

// Creates the episode, or adds new reasons to the open one (Req 7.1–7.3). Returns { episode, created, added }.
function upsertEpisode(db, now, tripId, reasons, origin, context) {
  return db.transaction(() => {
    const open = getOpenEpisode(db, tripId);
    if (!open) {
      const episode = {
        id: crypto.randomUUID(),
        incident_id: nextIncidentId(db),
        trip_id: tripId,
        origin,
        reasons: JSON.stringify([...new Set(reasons)]),
      };
      db.prepare(`INSERT INTO alert_episodes (id, incident_id, trip_id, origin, reasons, created_at, updated_at)
                  VALUES (@id, @incident_id, @trip_id, @origin, @reasons, ${now}, ${now})`).run(episode);
      addTimeline(db, episode.id, now, 'system', 'alert_created', { reasons, origin, ...context });
      return { episode: getEpisode(db, episode.id), created: true, added: reasons };
    }
    const existing = JSON.parse(open.reasons);
    const added = reasons.filter((r) => !existing.includes(r));
    if (added.length) {
      db.prepare('UPDATE alert_episodes SET reasons = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify([...existing, ...added]), now, open.id);
      addTimeline(db, open.id, now, 'system', 'reason_added', { added, ...context });
    }
    return { episode: getEpisode(db, open.id), created: false, added };
  })();
}

function getEpisode(db, id) {
  return db.prepare('SELECT * FROM alert_episodes WHERE id = ?').get(id);
}

// One worker pass over every active trip. End Trip stops monitoring (Req 7.4).
function tick({ db, clock, config, hooks = {} }) {
  const now = clock.now();
  const trips = db.prepare("SELECT id FROM journeys WHERE status = 'active'").all();
  const results = [];
  for (const { id } of trips) {
    const { reasons, context } = evaluate(loadTripState(db, id), now, config);
    if (reasons.length === 0) continue;
    const r = upsertEpisode(db, now, id, reasons, 'auto', context);
    if (r.created && hooks.onAlertCreated) hooks.onAlertCreated(r.episode);
    else if (r.added.length && hooks.onReasonAdded) hooks.onReasonAdded(r.episode);
    results.push({ tripId: id, ...r });
  }
  return results;
}

// "Get help now" or manual SOS: alert at once, labelled "Help requested by driver".
function raiseAlert({ db, clock, hooks = {} }, tripId, kind) {
  const reason = kind === 'manual_sos' ? 'MANUAL_SOS' : 'GET_HELP_NOW';
  const r = upsertEpisode(db, clock.now(), tripId, [reason], 'driver', {});
  if (r.created && hooks.onAlertCreated) hooks.onAlertCreated(r.episode);
  else if (r.added.length && hooks.onReasonAdded) hooks.onReasonAdded(r.episode);
  return r;
}

// After S2 stores an "I'm safe": resolve the abnormal evidence captured at or before it,
// so R2 can't fire on the same event (Req 5.3). If an alert already went out, send
// exactly one correction and keep the alert open for explicit resolution (Req 11, 9.5).
function applyCancellation({ db, clock, config, hooks = {} }, tripId, cancellationId) {
  const c = db.prepare('SELECT * FROM cancellations WHERE id = ? AND trip_id = ?').get(cancellationId, tripId);
  if (!c) throw new Error('cancellation not found');
  const now = clock.now();
  return db.transaction(() => {
    db.prepare('UPDATE impact_events SET resolved_at = ? WHERE trip_id = ? AND resolved_at IS NULL AND received_at <= ?')
      .run(now, tripId, c.received_at);
    db.prepare(`UPDATE heartbeats SET resolved_at = ? WHERE trip_id = ? AND resolved_at IS NULL AND received_at <= ?
                AND ((peak_g IS NOT NULL AND peak_g > ?) OR abrupt_slowdown = 1)`)
      .run(now, tripId, c.received_at, config.IMPACT_G_THRESHOLD);

    const open = getOpenEpisode(db, tripId);
    if (open && open.correction_sent === 0) {
      db.prepare('UPDATE alert_episodes SET correction_sent = 1, updated_at = ? WHERE id = ?').run(now, open.id);
      addTimeline(db, open.id, now, 'driver', 'late_im_safe', { cancellationId });
      const ep = getEpisode(db, open.id);
      if (hooks.onCorrection) hooks.onCorrection(ep);
      return { correction: true, episode: ep };
    }
    return { correction: false };
  })();
}

// S6 closes a case. Evidence up to now is resolved so it can't reopen; a new event later can (Req 7.2).
function resolveEpisode({ db, clock }, episodeId, actor, note) {
  const now = clock.now();
  return db.transaction(() => {
    const ep = getEpisode(db, episodeId);
    if (!ep) throw new Error('episode not found');
    if (ep.status === 'resolved') return ep;
    db.prepare("UPDATE alert_episodes SET status = 'resolved', resolved_at = ?, resolution_note = ?, updated_at = ? WHERE id = ?")
      .run(now, note || null, now, episodeId);
    db.prepare('UPDATE impact_events SET resolved_at = ? WHERE trip_id = ? AND resolved_at IS NULL').run(now, ep.trip_id);
    db.prepare('UPDATE heartbeats SET resolved_at = ? WHERE trip_id = ? AND resolved_at IS NULL').run(now, ep.trip_id);
    addTimeline(db, episodeId, now, actor, 'resolved', { note: note || null });
    return getEpisode(db, episodeId);
  })();
}

function startWorker(deps) {
  const run = () => {
    try { tick(deps); } catch (err) { console.error('worker tick failed', err); }
  };
  const timer = setInterval(run, deps.config.WORKER_INTERVAL_S * 1000);
  if (deps.app) deps.app.locals.onClockAdvance = run;   // demo: evaluate right after the clock moves
  run();
  return { stop: () => clearInterval(timer), run };
}

module.exports = { tick, raiseAlert, applyCancellation, resolveEpisode, startWorker, loadTripState, getOpenEpisode, upsertEpisode };
