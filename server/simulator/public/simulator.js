// S4 web driver simulator. Calls only the trips API a Flutter client would call (Req 12.2):
// no demo-clock endpoint. API base is this origin; ?api=http://localhost:3006 overrides it.
(() => {
  'use strict';
  const L = window.SimLogic;
  const $ = (id) => document.getElementById(id);
  const API = (new URLSearchParams(location.search).get('api') || '').replace(/\/+$/, '');
  const TIMEOUT_MS = 6000;
  const RETRY_MS = 3000;

  // ---------- one language at a time (Req 8.8) ----------
  const T = {
    en: {
      title: 'SANAD · Driver', simulator: 'Simulator', simulated: 'Simulated', simulated_route: 'Simulated · demo route',
      start_title: 'Start a monitored trip', driver: 'Driver', contact: 'Trusted contact', backup: 'Backup contact',
      consent: 'Share with the mosque team in an emergency', fictional: 'Fictional demo names', start: 'Start trip',
      idle: 'No trip yet', connecting: 'Connecting…',
      active: 'Monitoring active', active_note: 'Server receipt {t} · trip {id}',
      local: 'Local only — not monitored', local_note: 'The server has not confirmed this trip. Nobody will be alerted.',
      closed: 'App closed · nothing is sent', closed_note: 'The server now decides from the last data it received.',
      ended: 'Trip ended', ended_note: 'Monitoring stopped {t}.', retry: 'Retry', new_trip: 'New trip',
      speed: 'Speed', battery: 'Battery', signal: 'Signal', sig_good: 'Good', sig_weak: 'Weak', sig_none: 'None', sig_null: 'Unavailable',
      location: 'Location', heading: 'Heading', peak: 'Peak g', heartbeat: 'Heartbeat',
      hb_none: 'Not sent', hb_line: '#{seq} · {t} · ', delivered: 'delivered', not_delivered: 'not delivered', every: 'every {n} s',
      impact: 'Simulate impact', slowdown: 'Abrupt slowdown', close_app: 'Stop sending (close app)', end: 'End Trip',
      below_speed: 'Impact at {s} km/h: not above {n} km/h, so no prompt. Reported in the next heartbeat.',
      slowed: 'Abrupt slowdown flagged in the heartbeat.', end_failed: 'End Trip not delivered. Still monitoring.',
      prompt_title: 'Possible impact', prompt_q: 'Are you OK?', im_safe: "I'm safe", get_help: 'Get help now', done: 'Close',
      impact_sending: 'Sending impact to server…', impact_sent: 'Impact received by server', impact_failed: 'Impact not delivered · retrying', impact_rejected: 'Impact rejected by server',
      impact_local: 'Impact not sent: trip is local only',
      cancel_pending: 'Cancellation pending', cancel_ack: 'Server confirmed. No alert.',
      cancel_late: 'Server confirmed. Your contact gets a correction.',
      help_sending: 'Sending help request…', help_sent: 'Help request delivered', help_failed: 'Not delivered. Retry or use SOS.',
      no_reply: 'No reply. The server decides now.',
      sos_note: 'Demo · alerts your contact and mosque team, not emergency services',
      sos_sending: 'Sending SOS…', sos_sent: 'SOS delivered', sos_failed: 'SOS not delivered', sos_no_trip: 'SOS not delivered: no monitored trip',
      requests: 'Requests', api_base: 'API: {b}', same_origin: 'same origin',
    },
    bm: {
      title: 'SANAD · Pemandu', simulator: 'Simulator', simulated: 'Simulasi', simulated_route: 'Simulasi · laluan demo',
      start_title: 'Mulakan perjalanan dipantau', driver: 'Pemandu', contact: 'Kenalan dipercayai', backup: 'Kenalan sandaran',
      consent: 'Kongsi dengan pasukan masjid jika kecemasan', fictional: 'Nama demo rekaan', start: 'Mula perjalanan',
      idle: 'Belum ada perjalanan', connecting: 'Menyambung…',
      active: 'Pemantauan aktif', active_note: 'Resit pelayan {t} · perjalanan {id}',
      local: 'Tempatan sahaja — tidak dipantau', local_note: 'Pelayan belum mengesahkan perjalanan ini. Tiada sesiapa akan dimaklumkan.',
      closed: 'Aplikasi ditutup · tiada data dihantar', closed_note: 'Pelayan kini menilai berdasarkan data terakhir yang diterima.',
      ended: 'Perjalanan tamat', ended_note: 'Pemantauan berhenti {t}.', retry: 'Cuba lagi', new_trip: 'Perjalanan baharu',
      speed: 'Kelajuan', battery: 'Bateri', signal: 'Isyarat', sig_good: 'Baik', sig_weak: 'Lemah', sig_none: 'Tiada', sig_null: 'Tiada bacaan',
      location: 'Lokasi', heading: 'Arah', peak: 'Puncak g', heartbeat: 'Denyut',
      hb_none: 'Belum dihantar', hb_line: '#{seq} · {t} · ', delivered: 'diterima', not_delivered: 'tidak dihantar', every: 'setiap {n} s',
      impact: 'Simulasi hentaman', slowdown: 'Brek mengejut', close_app: 'Henti hantar (tutup aplikasi)', end: 'Tamat Perjalanan',
      below_speed: 'Hentaman pada {s} km/j: tidak melebihi {n} km/j, jadi tiada gesaan. Dilaporkan dalam denyut seterusnya.',
      slowed: 'Brek mengejut ditanda dalam denyut.', end_failed: 'Tamat Perjalanan tidak dihantar. Masih dipantau.',
      prompt_title: 'Kemungkinan hentaman', prompt_q: 'Anda selamat?', im_safe: 'Saya selamat', get_help: 'Dapatkan bantuan', done: 'Tutup',
      impact_sending: 'Menghantar hentaman ke pelayan…', impact_sent: 'Hentaman diterima pelayan', impact_failed: 'Hentaman tidak dihantar · mencuba semula', impact_rejected: 'Hentaman ditolak pelayan',
      impact_local: 'Hentaman tidak dihantar: perjalanan tempatan sahaja',
      cancel_pending: 'Pembatalan belum disahkan', cancel_ack: 'Pelayan mengesahkan. Tiada amaran.',
      cancel_late: 'Pelayan mengesahkan. Kenalan anda menerima pembetulan.',
      help_sending: 'Menghantar permintaan bantuan…', help_sent: 'Permintaan bantuan dihantar', help_failed: 'Tidak dihantar. Cuba lagi atau guna SOS.',
      no_reply: 'Tiada jawapan. Pelayan akan menilai.',
      sos_note: 'Demo · memaklumkan kenalan dan pasukan masjid, bukan perkhidmatan kecemasan',
      sos_sending: 'Menghantar SOS…', sos_sent: 'SOS dihantar', sos_failed: 'SOS tidak dihantar', sos_no_trip: 'SOS tidak dihantar: tiada perjalanan dipantau',
      requests: 'Permintaan', api_base: 'API: {b}', same_origin: 'asal sama',
    },
  };
  let lang = localStorage.getItem('sanad.lang') === 'bm' ? 'bm' : 'en';
  const t = (k, vars) => String(T[lang][k] ?? k).replace(/\{(\w+)\}/g, (_, v) => (vars && vars[v] != null ? vars[v] : ''));
  const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString(lang === 'bm' ? 'ms-MY' : 'en-MY', { hour12: false }) : '');

  // ---------- state ----------
  const S = {
    started: false, connecting: false, trip_id: null, receipt_at: null, ended: false, ended_at: null, closed: false,
    tripReq: null, config: L.mergeConfig(null),
    seq: 0, step: 0, speed: 65, battery: 80, signal: 'good', heading: 0, lat: null, lng: null,
    pendingPeak: null, pendingAbrupt: false, lastPeak: L.NORMAL_G, lastHb: null,
    prompt: null, sos: null, endReq: null, msg: '', log: [],
  };
  let hbTimer = null;
  let tickTimer = null;
  const retryTimers = new Set();

  // ---------- network ----------
  async function api(method, path, body, { force = false } = {}) {
    if (S.closed && !force) return { ok: false, status: 0, skipped: true };
    const entry = { at: new Date().toISOString(), method, path: path.replace(/^\/api\/trips\/[^/]+/, '/api/trips/:id'), code: '…' };
    S.log.unshift(entry);
    S.log.length = Math.min(S.log.length, 40);
    renderLog();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(API + path, {
        method, signal: ctl.signal,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => null);
      entry.code = res.status;
      return { ok: res.ok, status: res.status, body: json };
    } catch (e) {
      entry.code = 'no reply';
      return { ok: false, status: 0, error: e };
    } finally {
      clearTimeout(timer);
      renderLog();
    }
  }

  function later(fn, ms) {
    const id = setTimeout(() => { retryTimers.delete(id); fn(); }, ms);
    retryTimers.add(id);
  }

  // ---------- trip ----------
  async function startTrip() {
    const form = { driver_name: $('fDriver').value, contact_name: $('fContact').value, backup_name: $('fBackup').value,
      consent_mosque: $('fConsent').checked, destination: L.DEFAULT_TRIP.destination };
    if (!L.validTripForm(form)) return;
    S.started = true;
    S.tripReq = L.buildTripRequest(form); // request_id kept for retries
    const p = L.routePoint(0);
    Object.assign(S, { lat: p.lat, lng: p.lng, heading: p.heading });
    await sendTrip();
  }

  async function sendTrip() {
    S.connecting = true;
    render();
    const r = await api('POST', '/api/trips', S.tripReq);
    S.connecting = false;
    if (r.ok && L.isReceipt(r.body)) {
      S.trip_id = r.body.trip_id;
      S.receipt_at = r.body.receipt_at;
      S.config = L.mergeConfig(r.body.config);
      startHeartbeats();
      sendHeartbeat();
    }
    render();
  }

  function startHeartbeats() {
    clearInterval(hbTimer);
    hbTimer = setInterval(sendHeartbeat, S.config.heartbeat_interval_s * 1000);
  }

  async function sendHeartbeat() {
    if (!S.trip_id || S.ended || S.closed) return;
    if (S.speed > 0) S.step += 1;
    const p = L.routePoint(S.step);
    Object.assign(S, { lat: p.lat, lng: p.lng, heading: p.heading });
    S.seq += 1;
    const peak = S.pendingPeak ?? (L.NORMAL_G + Math.random() * 0.2);
    const abrupt = S.pendingAbrupt;
    S.lastPeak = peak;
    const body = L.buildHeartbeat({ seq: S.seq, lat: S.lat, lng: S.lng, accuracy_m: 12, speed_kmh: S.speed,
      heading: S.heading, peak_g: peak, battery_pct: S.battery, signal: S.signal || null, abrupt_slowdown: abrupt }, Date.now());
    S.lastHb = { seq: S.seq, at: body.captured_at, ok: null };
    render();
    const r = await api('POST', `/api/trips/${S.trip_id}/heartbeats`, body);
    if (r.skipped) return;
    S.lastHb.ok = r.ok;
    if (r.ok) {
      // Abnormal evidence stays pending until a heartbeat carrying it is delivered.
      if (S.pendingPeak === peak) S.pendingPeak = null;
      if (abrupt) S.pendingAbrupt = false;
    }
    if (r.status === 409) markEnded(null);
    render();
  }

  function simulateImpact() {
    if (!S.started || S.ended || S.closed) return;
    S.pendingPeak = L.IMPACT_G;
    S.lastPeak = L.IMPACT_G;
    if (!L.shouldTriggerImpact(L.IMPACT_G, S.speed, S.config)) {
      S.msg = t('below_speed', { s: S.speed, n: S.config.impact_min_speed_kmh });
      render();
      return;
    }
    S.msg = '';
    const startedAt = Date.now();
    S.prompt = {
      startedAt, reply: null, finished: false,
      impact: L.buildImpact({ peak_g: L.IMPACT_G, speed_kmh: S.speed, lat: S.lat, lng: S.lng, accuracy_m: 12 }, startedAt),
      upload: S.trip_id ? 'sending' : 'local', cancel: null, help: null, lastBeep: null,
    };
    unlockAudio();
    if (S.trip_id) uploadImpact(S.prompt);
    clearInterval(tickTimer);
    tickTimer = setInterval(tick, 250);
    tick();
  }

  async function uploadImpact(pr) {
    if (S.prompt !== pr || S.closed) return;
    const r = await api('POST', `/api/trips/${S.trip_id}/impact`, pr.impact);
    if (S.prompt !== pr || r.skipped) return;
    if (r.status === 409) return markEnded(null);
    const transient = r.status === 0 || r.status >= 500;
    pr.upload = r.ok ? 'ok' : transient ? 'fail' : 'rejected';
    if (transient) later(() => uploadImpact(pr), RETRY_MS); // same event_id: safe to retry
    renderPrompt();
  }

  function tick() {
    const pr = S.prompt;
    if (!pr) return;
    const left = L.countdownLeft(pr.startedAt, Date.now(), S.config.cancel_window_s);
    if (!pr.reply && left > 0 && pr.lastBeep !== left) { pr.lastBeep = left; beep(left <= 5 ? 1040 : 880); }
    if (left === 0 && !pr.finished) { pr.finished = true; if (!pr.reply) beep(520, 0.4); }
    if (pr.finished && (pr.reply || pr.upload !== 'sending')) clearInterval(tickTimer);
    renderPrompt();
  }

  async function imSafe() {
    const pr = S.prompt;
    if (!pr || pr.reply) return;
    pr.reply = 'safe';
    pr.cancel = { req: L.buildCancel(Date.now()), state: 'pending', late: false };
    renderPrompt();
    sendCancel(pr);
  }

  async function sendCancel(pr) {
    if (S.closed || !S.trip_id) return;
    const r = await api('POST', `/api/trips/${S.trip_id}/cancel`, pr.cancel.req);
    if (r.skipped) return;
    if (r.ok && L.cancelAcknowledged(r.body)) {
      pr.cancel.state = 'ack';
      pr.cancel.late = !!r.body.late;
    } else {
      later(() => sendCancel(pr), RETRY_MS); // stays "Cancellation pending" until acknowledged
    }
    renderPrompt();
  }

  async function getHelp() {
    const pr = S.prompt;
    if (!pr || pr.reply === 'safe') return;
    pr.reply = 'help';
    if (!pr.help) pr.help = { req: L.buildHelp('get_help_now'), state: 'sending' };
    pr.help.state = 'sending';
    renderPrompt();
    if (!S.trip_id) { pr.help.state = 'fail'; renderPrompt(); return; }
    const r = await api('POST', `/api/trips/${S.trip_id}/help`, pr.help.req, { force: true });
    pr.help.state = r.ok ? 'ok' : 'fail';
    renderPrompt();
  }

  async function sos() {
    S.sos = { req: (S.sos && S.sos.state === 'fail') ? S.sos.req : L.buildHelp('manual_sos'), state: 'sending' };
    renderSos();
    if (!S.trip_id) { S.sos.state = 'no_trip'; renderSos(); return; }
    // The driver pressed SOS, so it goes out after "close app" or End too (S2 takes help in every
    // trip state). Heartbeats stay stopped.
    const r = await api('POST', `/api/trips/${S.trip_id}/help`, S.sos.req, { force: true });
    S.sos.state = r.ok ? 'ok' : 'fail';
    renderSos();
  }

  function abruptSlowdown() {
    if (!S.started || S.ended || S.closed) return;
    S.pendingAbrupt = true;
    S.speed = L.SLOWDOWN_SPEED;
    S.msg = t('slowed');
    if (S.trip_id) { startHeartbeats(); sendHeartbeat(); }
    render();
  }

  function closeApp() {
    S.closed = true;
    clearInterval(hbTimer);
    clearInterval(tickTimer);
    retryTimers.forEach(clearTimeout);
    retryTimers.clear();
    S.prompt = null;
    S.msg = '';
    render();
  }

  async function endTrip() {
    if (!S.trip_id || S.ended || S.closed) { if (!S.trip_id) markEnded(new Date().toISOString()); return; }
    S.endReq = S.endReq || L.buildEnd();
    const r = await api('POST', `/api/trips/${S.trip_id}/end`, S.endReq);
    if (r.ok) markEnded(r.body && r.body.ended_at);
    else { S.msg = t('end_failed'); render(); }
  }

  function markEnded(at) {
    S.ended = true;
    S.ended_at = at || new Date().toISOString();
    clearInterval(hbTimer);
    clearInterval(tickTimer);
    retryTimers.forEach(clearTimeout);
    retryTimers.clear();
    S.prompt = null;
    S.msg = '';
    render();
  }

  function newTrip() {
    location.reload();
  }

  // ---------- audio (beep each second of the countdown) ----------
  let audio = null;
  function unlockAudio() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { audio = null; }
  }
  function beep(freq, dur = 0.15) {
    if (!audio) return;
    try {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.2, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + dur);
    } catch { /* no audio device: the visual countdown still runs */ }
  }

  // ---------- render ----------
  function applyLang() {
    document.documentElement.lang = lang === 'bm' ? 'ms' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.l === lang));
    $('apiBase').textContent = t('api_base', { b: API || t('same_origin') });
    render();
  }

  function render() {
    const state = S.connecting ? 'connecting' : L.monitorState(S);
    const box = $('status');
    box.className = 'card status ' + state;
    $('statusText').textContent = t(state === 'connecting' ? 'connecting' : state);
    const notes = {
      idle: '', connecting: '',
      active: t('active_note', { t: clock(S.receipt_at), id: S.trip_id }),
      local: t('local_note'), closed: S.trip_id ? t('closed_note') : t('local_note'),
      ended: t('ended_note', { t: clock(S.ended_at) }),
    };
    $('statusNote').textContent = notes[state] || '';
    $('retryBtn').hidden = state !== 'local';
    $('newTripBtn').hidden = !(state === 'ended' || state === 'closed');

    $('startCard').hidden = S.started;
    $('tripCard').hidden = !S.started;

    $('speed').value = S.speed;
    $('speedVal').textContent = S.speed;
    $('battery').value = S.battery;
    $('batteryVal').textContent = S.battery;
    document.querySelectorAll('#signal button').forEach((b) => b.classList.toggle('on', b.dataset.v === (S.signal || '')));
    $('locVal').textContent = S.lat == null ? '—' : `${S.lat.toFixed(4)}, ${S.lng.toFixed(4)}`;
    $('headVal').textContent = S.heading;
    $('gVal').textContent = (S.pendingPeak ?? S.lastPeak).toFixed(1);

    const hb = $('hbVal');
    if (!S.lastHb) hb.textContent = t('hb_none');
    else {
      const ok = S.lastHb.ok;
      hb.innerHTML = '';
      hb.append(t('hb_line', { seq: S.lastHb.seq, t: clock(S.lastHb.at) }));
      const s = document.createElement('span');
      s.className = ok === false ? 'bad' : ok ? 'ok' : '';
      s.textContent = ok === null ? '…' : t(ok ? 'delivered' : 'not_delivered');
      hb.append(s);
    }
    if (state === 'active') hb.append(' · ' + t('every', { n: S.config.heartbeat_interval_s }));

    const live = S.started && !S.ended && !S.closed;
    ['impactBtn', 'slowBtn', 'closeBtn'].forEach((id) => { $(id).disabled = !live; });
    $('endBtn').disabled = !live;
    ['speed', 'battery'].forEach((id) => { $(id).disabled = !live; });
    document.querySelectorAll('#signal button').forEach((b) => { b.disabled = !live; });
    $('tripMsg').textContent = S.msg;
    renderPrompt();
    renderSos();
  }

  function renderPrompt() {
    const pr = S.prompt;
    $('prompt').hidden = !pr || pr.dismissed;
    // A dismissed prompt with an unconfirmed cancel keeps saying so under the controls (Req 3.2).
    const waiting = pr && pr.dismissed && pr.reply === 'safe' && pr.cancel.state !== 'ack';
    if (pr && pr.dismissed) $('tripMsg').textContent = waiting ? t('cancel_pending') : S.msg;
    if (!pr || pr.dismissed) return;
    const left = L.countdownLeft(pr.startedAt, Date.now(), S.config.cancel_window_s);
    const count = $('count');
    count.textContent = left;
    count.classList.toggle('zero', left === 0 || !!pr.reply);
    $('promptQ').hidden = !!pr.reply || left === 0;
    $('promptBtns').hidden = !!pr.reply || left === 0;

    let txt = '';
    let cls = '';
    if (pr.reply === 'safe') {
      if (pr.cancel.state === 'ack') { txt = t(pr.cancel.late ? 'cancel_late' : 'cancel_ack'); cls = 'ok'; }
      else { txt = t('cancel_pending'); cls = 'pending'; }
    } else if (pr.reply === 'help') {
      const st = pr.help.state;
      txt = t(st === 'ok' ? 'help_sent' : st === 'fail' ? 'help_failed' : 'help_sending');
      cls = st === 'ok' ? 'ok' : st === 'fail' ? 'bad' : 'pending';
    } else if (left === 0) {
      txt = t('no_reply');
    }
    const ps = $('promptState');
    ps.textContent = txt;
    ps.className = 'pstate ' + cls;
    $('uploadState').textContent = t({ sending: 'impact_sending', ok: 'impact_sent', fail: 'impact_failed', rejected: 'impact_rejected', local: 'impact_local' }[pr.upload]);
    $('helpRetryBtn').hidden = !(pr.reply === 'help' && pr.help.state === 'fail');
    $('promptDone').hidden = !(left === 0 || pr.reply);
  }

  function renderSos() {
    const el = $('sosStatus');
    const st = S.sos && S.sos.state;
    el.textContent = st ? t({ sending: 'sos_sending', ok: 'sos_sent', fail: 'sos_failed', no_trip: 'sos_no_trip' }[st]) : '';
    el.className = 'sosstatus ' + (st === 'ok' ? 'ok' : st === 'sending' ? 'pending' : st ? 'bad' : '');
  }

  function renderLog() {
    const ol = $('log');
    ol.innerHTML = '';
    for (const e of S.log) {
      const li = document.createElement('li');
      const tm = document.createElement('time');
      tm.textContent = clock(e.at);
      const p = document.createElement('span');
      p.textContent = `${e.method} ${e.path}`;
      const c = document.createElement('span');
      c.className = 'code ' + (typeof e.code === 'number' && e.code < 300 ? 'ok' : e.code === '…' ? '' : 'bad');
      c.textContent = e.code;
      li.append(tm, p, c);
      ol.append(li);
    }
  }

  // ---------- wire up ----------
  $('fDriver').value = L.DEFAULT_TRIP.driver_name;
  $('fContact').value = L.DEFAULT_TRIP.contact_name;
  $('fBackup').value = L.DEFAULT_TRIP.backup_name;
  $('fConsent').checked = L.DEFAULT_TRIP.consent_mosque;
  $('startBtn').onclick = startTrip;
  $('retryBtn').onclick = sendTrip;
  $('newTripBtn').onclick = newTrip;
  $('speed').oninput = (e) => { S.speed = Number(e.target.value); $('speedVal').textContent = S.speed; };
  $('battery').oninput = (e) => { S.battery = Number(e.target.value); $('batteryVal').textContent = S.battery; };
  document.querySelectorAll('#signal button').forEach((b) => { b.onclick = () => { S.signal = b.dataset.v || null; render(); }; });
  $('impactBtn').onclick = simulateImpact;
  $('slowBtn').onclick = abruptSlowdown;
  $('closeBtn').onclick = closeApp;
  $('endBtn').onclick = endTrip;
  $('safeBtn').onclick = imSafe;
  $('helpBtn').onclick = getHelp;
  $('helpRetryBtn').onclick = getHelp;
  $('promptDone').onclick = () => { clearInterval(tickTimer); S.prompt.dismissed = true; render(); };
  $('sosBtn').onclick = sos;
  document.querySelectorAll('.lang button').forEach((b) => {
    b.onclick = () => { lang = b.dataset.l; localStorage.setItem('sanad.lang', lang); applyLang(); renderLog(); };
  });
  applyLang();

  // Test hook for the browser checks only (read-only view of state).
  window.__sim = { state: S };
})();
