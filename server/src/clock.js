'use strict';
// Demo clock (spec Req 4.3). The server reads time only through clock.now(),
// so advancing the clock moves every timer (cancel window, silence, ack timeout).
// Every view must label this time "Simulated time".

const LABEL = 'Simulated time';
const MAX_ADVANCE_S = 24 * 60 * 60;

function createClock(realNow = () => Date.now()) {
  let offsetMs = 0;

  const now = () => realNow() + offsetMs;

  function advance(seconds) {
    const s = Number(seconds);
    if (!Number.isFinite(s) || s <= 0 || s > MAX_ADVANCE_S) {
      throw new RangeError(`seconds must be a number between 1 and ${MAX_ADVANCE_S}`);
    }
    offsetMs += Math.round(s * 1000);
    return state();
  }

  function reset() {
    offsetMs = 0;
    return state();
  }

  function state() {
    const t = now();
    return {
      label: LABEL,
      now: new Date(t).toISOString(),
      nowMs: t,
      offsetSeconds: offsetMs / 1000,
      simulated: offsetMs !== 0,
    };
  }

  return { now, advance, reset, state, LABEL };
}

module.exports = { createClock, LABEL };
