'use strict';
// Configuration table from .kiro/specs/crash-sos/requirements.md ("Configuration").
// Every value can be overridden with an environment variable of the same name.

const DEFAULTS = Object.freeze({
  HEARTBEAT_INTERVAL_S: 5,
  WORKER_INTERVAL_S: 10,
  IMPACT_G_THRESHOLD: 4.0,
  IMPACT_MIN_SPEED_KMH: 20,
  CANCEL_WINDOW_S: 30,
  R2_SPEED_KMH: 40,
  R2_SILENCE_S: 60,
  PRE_EVENT_WINDOW_S: 15,
  NOTIFY_AI_TIMEOUT_S: 5,
  CONTACT_ACK_TIMEOUT_S: 300,
});

function loadConfig(env = process.env) {
  const config = {};
  for (const [key, fallback] of Object.entries(DEFAULTS)) {
    const raw = env[key];
    const value = raw === undefined || raw === '' ? fallback : Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`Config ${key} must be a non-negative number, got "${raw}"`);
    }
    config[key] = value;
  }
  return Object.freeze(config);
}

module.exports = { DEFAULTS, loadConfig };
