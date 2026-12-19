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

  // 1.5 SOS sent: create a real alert on the server, add a real photo and voice note.
  if (page === 'SOSPack') ready(function () {
    if (live && !sessionStorage.getItem('sanad-sos')) {
      var rid = 'phone-' + Date.now();
      api('POST', '/api/trips', { request_id: rid, driver_name: 'Aina (demo)', contact_name: 'Mum (demo)', backup_name: 'Masjid Al-Hidayah (demo)', consent_mosque: true, destination: 'Melaka' })
        .then(function (t) {
          return api('POST', '/api/trips/' + t.trip_id + '/heartbeats', { seq: 1, captured_at: Date.now(), lat: 2.2667, lng: 102.2833, accuracy_m: 12, speed_kmh: 0, battery_pct: 64, signal: 'good' })
            .then(function () { return api('POST', '/api/trips/' + t.trip_id + '/help', { request_id: rid + '-h', source: 'get_help_now', description: 'SOS from phone after a crash. Photo and voice note on the phone.' }); });
        })
        .then(function (h) { sessionStorage.setItem('sanad-sos', h.incident_id); toast('SOS on the server: ' + h.incident_id + ' · open /inbox or /coordinator'); })
        .catch(function (e) { console.warn('SOS not sent to server', e); });
    }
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
      var vt = tileOf(vo), sub = byText('0:12 recorded') || byText('0:12 dirakam');
      vt.style.cursor = 'pointer';
      vt.addEventListener('click', function () {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Mic not available here'); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
          var rec = null; try { rec = new MediaRecorder(s); rec.start(); } catch (e) {}
          var t0 = Date.now(), id = setInterval(function () {
            var sec = Math.floor((Date.now() - t0) / 1000);
            if (sub) sub.textContent = '0:' + String(sec).padStart(2, '0') + ' recording…';
            if (sec >= 12) { clearInterval(id); try { rec && rec.stop(); } catch (e) {} s.getTracks().forEach(function (k) { k.stop(); }); if (sub) sub.textContent = '0:12 recorded'; toast('Voice note added to your SOS'); }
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
