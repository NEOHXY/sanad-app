// In-memory stub of the S2 trips contract, for simulator tests and local runs ONLY.
// It is not the real server: no worker, no R1/R2, no database. The S2 API replaces it.
//   cd server/simulator && npm run stub     -> http://localhost:3007/simulator
// Stub-only controls (the simulator never calls them):
//   POST /__stub/offline {"on":true}  drop every /api request (simulates no network)
//   GET  /__stub/log                  requests received, newest last
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const CONFIG = { heartbeat_interval_s: 5, cancel_window_s: 30, impact_g_threshold: 4.0, impact_min_speed_kmh: 20 };

function createStub({ now = () => Date.now(), quiet = false } = {}) {
  const trips = new Map();
  const seen = new Map(); // idempotency key -> [status, body]
  const log = [];
  let offline = false;
  const isoNow = () => new Date(now()).toISOString();

  function send(res, status, body) {
    res.writeHead(status, {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
    });
    res.end(body === undefined ? '' : JSON.stringify(body));
  }

  function once(key, fn) {
    if (seen.has(key)) return seen.get(key);
    const r = fn();
    seen.set(key, r);
    return r;
  }

  function api(method, parts, body) {
    // parts: ['trips'] or ['trips', id, action?]
    if (parts[0] !== 'trips') return [404, { error: 'not_found' }];
    if (parts.length === 1 && method === 'POST') {
      if (!body.request_id || !body.driver_name || !body.contact_name) return [400, { error: 'missing_fields' }];
      return once('trip:' + body.request_id, () => {
        const trip_id = 'trip_' + crypto.randomUUID().slice(0, 8);
        const receipt_at = isoNow();
        trips.set(trip_id, { trip_id, status: 'active', receipt_at, input: body, heartbeats: [], last_seq: -1,
          last_fix: null, impacts: [], cancels: [], help: [], open_incident_id: null });
        return [201, { trip_id, status: 'active', receipt_at, config: CONFIG }];
      });
    }
    const trip = trips.get(parts[1]);
    if (!trip) return [404, { error: 'trip_not_found' }];
    const action = parts[2];

    if (method === 'GET' && !action) {
      const { input, heartbeats, ...rest } = trip;
      return [200, { ...rest, driver_name: input.driver_name, heartbeat_count: heartbeats.length }];
    }
    if (method === 'GET' && action === 'last-fix') {
      if (!trip.last_fix) return [404, { error: 'no_fix' }];
      return [200, { ...trip.last_fix, age_s: Math.round((now() - Date.parse(trip.last_fix.received_at)) / 1000) }];
    }
    if (method !== 'POST') return [405, { error: 'method' }];

    if (action === 'heartbeats') {
      if (trip.status === 'ended') return [409, { error: 'trip_ended' }];
      const received_at = isoNow();
      const live = typeof body.seq === 'number' && body.seq > trip.last_seq;
      trip.heartbeats.push({ ...body, received_at, live });
      if (live) {
        trip.last_seq = body.seq;
        if (typeof body.lat === 'number' && typeof body.lng === 'number') {
          trip.last_fix = { lat: body.lat, lng: body.lng, accuracy_m: body.accuracy_m, captured_at: body.captured_at, received_at };
        }
      }
      return [202, { received_at, seq: body.seq, live }];
    }
    if (action === 'impact') {
      if (!body.event_id) return [400, { error: 'missing_event_id' }];
      return once('imp:' + body.event_id, () => {
        const received_at = isoNow();
        const cancel_deadline = new Date(now() + CONFIG.cancel_window_s * 1000).toISOString();
        trip.impacts.push({ ...body, received_at, cancel_deadline });
        return [202, { event_id: body.event_id, received_at, cancel_deadline }];
      });
    }
    if (action === 'cancel') {
      if (!body.request_id) return [400, { error: 'missing_request_id' }];
      return once('cxl:' + body.request_id, () => {
        const received_at = isoNow();
        const last = trip.impacts[trip.impacts.length - 1];
        const late = !!(last && Date.parse(received_at) > Date.parse(last.cancel_deadline));
        const resolved_evidence = trip.impacts.length + trip.heartbeats.filter((h) => h.abrupt_slowdown).length;
        trip.cancels.push({ ...body, received_at, late });
        return [200, { acknowledged: true, received_at, late, resolved_evidence }];
      });
    }
    if (action === 'help') {
      if (!body.request_id || !['get_help_now', 'manual_sos'].includes(body.source)) return [400, { error: 'bad_help' }];
      return once('help:' + body.request_id, () => {
        const incident_id = trip.open_incident_id || 'inc_' + crypto.randomUUID().slice(0, 8);
        trip.open_incident_id = incident_id;
        const received_at = isoNow();
        trip.help.push({ ...body, received_at });
        return [201, { incident_id, received_at }];
      });
    }
    if (action === 'end') {
      if (!body.request_id) return [400, { error: 'missing_request_id' }];
      return once('end:' + body.request_id, () => {
        trip.status = 'ended';
        trip.ended_at = trip.ended_at || isoNow();
        return [200, { status: 'ended', ended_at: trip.ended_at }];
      });
    }
    return [404, { error: 'not_found' }];
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://stub');
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      if (req.method === 'OPTIONS') return send(res, 204);
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: 'bad_json' }); }

      if (url.pathname === '/__stub/offline' && req.method === 'POST') { offline = !!body.on; return send(res, 200, { offline }); }
      if (url.pathname === '/__stub/log') return send(res, 200, log);

      if (url.pathname.startsWith('/api/')) {
        log.push({ at: isoNow(), method: req.method, path: url.pathname, body, dropped: offline });
        if (!quiet) console.log(`${offline ? 'DROP ' : ''}${req.method} ${url.pathname} ${raw}`);
        if (offline) return req.socket.destroy();
        const [status, out] = api(req.method, url.pathname.slice(5).split('/').filter(Boolean), body);
        return send(res, status, out);
      }

      if (url.pathname === '/' || url.pathname === '/simulator') {
        res.writeHead(302, { location: '/simulator/' + url.search });
        return res.end();
      }
      if (url.pathname.startsWith('/simulator/')) {
        const rel = url.pathname.slice('/simulator/'.length) || 'index.html';
        const file = path.join(PUBLIC, path.normalize(rel));
        if (!file.startsWith(PUBLIC)) return send(res, 403, { error: 'forbidden' });
        return fs.readFile(file, (err, data) => {
          if (err) return send(res, 404, { error: 'not_found' });
          res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
          res.end(data);
        });
      }
      send(res, 404, { error: 'not_found' });
    });
  });

  return { server, trips, log, setOffline: (on) => { offline = !!on; } };
}

module.exports = { createStub, CONFIG };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3007;
  createStub().server.listen(port, () => console.log(`Stub (tests only): http://localhost:${port}/simulator/`));
}
