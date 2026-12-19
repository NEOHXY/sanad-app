// Connects the SANAD UI v2 screens to the sanad-app server for the demo.
// Only runs when the page is served by the server (http/https).
(function () {
  'use strict';
  var page = (location.pathname.split('/').pop() || '').replace('.dc.html', '');
  var live = /^https?:$/.test(location.protocol);

  // Show the 390 px screen in the middle of a laptop screen.
  var css = document.createElement('style');
  css.textContent = 'html{background:#D9D9DD}body{display:flex;justify-content:center;min-height:100vh;background:#D9D9DD}' +
    '.sanad-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#111;color:#fff;border-radius:14px;padding:10px 16px;font:14px Arial,sans-serif;z-index:99;max-width:340px;text-align:center}';
  document.head.appendChild(css);

  function toast(t) {
    var d = document.createElement('div'); d.className = 'sanad-toast'; d.textContent = t;
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }
  function api(method, url, body) {
    return fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  }
  // Wait for the design runtime to draw the screen, then find a node by its exact text.
  function ready(fn) {
    var n = 0, t = setInterval(function () {
      if (document.body.innerText.trim().length > 20 || ++n > 50) { clearInterval(t); fn(); }
    }, 100);
  }
  function byText(txt) {
    var all = document.querySelectorAll('body *');
    for (var i = 0; i < all.length; i++) if (all[i].children.length === 0 && all[i].textContent.trim() === txt) return all[i];
    return null;
  }
  function tileOf(el) {
    var p = el; for (var i = 0; i < 4 && p && p.parentElement; i++) { p = p.parentElement; if (/border-radius/.test(p.getAttribute('style') || '') && p.offsetWidth > 120) return p; }
    return el.parentElement;
  }

  // Any screen other than the two "SOS sent" screens starts a fresh SOS next time.
  if (page !== 'SOSPack' && page !== 'HelpSent') sessionStorage.removeItem('sanad-sos');

  function hhmm() { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function setAll(txt, to) { document.querySelectorAll('body *').forEach(function (e) { if (e.children.length === 0 && e.textContent.indexOf(txt) >= 0) e.textContent = e.textContent.split(txt).join(to); }); }

  // Sends the SOS through the trips API. Resolves with the incident id, rejects if the server did not take it.
  function sendSOS(source, note) {
    var done = sessionStorage.getItem('sanad-sos');
    if (done) return Promise.resolve(JSON.parse(done));
    if (!live) return Promise.reject(new Error('not served by the Sanad server'));
    var rid = 'phone-' + Date.now();
    return api('POST', '/api/trips', { request_id: rid, driver_name: 'Aina (demo)', contact_name: 'Mum (demo)', backup_name: 'Masjid Al-Hidayah (demo)', consent_mosque: true, destination: 'Melaka' })
      .then(function (t) {
        return api('POST', '/api/trips/' + t.trip_id + '/heartbeats', { seq: 1, captured_at: Date.now(), lat: 2.2667, lng: 102.2833, accuracy_m: 12, speed_kmh: 0, battery_pct: 64, signal: 'good' })
          .then(function () { return api('POST', '/api/trips/' + t.trip_id + '/help', { request_id: rid + '-h', source: source, description: note }); });
      })
      .then(function (h) { var out = { id: h.incident_id, at: hhmm() }; sessionStorage.setItem('sanad-sos', JSON.stringify(out)); return out; });
  }

  // 1.6 Help status, reached from Report an incident > Voice SOS.
  if (page === 'HelpSent') ready(function () {
    var h = byText('Help requested') || byText('Bantuan diminta');
    setAll('10:12', '…');
    if (h) h.textContent = 'Sending…';
    sendSOS('manual_sos', 'SOS from Report an incident (voice or typed).').then(function (r) {
      if (h) h.textContent = 'Help requested';
      setAll('…', r.at);
      toast('SOS on the server: ' + r.id);
    }).catch(function (e) {
      console.warn(e);
      if (h) { h.textContent = 'Not delivered'; h.style.color = '#B91C1C'; }
      setAll('…', '—');
      var pp = byText('Sent to Mum and the mosque team at the same time. This does not mean help is on the way yet.');
      if (pp) pp.textContent = 'Your SOS did not reach SANAD. Nobody has been told yet. Call 999 if you are in danger.';
      [['Received by SANAD', 'Not received by SANAD'], ['Mum notified', 'Mum not told yet'],
       ['Masjid Al-Hidayah team notified', 'Masjid Al-Hidayah team not told yet']].forEach(function (x) {
        var el = byText(x[0]); if (!el) return;
        el.textContent = x[1]; el.style.color = '#B91C1C';
        var row = el; while (row && row.parentElement && !row.querySelector('svg')) row = row.parentElement;
        var ic = row && row.querySelector('svg') && row.querySelector('svg').parentElement;
        if (ic && ic.offsetWidth < 40) { ic.innerHTML = ''; ic.style.background = '#FFFFFF'; ic.style.border = '2px solid #B91C1C'; ic.style.boxSizing = 'border-box'; }
      });
    });
  });

  // 1.5 SOS sent: success only after the server answers; real photo and voice note.
  if (page === 'SOSPack') ready(function () {
    var h = byText('Help is being alerted') || byText('Bantuan sedang dimaklumkan');
    var sub = document.querySelector('body') && Array.prototype.filter.call(document.querySelectorAll('body *'), function (e) { return e.children.length === 0 && /got your SOS at|menerima SOS anda/.test(e.textContent); })[0];
    var subText = sub ? sub.textContent : '';
    if (h) h.textContent = 'Sending your SOS…';
    if (sub) sub.textContent = 'Waiting for SANAD to confirm.';
    sendSOS('get_help_now', 'SOS from phone after a crash. Photo and voice note on the phone.').then(function (r) {
      if (h) h.textContent = 'Help is being alerted';
      if (sub) sub.textContent = subText.replace('10:12', r.at);
      setAll('10:12', r.at);
      toast('SOS on the server: ' + r.id + ' · open /inbox or /coordinator');
    }).catch(function (e) {
      console.warn(e);
      if (h) { h.textContent = 'Not delivered'; h.style.color = '#B91C1C'; }
      if (sub) sub.textContent = 'Your SOS did not reach SANAD. Call 999 if you are in danger.';
      setAll('10:12', '—');
      var anc = h; while (anc && anc.parentElement && !anc.querySelector('svg')) anc = anc.parentElement;
      var ic = anc && anc.querySelector('svg') && anc.querySelector('svg').parentElement;
      if (ic && ic.offsetWidth < 80) ic.innerHTML = '<b style="color:#fff;font-size:28px;font-family:Arial">!</b>';
    });
    var ph = byText('Add photo') || byText('Tambah gambar');
    if (ph) {
      var tile = tileOf(ph), inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.hidden = true; document.body.appendChild(inp);
      tile.style.cursor = 'pointer';
      tile.addEventListener('click', function () { inp.click(); });
      inp.addEventListener('change', function () {
        var f = inp.files[0]; if (!f) return;
        var r = new FileReader(); r.onload = function () {
          tile.style.backgroundImage = 'linear-gradient(#0000 40%,#000a),url(' + r.result + ')';
          tile.style.backgroundSize = 'cover'; tile.style.color = '#fff';
          var s = tile.querySelectorAll('div'); s.forEach(function (d) { d.style.color = '#fff'; });
          toast('Photo added to your SOS');
        }; r.readAsDataURL(f);
      });
    }
    var vo = byText('Voice note') || byText('Nota suara');
    if (vo) {
      var vt = tileOf(vo), vsub = byText('0:12 recorded') || byText('0:12 dirakam');
      if (vsub) vsub.textContent = 'Tap to record';
      vt.style.cursor = 'pointer';
      vt.addEventListener('click', function () {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Mic not available here'); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
          var rec = null; try { rec = new MediaRecorder(s); rec.start(); } catch (e) {}
          var t0 = Date.now(), id = setInterval(function () {
            var sec = Math.floor((Date.now() - t0) / 1000);
            if (vsub) vsub.textContent = '0:' + String(sec).padStart(2, '0') + ' recording…';
            if (sec >= 12) { clearInterval(id); try { rec && rec.stop(); } catch (e) {} s.getTracks().forEach(function (k) { k.stop(); }); if (vsub) vsub.textContent = '0:12 recorded'; toast('Voice note added to your SOS'); }
          }, 250);
        }).catch(function () { toast('Mic permission refused'); });
      });
    }
  });

  // Live totals from the T14 programs API on the share card.
  if (page === 'ShareCard' && live) ready(function () {
    function load() { return fetch('/api/programs?kind=fundraising').then(function (r) { return r.json(); }); }
    load().then(function (r) {
      if (r.programs && r.programs.length) return r;
      return fetch('/api/demo/programs/seed', { method: 'POST' }).then(load);
    }).then(function (r) {
      var p = (r.programs || []).filter(function (x) { return x.kind === 'fundraising'; })[0]; if (!p) return;
      var t = p.totals || {}, raised = Math.round((t.raised_sen || 0) / 100), goal = Math.round((t.goal_sen || 0) / 100);
      if (!goal) return;
      var pct = Math.min(100, Math.round(raised / goal * 100));
      var a = byText('RM 32,500'); if (a) a.textContent = 'RM ' + raised.toLocaleString('en-MY');
      var b = byText('65%'); if (b) b.textContent = pct + '%';
      var g = byText('Goal  RM 50,000') || byText('Goal RM 50,000'); if (g) g.textContent = 'Goal  RM ' + goal.toLocaleString('en-MY');
      var ti = byText('Flood relief for families in Kelantan'); if (ti) ti.textContent = p.title;
      var o = byText('Kasih Relief (demo)'); if (o) o.textContent = p.organiser.name;
      document.querySelectorAll('[style*="width: 65%"],[style*="width:65%"]').forEach(function (e) { e.style.width = Math.max(pct, 2) + '%'; });
    }).catch(function (e) { console.warn('programs API not reached', e); });
  });
})();
