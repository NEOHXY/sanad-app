// S6 · Coordinator View (mosque team). Spec: final.md Appendix A, Req 8.2a, 10, 13.3.
// Reads and writes the same incident row and timeline as the Contact Inbox (Req 9.6).
// Mount next to the S5 router:
//   app.use(require('./incidents/coordinator')({ db, now, simulated }));

const path = require('path');
const express = require('express');
const store = require('./store');
const roles = require('./roles');

const VERIFY_ITEMS = ['family_tried', 'location_recent', 'not_duplicate', 'no_im_safe'];
const OUTCOMES = ['safe', 'helped', 'false_alarm'];
// A fix older than this is hinted "not recent". Demo assumption, not validated.
const RECENT_FIX_S = 600;

function clean(s, max) {
  return typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

/**
 * What the mosque team may see (Req 10.3): incident ID, reasons, last known location,
 * timeline and status, plus the alert label (Req 8.2a) and its own fields.
 * A whitelist: driver and contact names, alert text, facts and anything medical never leave.
 */
function coordinatorView(inc) {
  const f = inc.last_fix;
  return {
    id: inc.id,
    kind: inc.kind,
    label: inc.label,
    reasons: inc.reasons,
    status: inc.coordinator.status,
    contact_status: inc.contact.status,
    verify: inc.coordinator.verify,
    volunteer: inc.coordinator.volunteer,
    volunteer_id: inc.coordinator.volunteer_id,
    task: inc.coordinator.task,
    outcome: inc.coordinator.outcome,
    note: inc.coordinator.note,
    last_fix: f
      ? { lat: f.lat, lng: f.lng, accuracy_m: f.accuracy_m ?? null, captured_at: f.captured_at ?? null, age_s: f.age_s ?? null }
      : null,
    correction_sent_at: inc.correction_sent_at,
    trip_ended_at: inc.trip_ended_at,
    created_at: inc.created_at,
    updated_at: inc.updated_at,
    timeline: inc.timeline.map(e => ({ at: e.at, actor: e.actor, role: e.role, action: e.action, detail: e.detail })),
  };
}

/** Hints for the verify checklist, from the shared record. A human still ticks each box. */
function checklistHints(db, inc) {
  const others = db.prepare(`SELECT COUNT(*) AS n FROM incidents
    WHERE trip_id = ? AND id != ? AND coord_status != 'resolved'`).get(inc.trip_id, inc.id).n;
  return {
    family_tried: inc.timeline.some(e => e.role === 'contact'),
    location_recent: !!inc.last_fix && inc.last_fix.age_s != null && inc.last_fix.age_s <= RECENT_FIX_S,
    not_duplicate: Number(others) === 0,
    no_im_safe: !inc.correction_sent_at && inc.contact.status !== 'safe' &&
      !inc.timeline.some(e => e.action === 'driver_said_safe'),
  };
}

/** One coordinator action on the shared row, plus one timeline line. Returns the full incident. */
function coordinatorAction(db, id, action, body, now) {
  const row = db.prepare('SELECT coord_status FROM incidents WHERE id = ?').get(id);
  if (!row) throw store.httpError(404, 'Not found');
  if (row.coord_status === 'resolved') throw store.httpError(409, 'Case is closed');
  const actor = clean(body.actor, 80) || 'Mosque team';
  const set = (sql, ...args) => db.prepare(`UPDATE incidents SET ${sql}, updated_at = ? WHERE id = ?`).run(...args, now, id);

  switch (action) {
    case 'acknowledge': {
      if (row.coord_status !== 'new') throw store.httpError(409, 'Already acknowledged');
      set("coord_status = 'acknowledged'");
      store.addTimeline(db, id, now, actor, 'coordinator', 'coordinator_acknowledged', null);
      break;
    }
    case 'verify': {
      if (!['new', 'acknowledged'].includes(row.coord_status)) throw store.httpError(409, 'Already verified');
      const checks = body.checks || {};
      const missing = VERIFY_ITEMS.filter(k => checks[k] !== true);
      if (missing.length) throw store.httpError(400, 'Tick every check first');
      const verify = Object.fromEntries(VERIFY_ITEMS.map(k => [k, true]));
      set("coord_status = 'verified', verify = ?", JSON.stringify(verify));
      store.addTimeline(db, id, now, actor, 'coordinator', 'coordinator_verified', null);
      break;
    }
    case 'assign': {
      if (!['verified', 'assigned'].includes(row.coord_status)) throw store.httpError(409, 'Verify first');
      // T7: pick from the team list by id. A typed name still works, but gets no task in the app.
      const vol = body.volunteer_id ? roles.getVolunteer(String(body.volunteer_id)) : roles.findVolunteerByName(body.volunteer);
      if (body.volunteer_id && !vol) throw store.httpError(400, 'Unknown volunteer');
      const name = vol ? vol.name : clean(body.volunteer, 80);
      if (!name) throw store.httpError(400, 'Name the volunteer');
      const dangerous = body.dangerous === true;
      // Untrained volunteers are never sent into a dangerous rescue.
      if (dangerous && !(vol && vol.rescue_trained)) throw store.httpError(400, 'Only a trained volunteer can go to a dangerous scene');
      set(`coord_status = 'assigned', volunteer = ?, volunteer_id = ?, task_status = 'assigned', task_dangerous = ?,
           task_report = NULL, task_updated_at = ?`, name, vol ? vol.id : null, dangerous ? 1 : 0, now);
      store.addTimeline(db, id, now, actor, 'coordinator', 'volunteer_assigned', dangerous ? `${name} · dangerous scene` : name);
      break;
    }
    case 'resolve': {
      const note = clean(body.note, 500);
      if (!note) throw store.httpError(400, 'Add a note');
      const outcome = body.outcome || null;
      if (outcome && !OUTCOMES.includes(outcome)) throw store.httpError(400, 'Unknown outcome');
      // UI 1.12: who confirmed the person is safe. The family sees it.
      const confirmedBy = clean(body.confirmed_by, 80) || null;
      if (confirmedBy && outcome !== 'safe') throw store.httpError(400, 'Only a safe outcome has a confirmer');
      set(`coord_status = 'resolved', resolution_note = ?, outcome = ?, safety_confirmed_by = COALESCE(?, safety_confirmed_by)`,
        note, outcome, confirmedBy);
      const text = [outcome, note, confirmedBy && `confirmed by ${confirmedBy}`].filter(Boolean).join(' · ');
      store.addTimeline(db, id, now, actor, 'coordinator', 'resolved', text);
      break;
    }
    default:
      throw store.httpError(400, 'Unknown action');
  }
  return store.getIncident(db, id, now);
}

function coordinatorRouter({ db, now = () => Date.now(), simulated = () => false }) {
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());
  const meta = () => ({ now: now(), simulated: !!simulated() });

  r.get('/coordinator', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'coordinator.html')));

  r.get('/api/coordinator/incidents', (_q, s) => {
    s.json({ ...meta(), incidents: store.listIncidents(db, now()).map(coordinatorView) });
  });

  r.get('/api/coordinator/incidents/:id', wrap((q, s) => {
    const inc = store.getIncident(db, q.params.id, now());
    if (!inc) throw store.httpError(404, 'Not found');
    s.json({ ...meta(), incident: coordinatorView(inc), hints: checklistHints(db, inc) });
  }));

  for (const action of ['acknowledge', 'verify', 'assign', 'resolve']) {
    r.post(`/api/coordinator/incidents/:id/${action}`, wrap((q, s) => {
      const inc = coordinatorAction(db, q.params.id, action, q.body || {}, now());
      s.json({ ...meta(), incident: coordinatorView(inc), hints: checklistHints(db, inc) });
    }));
  }
  return r;
}

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); }
  };
}

module.exports = coordinatorRouter;
Object.assign(module.exports, { coordinatorView, checklistHints, coordinatorAction, VERIFY_ITEMS, OUTCOMES, RECENT_FIX_S });
