'use strict';
// Pure rule evaluation for one trip (spec Req 5, 6, 7). No I/O: easy to test.
//
// Input `t` (built by worker.loadTripState from the S1 tables):
//   heartbeats:   live heartbeats, ordered by seq ASC  [{ seq, received_at, speed_kmh, peak_g, abrupt_slowdown, resolved_at, battery_pct, signal_quality }]
//   impacts:      impact events  [{ id, received_at, resolved_at }]
//   cancellations:[{ id, impact_event_id, received_at }]
// Output: { reasons: ['R1'|'R2', ...], context: {...} }  — reasons that qualify now.

function isAbnormal(hb, config) {
  return (hb.peak_g != null && hb.peak_g > config.IMPACT_G_THRESHOLD) || hb.abrupt_slowdown === 1;
}

// R1 — possible impact, no matching cancellation within CANCEL_WINDOW_S of receipt (Req 5.1, 5.2).
function evaluateR1(t, now, config) {
  const windowMs = config.CANCEL_WINDOW_S * 1000;
  for (const imp of t.impacts) {
    if (imp.resolved_at != null) continue;
    if (now < imp.received_at + windowMs) continue;               // still inside the window
    const cancelled = t.cancellations.some((c) =>
      (c.impact_event_id === imp.id || c.impact_event_id == null) &&
      c.received_at >= imp.received_at && c.received_at <= imp.received_at + windowMs);
    if (!cancelled) return { qualifies: true, impactId: imp.id };
  }
  return { qualifies: false };
}

// R2 — abnormal motion then silence (Req 6).
function evaluateR2(t, now, config) {
  const live = t.heartbeats;
  if (live.length === 0) return { qualifies: false };
  const latest = live[live.length - 1];
  const silenceMs = now - latest.received_at;                     // silence timer uses receipt time (Req 6.6)
  if (silenceMs < config.R2_SILENCE_S * 1000) return { qualifies: false };

  const firstAbnormal = live.find((hb) => hb.resolved_at == null && isAbnormal(hb, config));
  if (!firstAbnormal) return { qualifies: false };                // normal motion → control case (Req 6.4)

  // Pre-event speed: highest valid speed within PRE_EVENT_WINDOW_S before the first abnormal reading (Req 6.1).
  const from = firstAbnormal.received_at - config.PRE_EVENT_WINDOW_S * 1000;
  const speeds = live
    .filter((hb) => hb.received_at >= from && hb.received_at <= firstAbnormal.received_at && hb.speed_kmh != null)
    .map((hb) => hb.speed_kmh);
  if (speeds.length === 0) return { qualifies: false };            // never fabricate missing evidence (Req 6.6)
  const preEventSpeed = Math.max(...speeds);
  if (preEventSpeed <= config.R2_SPEED_KMH) return { qualifies: false };

  return { qualifies: true, preEventSpeed, abnormalSeq: firstAbnormal.seq };
}

function evaluate(t, now, config) {
  const reasons = [];
  const context = {};
  const r1 = evaluateR1(t, now, config);
  if (r1.qualifies) { reasons.push('R1'); context.impactId = r1.impactId; }
  const r2 = evaluateR2(t, now, config);
  if (r2.qualifies) { reasons.push('R2'); context.preEventSpeed = r2.preEventSpeed; context.abnormalSeq = r2.abnormalSeq; }
  // Battery / signal are context only: recorded, never trigger or delay (Req 6.5).
  const last = t.heartbeats[t.heartbeats.length - 1];
  if (last) {
    context.battery_pct = last.battery_pct ?? null;
    context.signal_quality = last.signal_quality ?? null;
  }
  return { reasons, context };
}

module.exports = { evaluate, evaluateR1, evaluateR2, isAbnormal };
