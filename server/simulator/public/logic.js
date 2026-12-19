// S4 driver simulator: payload and trigger logic as plain functions.
// Runs in the browser (window.SimLogic) and in Node (require) so `node --test` covers it.
// No DOM, no fetch, no clock reads: callers pass `now` (ms) in.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SimLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Spec defaults (Appendix A, Configuration). The server's receipt config overrides them.
  const DEFAULT_CONFIG = Object.freeze({
    heartbeat_interval_s: 5,
    cancel_window_s: 30,
    impact_g_threshold: 4.0,
    impact_min_speed_kmh: 20,
  });

  // Fictional demo route (Req 13.1). Labelled demo in the UI; not a real trip.
  const ROUTE = Object.freeze([
    [2.2701, 102.2410],
    [2.2716, 102.2441],
    [2.2731, 102.2469],
    [2.2741, 102.2486],
    [2.2753, 102.2512],
    [2.2768, 102.2540],
  ]);

  const DEFAULT_TRIP = Object.freeze({
    driver_name: 'Aina (demo)',
    contact_name: 'Mum (demo)',
    backup_name: 'Ayah (demo)',
    consent_mosque: true,
    destination: 'Home (demo)',
  });

  const IMPACT_G = 6.5;        // simulated peak for "Simulate impact"
  const NORMAL_G = 1.0;        // simulated resting peak
  const SLOWDOWN_SPEED = 5;    // km/h after "Abrupt slowdown"

  function newId(prefix) {
    const c = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
    const id = c && c.randomUUID ? c.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    return prefix ? prefix + '_' + id : id;
  }

  function mergeConfig(cfg) {
    const out = Object.assign({}, DEFAULT_CONFIG);
    if (cfg && typeof cfg === 'object') {
      for (const k of Object.keys(DEFAULT_CONFIG)) {
        if (typeof cfg[k] === 'number' && isFinite(cfg[k])) out[k] = cfg[k];
      }
    }
    return out;
  }

  // Times go over the wire as integer epoch milliseconds, as S2 stores them.
  function stamp(now) { return Math.round(now); }

  function round(n, dp) { const f = Math.pow(10, dp); return Math.round(n * f) / f; }

  function toRad(d) { return d * Math.PI / 180; }

  // Bearing in degrees 0..359 from a to b.
  function bearing(a, b) {
    const [lat1, lng1] = a.map(toRad);
    const [lat2, lng2] = b.map(toRad);
    const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
    return Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
  }

  // Position after `step` heartbeats along the route, bouncing back and forth.
  // Speed 0 holds position: the caller only advances `step` when moving.
  function routePoint(step, route) {
    const r = route || ROUTE;
    const legs = r.length - 1;
    const cycle = legs * 2;
    const k = ((step % cycle) + cycle) % cycle;
    const forward = k < legs;
    const i = forward ? k : cycle - k;
    const j = forward ? i + 1 : i - 1;
    return { lat: r[i][0], lng: r[i][1], heading: bearing(r[i], r[j]) };
  }

  function buildTripRequest(form, requestId) {
    const f = Object.assign({}, DEFAULT_TRIP, form || {});
    const body = {
      request_id: requestId || newId('trip'),
      driver_name: String(f.driver_name || '').trim(),
      contact_name: String(f.contact_name || '').trim(),
      consent_mosque: !!f.consent_mosque,
    };
    const backup = String(f.backup_name || '').trim();
    if (backup) body.backup_name = backup;
    const dest = String(f.destination || '').trim();
    if (dest) body.destination = dest;
    return body;
  }

  function validTripForm(form) {
    return !!(form && String(form.driver_name || '').trim() && String(form.contact_name || '').trim());
  }

  // A receipt counts only if it names a trip and says it is active (Req 1.3/1.4).
  function isReceipt(res) {
    return !!(res && typeof res.trip_id === 'string' && res.trip_id && res.status === 'active');
  }

  const SIGNALS = ['good', 'weak', 'none'];

  // Unavailable readings go as null, never a substitute (Req 2.3).
  function buildHeartbeat(s, now) {
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
    const body = {
      seq: s.seq,
      captured_at: stamp(now),
      lat: num(s.lat),
      lng: num(s.lng),
      accuracy_m: num(s.accuracy_m),
      speed_kmh: num(s.speed_kmh),
      heading: num(s.heading),
      peak_g: num(s.peak_g) === null ? null : round(s.peak_g, 2),
      battery_pct: num(s.battery_pct),
      signal: SIGNALS.includes(s.signal) ? s.signal : null,
    };
    if (s.abrupt_slowdown) body.abrupt_slowdown = true;
    return body;
  }

  // Req 3.1: peak above threshold AND last speed above minimum. Both strict.
  function shouldTriggerImpact(peakG, speedKmh, config) {
    const c = mergeConfig(config);
    return typeof peakG === 'number' && typeof speedKmh === 'number'
      && peakG > c.impact_g_threshold && speedKmh > c.impact_min_speed_kmh;
  }

  function buildImpact(s, now, eventId) {
    const body = {
      event_id: eventId || newId('imp'),
      captured_at: stamp(now),
      peak_g: round(s.peak_g, 2),
      speed_kmh: s.speed_kmh,
    };
    if (typeof s.lat === 'number') body.lat = s.lat;
    if (typeof s.lng === 'number') body.lng = s.lng;
    if (typeof s.accuracy_m === 'number') body.accuracy_m = s.accuracy_m;
    return body;
  }

  function buildCancel(now, requestId) {
    return { request_id: requestId || newId('cxl'), captured_at: stamp(now) };
  }

  function buildHelp(source, description, requestId) {
    if (source !== 'get_help_now' && source !== 'manual_sos') throw new Error('bad help source');
    const body = { request_id: requestId || newId('help'), source };
    const d = String(description || '').trim();
    if (d) body.description = d;
    return body;
  }

  function buildEnd(requestId) {
    return { request_id: requestId || newId('end') };
  }

  // Whole seconds left in the prompt, never below 0.
  function countdownLeft(startedAt, now, windowS) {
    return Math.max(0, Math.ceil((startedAt + windowS * 1000 - now) / 1000));
  }

  // "I'm safe" is done only when the server acknowledges it (Req 3.2).
  function cancelAcknowledged(res) {
    return !!(res && res.acknowledged === true);
  }

  // Monitoring label from what we actually know (Req 1.3/1.4, never claim protection).
  function monitorState(t) {
    if (!t || !t.started) return 'idle';
    if (t.ended) return 'ended';
    if (t.closed) return 'closed';
    if (!t.trip_id) return 'local';
    return 'active';
  }

  return {
    DEFAULT_CONFIG, DEFAULT_TRIP, ROUTE, IMPACT_G, NORMAL_G, SLOWDOWN_SPEED, SIGNALS,
    newId, mergeConfig, bearing, routePoint,
    buildTripRequest, validTripForm, isReceipt,
    buildHeartbeat, shouldTriggerImpact, buildImpact, buildCancel, buildHelp, buildEnd,
    countdownLeft, cancelAcknowledged, monitorState,
  };
});
