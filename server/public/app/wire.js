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
    sendSOS('manual_sos', sessionStorage.getItem('sanad-story') === 'flood' && sessionStorage.getItem('sanad-flood') ? sessionStorage.getItem('sanad-flood') : 'SOS from Report an incident (voice or typed).').then(function (r) {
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
    // Evidence: one copy on this phone, one copy on the SANAD server.
    var evState = { photo: '', voice: '', location: '' }, incident = null, queue = [];
    var evBox = document.createElement('div');
    evBox.setAttribute('style', 'align-self:stretch;background:#fff;border-radius:16px;padding:10px 14px;font:13px/1.5 Arial,sans-serif;color:#333;box-sizing:border-box;flex-shrink:0');
    function drawEv() {
      evBox.innerHTML = '<b style="font-size:13px">Saved evidence</b>' + ['location', 'photo', 'voice'].map(function (k) {
        var n = { location: 'Last spot', photo: 'Photo', voice: 'Voice note' }[k];
        return '<div>' + n + ': ' + (evState[k] || 'waiting…') + '</div>';
      }).join('');
    }
    function upload(kind, data) {
      if (!live) { evState[kind] = 'on this phone ✓ · cloud: not connected'; drawEv(); return; }
      api('POST', '/api/evidence', { incident_id: incident, kind: kind, data: data })
        .then(function () { evState[kind] = 'on this phone ✓ · cloud ✓'; drawEv(); })
        .catch(function () { evState[kind] = 'on this phone ✓ · cloud: will retry'; drawEv(); });
    }
    function saveEv(kind, data) {
      try { localStorage.setItem('sanad-evidence-' + kind, JSON.stringify({ at: Date.now(), data: data })); } catch (e) {}
      evState[kind] = 'on this phone ✓ · uploading…'; drawEv();
      if (incident) upload(kind, data); else queue.push([kind, data]);
    }
    function sosReady(id) { incident = id; queue.splice(0).forEach(function (q) { upload(q[0], q[1]); }); }
    drawEv();
    saveEv('location', { place: 'Lebuh AMJ northbound, near Ayer Keroh exit', lat: 2.2667, lng: 102.2833, accuracy_m: 12, at: new Date().toISOString() });
    var h = byText('Help is being alerted') || byText('Bantuan sedang dimaklumkan');
    var sub = document.querySelector('body') && Array.prototype.filter.call(document.querySelectorAll('body *'), function (e) { return e.children.length === 0 && /got your SOS at|menerima SOS anda/.test(e.textContent); })[0];
    var subText = sub ? sub.textContent : '';
    if (h) h.textContent = 'Sending your SOS…';
    if (sub) sub.textContent = 'Waiting for SANAD to confirm.';
    sendSOS('get_help_now', 'SOS from phone after a crash. Photo and voice note on the phone.').then(function (r) {
      if (h) h.textContent = 'Help is being alerted';
      sosReady(r.id);
      if (sub) sub.textContent = subText.replace('10:12', r.at);
      setAll('10:12', r.at);
      toast('SOS on the server: ' + r.id + ' · open /inbox or /coordinator');
    }).catch(function (e) {
      console.warn(e);
      if (h) { h.textContent = 'Not delivered'; h.style.color = '#B91C1C'; }
      if (sub) sub.textContent = 'Your SOS did not reach SANAD. Call 999 if you are in danger.';
      setAll('10:12', '—');
      ['location', 'photo', 'voice'].forEach(function (k) { if (evState[k]) evState[k] = 'on this phone ✓ · cloud: not sent'; }); queue = []; drawEv();
      var anc = h; while (anc && anc.parentElement && !anc.querySelector('svg')) anc = anc.parentElement;
      var ic = anc && anc.querySelector('svg') && anc.querySelector('svg').parentElement;
      if (ic && ic.offsetWidth < 80) ic.innerHTML = '<b style="color:#fff;font-size:28px;font-family:Arial">!</b>';
    });
    var ph = byText('Add photo') || byText('Tambah gambar');
    var phSub = byText('Scene or injuries') || byText('Tempat kejadian atau kecederaan');
    var tile = ph && tileOf(ph);
    function showPhoto(url, how) {
      tile.style.backgroundImage = 'linear-gradient(#0000 35%,#000b),url(' + url + ')';
      tile.style.backgroundSize = 'cover'; tile.style.backgroundPosition = 'center';
      tile.querySelectorAll('div,span').forEach(function (d) { d.style.color = '#fff'; });
      if (ph) ph.textContent = 'Photo added'; if (phSub) phSub.textContent = how + ' · tap to retake';
      saveEv('photo', url);
    }
    if (tile) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.hidden = true; document.body.appendChild(inp);
      tile.style.cursor = 'pointer';
      tile.addEventListener('click', function () { inp.click(); });
      inp.addEventListener('change', function () {
        var f = inp.files[0]; if (!f) return;
        var r = new FileReader(); r.onload = function () { showPhoto(r.result, 'Added by you'); toast('Photo added to your SOS'); }; r.readAsDataURL(f);
      });
    }

    if (tile && tile.parentElement) tile.parentElement.insertAdjacentElement('afterend', evBox);
    var vo = byText('Voice note') || byText('Nota suara');
    var vt = vo && tileOf(vo), vsub = byText('0:12 recorded') || byText('0:12 dirakam') || byText('Tap to record');
    var rec = null, recStream = null, recTimer = null, t0 = 0;
    function stopRec() {
      if (!rec) return;
      clearInterval(recTimer); try { rec.stop(); } catch (e) {}
      if (recStream) recStream.getTracks().forEach(function (k) { k.stop(); });
      var sec = Math.floor((Date.now() - t0) / 1000);
      if (vsub) vsub.textContent = '0:' + String(sec).padStart(2, '0') + ' recorded · tap to redo';
      rec = null; toast('Voice note added to your SOS');
    }
    function startRec(stream) {
      recStream = stream; t0 = Date.now();
      try {
        var chunks = [];
        var mr = rec = new MediaRecorder(new MediaStream(stream.getAudioTracks()));
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var fr = new FileReader(); fr.onload = function () { saveEv('voice', fr.result); };
          fr.readAsDataURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
        };
        rec.start();
      } catch (e) { rec = { stop: function () {} }; }
      recTimer = setInterval(function () {
        var sec = Math.floor((Date.now() - t0) / 1000);
        if (vsub) vsub.textContent = '0:' + String(sec).padStart(2, '0') + ' recording · tap to stop';
        if (sec >= 30) stopRec();
      }, 250);
    }
    if (vt) {
      if (vsub) vsub.textContent = 'Tap to record';
      vt.style.cursor = 'pointer';
      vt.addEventListener('click', function () {
        if (rec) { stopRec(); return; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Mic not available here'); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(startRec).catch(function () { toast('Mic permission refused'); });
      });
    }

    // Auto evidence: one photo and a voice note start by themselves when the SOS opens.
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true }).then(function (s) {
        var v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = s; v.play();
        setTimeout(function () {
          try {
            var c = document.createElement('canvas'); c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
            c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
            if (tile) showPhoto(c.toDataURL('image/jpeg', 0.8), 'Taken automatically');
          } catch (e) {}
          s.getVideoTracks().forEach(function (k) { k.stop(); });
          if (vt) startRec(s); else s.getTracks().forEach(function (k) { k.stop(); });
        }, 1500);
      }).catch(function (e) { console.warn('auto evidence off', e); });
    }
  });


  // 1.4 Crash prompt: real 30 s countdown. At 0 the SOS goes out by itself.
  if (page === 'Impact') ready(function () {
    var num = byText('24'), ring = document.querySelector('circle[stroke-dasharray]'), n = 30, left = true;
    var lab = document.querySelector('svg[aria-label]');
    function draw() {
      if (num) num.textContent = n;
      if (ring) ring.setAttribute('stroke-dashoffset', String(553 * (1 - n / 30)));
      if (lab) lab.setAttribute('aria-label', n + ' of 30 seconds left');
    }
    draw();
    var t = setInterval(function () {
      n--; draw();
      if (n <= 0) { clearInterval(t); if (left) location.href = 'SOSPack.dc.html'; }
    }, 1000);
    document.querySelectorAll('a[href]').forEach(function (a) { a.addEventListener('click', function () { left = false; clearInterval(t); }); });
  });

  // ---- Make the design's static controls work for the demo ----
  ready(function () {
    // Chips and choice tiles: tap to select. Groups with more than one picked chip allow many.
    var groups = new Map();
    document.querySelectorAll('button[aria-pressed]').forEach(function (b) {
      if (/^(EN|BM)$/.test(b.textContent.trim())) return;
      var g = b.parentElement; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b);
    });
    groups.forEach(function (bs) {
      var on = bs.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; });
      var off = bs.filter(function (b) { return b.getAttribute('aria-pressed') !== 'true'; });
      var onStyle = on[0] ? on[0].getAttribute('style') : null, offStyle = off[0] ? off[0].getAttribute('style') : null;
      var multi = on.length > 1;
      bs.forEach(function (b) {
        b.addEventListener('click', function () {
          if (!onStyle || !offStyle) return;
          var now = b.getAttribute('aria-pressed') === 'true';
          if (!multi) bs.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); x.setAttribute('style', offStyle); });
          var next = multi ? !now : true;
          b.setAttribute('aria-pressed', String(next)); b.setAttribute('style', next ? onStyle : offStyle);
        });
      });
    });

    function link(text, fn) {
      document.querySelectorAll('a[href="#"],button:not([aria-pressed])').forEach(function (a) {
        var t = a.innerText.replace(/\s+/g, ' ').trim(); if (t === text || (text.length > 6 && t.indexOf(text) === 0)) a.addEventListener('click', function (e) { e.preventDefault(); fn(a); });
      });
    }
    function go(url) { location.href = url; }
    function confirm999(a) {
      if (a.dataset.armed) { delete a.dataset.armed; location.href = 'tel:999'; toast('Calling 999'); return; }
      a.dataset.armed = '1'; toast('Tap again to call 999');
      setTimeout(function () { delete a.dataset.armed; }, 4000);
    }
    link('Call 999', confirm999);
    link('In danger? Call 999', confirm999);
    link('Pay on the official portal', function () { go('/zakat'); });
    link('Copy my incident summary', function () {
      var t = 'Road accident, Lebuh AMJ northbound near Ayer Keroh exit, 19 Dec 2026. Police report: [number]. Other vehicle: [plate, insurer]. Photos and voice note saved in SANAD. (demo)';
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Summary copied. Paste it into your claim.'); }, function () { toast(t); });
    });
    link('Talk to someone', function () { toast('A mosque counselling volunteer will call you (demo)'); });
    link('Drive without monitoring', function () { go('Trip.dc.html'); });
    link('Message the NGO', function () { toast('Message sent to the NGO (demo)'); });
    link('Speak again', function () { toast('Listening… (demo)'); });
    link('Change', function () { toast('Pick a contact (demo)'); });
    link('Me', function () { toast('Profile (demo)'); });
    link('Home', function () { go('Home.dc.html'); });
    link('CHARITY PROGRAM', function () { go('ShareCard.dc.html'); });
    link('WhatsApp', function () { window.open('https://wa.me/?text=' + encodeURIComponent('Help flood families with Sanad (demo)'), '_blank'); });
    link('Telegram', function () { window.open('https://t.me/share/url?text=' + encodeURIComponent('Help flood families with Sanad (demo)'), '_blank'); });
    link('Copy link', function () { (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(function () { toast('Link copied'); }, function () { toast(location.href); }); });
    link('Save image', function () { toast('Card saved to Photos (demo)'); });

    // Story links the design leaves out.
    var flood = Array.prototype.filter.call(document.querySelectorAll('body *'), function (e) { return e.children.length === 0 && /Day 1/.test(e.textContent); })[0];
    if (flood && page === 'Home') { flood.style.cursor = 'pointer'; flood.addEventListener('click', function () { go('FloodCheckIn.dc.html'); }); }
    function nextBtn(label, url) {
      var a = document.createElement('a'); a.href = url; a.textContent = label;
      a.setAttribute('style', 'display:flex;align-items:center;justify-content:center;align-self:stretch;flex-shrink:0;box-sizing:border-box;height:52px;border-radius:999px;background:#111;color:#fff;text-align:center;font:700 16px Arial,sans-serif;text-decoration:none');
      place(a);
    }
    function place(el) {
      var sp = Array.prototype.filter.call(document.querySelectorAll('div'), function (e) { return e.style.flexGrow === '1' && !e.children.length && !e.textContent.trim(); })[0];
      if (sp) sp.parentElement.insertBefore(el, sp);
      else { var root = document.querySelector('x-dc') || document.body; (root.firstElementChild || root).appendChild(el); }
    }
    if (page === 'Insurance') {
      var hot = byText('Insurer hotline: [on your policy card]'); if (hot) hot.remove();
      var box = document.createElement('div');
      box.setAttribute('style', 'background:#fff;border-radius:20px;padding:14px 16px;font-family:Arial,sans-serif;box-sizing:border-box;align-self:stretch');
      var rows = [['Amanah Takaful (demo)', 'Motor · medical card', '1-300-00-0001'], ['Sejahtera General (demo)', 'Motor · home and contents', '1-300-00-0002'], ['Rimbun Insurance (demo)', 'Medical · personal accident', '1-300-00-0003']];
      box.innerHTML = '<div style="font-size:13px;font-weight:700;margin-bottom:6px">Insurers and claim lines</div>' + rows.map(function (r) {
        return '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #EFEFEC"><div style="flex:1"><div style="font-size:14px;font-weight:700">' + r[0] + '</div><div style="font-size:12px;color:#6B6B6B">' + r[1] + ' · ' + r[2] + '</div></div><a href="#" data-demo-call="' + r[0] + '" style="height:36px;padding:0 14px;border-radius:999px;background:#F8E5E1;color:#C8382F;font-weight:700;font-size:13px;display:flex;align-items:center;text-decoration:none">Call</a></div>';
      }).join('') + '<div style="font-size:11px;color:#8A8A86;margin-top:6px">Names and numbers are made up for the demo.</div>';
      place(box);
      box.querySelectorAll('[data-demo-call]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); toast('Demo only. Use the claim line on your own policy card.'); }); });
      setAll('2 photos from your SOS', 'Photo from your SOS');
      setAll('2 gambar daripada SOS anda', 'Gambar daripada SOS anda');
    }
    // Flood check-in: remember what the person picked, for the help request.
    if (page === 'FloodCheckIn') {
      var send = document.querySelector('a[href="HelpSent.dc.html"]');
      if (send) send.addEventListener('click', function () {
        var picked = Array.prototype.filter.call(document.querySelectorAll('button[aria-pressed="true"]'), function (b) { return !/^(EN|BM)$/.test(b.textContent.trim()); })
          .map(function (b) { return b.textContent.replace(/\s+/g, ' ').trim(); });
        var who = Array.prototype.filter.call(document.querySelectorAll('body *'), function (e) { return e.children.length === 0 && /people/.test(e.textContent); })[0];
        sessionStorage.setItem('sanad-flood', 'Flood help request. Picked: ' + picked.join(', ') + (who ? '. With: ' + who.textContent.trim() : '') + '.');
      });
    }
    if (page === 'SOSPack') nextBtn('Next: support after the crash', 'CrashCare.dc.html');
    if (page === 'HelpSent') {
      if (sessionStorage.getItem('sanad-story') === 'flood') nextBtn('See people and help near you', 'CommunityMap.dc.html');
      else nextBtn('Next: support after the crash', 'CrashCare.dc.html');
    }
    if (page === 'FloodCheckIn' || page === 'Warning' || page === 'CommunityMap') sessionStorage.setItem('sanad-story', 'flood');
    if (page === 'Trip' || page === 'Impact' || page === 'VoiceSOS' || page === 'SOSPack' || page === 'CrashCare') sessionStorage.setItem('sanad-story', 'crash');
    if (page === 'Home') sessionStorage.removeItem('sanad-story');
    var crash = sessionStorage.getItem('sanad-story') === 'crash';

    // Shared screens opened from the crash story get crash words, not the flood sample.
    if (page === 'AidRequestCrash') {
      var med = Array.prototype.filter.call(document.querySelectorAll('button[aria-pressed]'), function (b) { return /Medical aid|Bantuan perubatan/.test(b.textContent); })[0];
      if (med) med.click();
      var ta = document.getElementById('ad');
      var txt = 'I was in a highway accident on Lebuh AMJ. I need help with hospital bills and follow-up visits.';
      if (ta) { ta.value = txt; ta.textContent = txt; }
      setAll('Our house was flooded. We need food for 5 people for one week.', txt);
      setAll('Taman Merdeka, Melaka · shown only to verified NGOs', 'Ayer Keroh, Melaka · shown only to verified NGOs');
      var five = Array.prototype.filter.call(document.querySelectorAll('body *'), function (e) { return e.children.length === 0 && e.textContent.trim() === '5'; })[0];
      if (five) five.textContent = '1';
    }
    if (page === 'AidStatusCrash') setAll('Food aid', 'Medical aid');
    if (page === 'ShareCardCrash') {
      setAll('Flood relief for families in Kelantan', 'Help Aina after a highway crash');
      setAll('Help families get clean water, food and dry bedding.', 'Hospital bills and car repairs after the accident on Lebuh AMJ.');
      setAll('RM 32,500', 'RM 3,250'); setAll('65%', '41%'); setAll('Goal  RM 50,000', 'Goal  RM 8,000');
      setAll('Kasih Relief (demo)', 'Surau Al-Hidayah (demo)');
      document.querySelectorAll('[style*="65%"]').forEach(function (e) { e.style.width = '41%'; });
      document.querySelectorAll('*').forEach(function (e) {
        var bg = e.getAttribute('style') || '';
        if (/flood\.jpg/.test(bg)) e.style.backgroundImage = 'linear-gradient(160deg,#2B2F33,#55606A)';
      });
      document.querySelectorAll('img[src*="flood"]').forEach(function (im) { im.removeAttribute('src'); im.style.background = 'linear-gradient(160deg,#2B2F33,#55606A)'; });
    }
    if (page === 'DonateCrash') {
      var cash = document.querySelector('button[aria-label="Cash"]'); if (cash) cash.click();
      setAll('Rice 5 kg · 40 bags still needed', 'Cash · RM 4,750 still needed');
      setAll('2 bags', 'RM 50'); setAll('40 bags', 'RM 500'); setAll('1 bag', 'RM 10');
      sessionStorage.setItem('sanad-gift', 'RM 50');
    }
    if (page === 'ReceiptCrash') {
      var gift = sessionStorage.getItem('sanad-gift') || 'RM 50';
      setAll('2 bags × Rice 5 kg', gift + ' · Help Aina after a highway crash');
      setAll('Show this QR at Masjid Al-Hidayah. Staff scan it to confirm your items arrived.', 'Keep this receipt. Surau Al-Hidayah (demo) uses your gift for Aina’s hospital bills.');
      setAll('Received and verified', 'Received by Surau Al-Hidayah');
      setAll('Staff scan your QR', 'Payment confirmed (simulated)');
      setAll('Given to a family', 'Paid to the hospital');
    }
  });
})();
