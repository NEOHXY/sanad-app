// T7 · Volunteer tasks (UI 1.10, 1.11). Builds on S6: the coordinator assigns a volunteer
// on the shared incident row; the volunteer works the task here, and every step goes into
// the same timeline that the family inbox and the coordinator read (Req 9.6).
// Mount next to the S5 and S6 routers:
//   app.use(require('./incidents/volunteer')({ db, now, simulated }));

const path = require('path');
const express = require('express');
const store = require('./store');
const roles = require('./roles');
const { coordinatorView } = require('./coordinator');

const STEPS = ['assigned', 'on_way', 'arrived', 'reported'];
const FOUND = ['safe', 'needs_help', 'not_found'];

function clean(s, max) {
  return typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

/** Straight-line distance in km. Not a road distance. */
function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = (d) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** The team list for the assign step (UI 1.10): skills, trained or not, distance to the last fix. */
function rosterFor(inc) {
  const fix = inc && inc.last_fix;
  return roles.listVolunteers()
    .map(v => ({ id: v.id, name: v.name, skills: v.skills, rescue_trained: v.rescue_trained,
      distance_km: fix ? distanceKm(v.base, fix) : null }))
    .sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9));
}

/** What the assigned volunteer sees: the coordinator's whitelist (no names, text or medical data). */
function volunteerView(inc) {
  const v = coordinatorView(inc);
  delete v.verify;
  return v;
}

/** One step of the task by the assigned volunteer, in order. Writes the row and one timeline line. */
function volunteerStep(db, id, body, now) {
  const row = db.prepare('SELECT coord_status, volunteer_id, task_status FROM incidents WHERE id = ?').get(id);
  if (!row) throw store.httpError(404, 'Not found');
  const vol = roles.getVolunteer(clean(body.volunteer_id, 40));
  if (!vol || row.volunteer_id !== vol.id) throw store.httpError(403, 'This task is not yours');
  if (row.coord_status === 'resolved') throw store.httpError(409, 'Case is closed');
  const step = body.step;
  const next = STEPS.indexOf(step);
  if (next < 1) throw store.httpError(400, 'Unknown step');
  if (next !== STEPS.indexOf(row.task_status) + 1) throw store.httpError(409, 'Do the steps in order');

  let report = null;
  let detail = null;
  if (step === 'reported') {
    const found = body.found;
    if (!FOUND.includes(found)) throw store.httpError(400, 'Say what you found');
    const note = clean(body.note, 500);
    if (!note) throw store.httpError(400, 'Add a note');
    report = { found, note };
    detail = `${found} · ${note}`;
  }
  db.prepare(`UPDATE incidents SET task_status = ?, task_report = COALESCE(?, task_report), task_updated_at = ?, updated_at = ?
              WHERE id = ?`).run(step, report ? JSON.stringify(report) : null, now, now, id);
  store.addTimeline(db, id, now, vol.name, 'volunteer', 'task_' + step, detail);
  return store.getIncident(db, id, now);
}

function volunteerRouter({ db, now = () => Date.now(), simulated = () => false }) {
  store.ensureSchema(db);
  const r = express.Router();
  r.use(express.json());
  const meta = () => ({ now: now(), simulated: !!simulated() });

  r.get('/volunteer', (_q, s) => s.sendFile(path.join(__dirname, 'public', 'volunteer.html')));

  // Coordinator: who can go, nearest first.
  r.get('/api/coordinator/volunteers', wrap((q, s) => {
    const inc = q.query.incident ? store.getIncident(db, String(q.query.incident), now()) : null;
    if (q.query.incident && !inc) throw store.httpError(404, 'Not found');
    s.json({ ...meta(), volunteers: rosterFor(inc) });
  }));

  // Volunteer: my tasks, open ones first. `as` is the volunteer id until T1 adds sign-in.
  r.get('/api/volunteer/tasks', wrap((q, s) => {
    const vol = roles.getVolunteer(String(q.query.as || ''));
    if (!vol) throw store.httpError(404, 'Unknown volunteer');
    const incidents = store.listIncidents(db, now())
      .filter(i => i.coordinator.volunteer_id === vol.id)
      .sort((a, b) => (a.coordinator.status === 'resolved') - (b.coordinator.status === 'resolved'))
      .map(volunteerView);
    s.json({ ...meta(), volunteer: { id: vol.id, name: vol.name, skills: vol.skills, rescue_trained: vol.rescue_trained }, incidents });
  }));

  r.post('/api/volunteer/tasks/:id/step', wrap((q, s) => {
    const inc = volunteerStep(db, q.params.id, q.body || {}, now());
    s.json({ ...meta(), incident: volunteerView(inc) });
  }));

  return r;
}

function wrap(fn) {
  return (q, s) => {
    try { fn(q, s); } catch (e) { s.status(e.status || 500).json({ error: e.message }); }
  };
}

module.exports = volunteerRouter;
Object.assign(module.exports, { volunteerStep, volunteerView, rosterFor, distanceKm, STEPS, FOUND });
