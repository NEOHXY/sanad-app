// Shared helpers for the Contact Inbox and Coordinator View. One language at a time (Req 8.8).
const SANAD = (() => {
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const listeners = [];

  const T = {
    en: {
      inbox: 'Family inbox', coordinator: 'Mosque team', simulated: 'Simulated time',
      empty_inbox: 'No alerts. You will see one here if a trip needs a check.',
      empty_coord: 'No incidents.',
      auto: 'Auto alert · unconfirmed', manual: 'Help requested by driver',
      reason: 'Reason', last_update: 'Last update', accuracy: 'Accuracy', age: 'Age', coords: 'Coordinates', address: 'Address',
      no_fix: 'No location received.', last_spot: 'Last known spot, not a crash site',
      directions: 'Directions', copy: 'Copy location', copied: 'Copied',
      ack: 'Contact Acknowledged', checking: 'Checking on Driver', mosque: 'Update the mosque team',
      safe: 'Safe', assist: 'Assistance Required', timeline: 'Timeline',
      verify: 'Verify', verify_title: 'Check before sending help',
      v_family_tried: 'The family tried to reach the driver', v_location_recent: 'The location is recent',
      v_not_duplicate: 'It is not a duplicate', v_no_im_safe: 'No "I\'m safe" received',
      acknowledge: 'Acknowledge', assign: 'Send volunteer', volunteer_name: 'Volunteer name',
      resolve: 'Close case', note: 'What happened', status: 'Status', backup_sent: 'Backup contact alerted',
      correction: 'Driver later said they are safe', trip_ended: 'Trip ended. Alert stays open.',
      st_new: 'New', st_acknowledged: 'Acknowledged', st_verified: 'Verified', st_assigned: 'Volunteer sent', st_resolved: 'Closed',
      ai: 'Text improved by AI', template: 'Template text', ago: 'ago', sec: 's', min: 'min',
      demo_add: 'Add demo alert',
      volunteer: 'Volunteer', task: 'Your task', empty_tasks: 'No tasks. The mosque team will send one here.',
      safety_first: 'Call 999 first if anyone is injured. Don\'t move injured people.',
      call999: 'Call 999', navigate: 'Navigate', on_way: 'On my way', arrived: 'Arrived', report: 'Send report',
      t_assigned: 'Assigned', t_on_way: 'On my way', t_arrived: 'Arrived', t_reported: 'Reported',
      found: 'What did you find?', f_safe: 'Person is safe', f_needs_help: 'Needs help', f_not_found: 'Not found',
      dangerous: 'Dangerous scene', dangerous_note: 'Only trained volunteers can go.', trained: 'Rescue trained', untrained: 'Not rescue trained',
      km: 'km away', straight: 'straight line', sk_first_aid: 'First aid', sk_crash_scene: 'Crash scene', sk_car: 'Has a car',
      outcome: 'Outcome', o_safe: 'Person is safe', o_helped: 'Help was given', o_false_alarm: 'False alarm',
      confirmed_by: 'Safety confirmed by', closed_by_mosque: 'Closed by the mosque team', task_closed: 'Case closed. Thank you.',
      you_are: 'You are',
      tl: {
        alert_created: 'Alert created', sent_to_contact_and_mosque: 'Sent to family and mosque team',
        reason_added: 'Reason added', text_updated_ai: 'Text improved by AI', backup_notified: 'Backup contact alerted',
        driver_said_safe: 'Driver said "I\'m safe"', trip_ended: 'Trip ended, alert stays open',
        contact_acknowledged: 'Contact acknowledged', contact_checking: 'Checking on driver',
        contact_mosque_updated: 'Mosque team updated', contact_safe: 'Marked safe',
        contact_assistance_required: 'Assistance required', coordinator_acknowledged: 'Mosque team acknowledged',
        coordinator_verified: 'Verified', volunteer_assigned: 'Volunteer sent', resolved: 'Case closed',
        task_on_way: 'Volunteer on the way', task_arrived: 'Volunteer arrived', task_reported: 'Volunteer report',
      },
    },
    bm: {
      inbox: 'Peti masuk keluarga', coordinator: 'Pasukan masjid', simulated: 'Masa simulasi',
      empty_inbox: 'Tiada amaran. Amaran akan muncul di sini jika perjalanan perlu disemak.',
      empty_coord: 'Tiada insiden.',
      auto: 'Amaran auto · belum disahkan', manual: 'Bantuan diminta oleh pemandu',
      reason: 'Sebab', last_update: 'Kemas kini terakhir', accuracy: 'Ketepatan', age: 'Usia', coords: 'Koordinat', address: 'Alamat',
      no_fix: 'Tiada lokasi diterima.', last_spot: 'Lokasi terakhir diketahui, bukan lokasi kemalangan',
      directions: 'Arah', copy: 'Salin lokasi', copied: 'Disalin',
      ack: 'Diterima oleh kenalan', checking: 'Sedang menghubungi pemandu', mosque: 'Maklumkan pasukan masjid',
      safe: 'Selamat', assist: 'Perlu bantuan', timeline: 'Garis masa',
      verify: 'Sahkan', verify_title: 'Semak sebelum hantar bantuan',
      v_family_tried: 'Keluarga sudah cuba menghubungi pemandu', v_location_recent: 'Lokasi masih baharu',
      v_not_duplicate: 'Bukan pendua', v_no_im_safe: 'Tiada "Saya selamat" diterima',
      acknowledge: 'Terima', assign: 'Hantar sukarelawan', volunteer_name: 'Nama sukarelawan',
      resolve: 'Tutup kes', note: 'Apa yang berlaku', status: 'Status', backup_sent: 'Kenalan simpanan dimaklumkan',
      correction: 'Pemandu kemudian berkata dia selamat', trip_ended: 'Perjalanan tamat. Amaran kekal dibuka.',
      st_new: 'Baharu', st_acknowledged: 'Diterima', st_verified: 'Disahkan', st_assigned: 'Sukarelawan dihantar', st_resolved: 'Ditutup',
      ai: 'Teks diperbaiki oleh AI', template: 'Teks templat', ago: 'lalu', sec: 's', min: 'min',
      demo_add: 'Tambah amaran demo',
      volunteer: 'Sukarelawan', task: 'Tugas anda', empty_tasks: 'Tiada tugas. Pasukan masjid akan menghantarnya di sini.',
      safety_first: 'Hubungi 999 dahulu jika ada yang cedera. Jangan alihkan orang yang cedera.',
      call999: 'Hubungi 999', navigate: 'Navigasi', on_way: 'Dalam perjalanan', arrived: 'Sudah sampai', report: 'Hantar laporan',
      t_assigned: 'Ditugaskan', t_on_way: 'Dalam perjalanan', t_arrived: 'Sudah sampai', t_reported: 'Dilaporkan',
      found: 'Apa yang anda temui?', f_safe: 'Orang itu selamat', f_needs_help: 'Perlu bantuan', f_not_found: 'Tidak ditemui',
      dangerous: 'Lokasi berbahaya', dangerous_note: 'Hanya sukarelawan terlatih boleh pergi.', trained: 'Terlatih menyelamat', untrained: 'Tidak terlatih menyelamat',
      km: 'km jauhnya', straight: 'garis lurus', sk_first_aid: 'Pertolongan cemas', sk_crash_scene: 'Lokasi kemalangan', sk_car: 'Ada kereta',
      outcome: 'Keputusan', o_safe: 'Orang itu selamat', o_helped: 'Bantuan diberi', o_false_alarm: 'Amaran palsu',
      confirmed_by: 'Keselamatan disahkan oleh', closed_by_mosque: 'Ditutup oleh pasukan masjid', task_closed: 'Kes ditutup. Terima kasih.',
      you_are: 'Anda ialah',
      tl: {
        alert_created: 'Amaran dicipta', sent_to_contact_and_mosque: 'Dihantar kepada keluarga dan pasukan masjid',
        reason_added: 'Sebab ditambah', text_updated_ai: 'Teks diperbaiki oleh AI', backup_notified: 'Kenalan simpanan dimaklumkan',
        driver_said_safe: 'Pemandu berkata "Saya selamat"', trip_ended: 'Perjalanan tamat, amaran kekal dibuka',
        contact_acknowledged: 'Kenalan menerima', contact_checking: 'Sedang menghubungi pemandu',
        contact_mosque_updated: 'Pasukan masjid dimaklumkan', contact_safe: 'Ditanda selamat',
        contact_assistance_required: 'Perlu bantuan', coordinator_acknowledged: 'Pasukan masjid menerima',
        coordinator_verified: 'Disahkan', volunteer_assigned: 'Sukarelawan dihantar', resolved: 'Kes ditutup',
        task_on_way: 'Sukarelawan dalam perjalanan', task_arrived: 'Sukarelawan sudah sampai', task_reported: 'Laporan sukarelawan',
      },
    },
  };

  function t(k) { return T[lang][k] ?? k; }
  function tl(k) { return T[lang].tl[k] ?? k; }
  function setLang(l) { lang = l; localStorage.setItem('sanad.lang', l); listeners.forEach(f => f()); }
  function onLang(f) { listeners.push(f); }
  function getLang() { return lang; }

  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function myt(ms) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(ms));
  }

  function age(s) {
    if (s == null) return '—';
    return s < 120 ? `${s} ${t('sec')} ${t('ago')}` : `${Math.round(s / 60)} ${t('min')} ${t('ago')}`;
  }

  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  }

  // Leaflet street map with the last fix and its accuracy circle. Maps are kept per incident.
  const maps = {};
  function drawMap(el, id, fix) {
    if (!window.L || !fix) return;
    let m = maps[id];
    if (!m || m.el !== el) {
      if (m) m.map.remove();
      const map = L.map(el, { zoomControl: true, attributionControl: true });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      m = maps[id] = { el, map, marker: L.marker([fix.lat, fix.lng]).addTo(map), circle: L.circle([fix.lat, fix.lng], { radius: fix.accuracy_m || 0, color: '#C8382F', weight: 1 }).addTo(map) };
      map.setView([fix.lat, fix.lng], 16);
    } else {
      m.marker.setLatLng([fix.lat, fix.lng]);
      m.circle.setLatLng([fix.lat, fix.lng]).setRadius(fix.accuracy_m || 0);
    }
  }

  // Readable address: the server's address if it has one, else a reverse lookup (cached).
  const addrCache = {};
  async function address(fix) {
    if (!fix) return null;
    if (fix.address) return fix.address;
    const k = fix.lat.toFixed(4) + ',' + fix.lng.toFixed(4);
    if (k in addrCache) return addrCache[k];
    addrCache[k] = null;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=${fix.lat}&lon=${fix.lng}`);
      const j = await r.json();
      addrCache[k] = j.display_name || null;
    } catch { /* keep coordinates only */ }
    return addrCache[k];
  }

  function locationBlock(inc, opts = {}) {
    const f = inc.last_fix;
    if (!f) return `<p class="note">${t('no_fix')}</p>`;
    const coords = `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`;
    return `
      <div class="map" id="map-${esc(inc.id)}"></div>
      <div class="maplabel">${t('last_spot')}</div>
      <dl class="facts">
        <dt>${t('address')}</dt><dd class="addr" data-id="${esc(inc.id)}">…</dd>
        <dt>${t('coords')}</dt><dd>${coords}</dd>
        <dt>${t('accuracy')}</dt><dd>${f.accuracy_m != null ? '±' + Math.round(f.accuracy_m) + ' m' : '—'}</dd>
        <dt>${t('age')}</dt><dd class="age" data-cap="${f.captured_at || ''}">${age(f.age_s)}</dd>
      </dl>
      <div class="row">
        ${opts.directions === false ? '' : `<button class="pill" onclick="window.open('https://www.google.com/maps/dir/?api=1&destination=${f.lat},${f.lng}','_blank')">${t('directions')}</button>`}
        <button class="pill" onclick="SANAD.copy(this,'${coords}')">${t('copy')}</button>
      </div>`;
  }

  function afterRender(inc) {
    const f = inc.last_fix;
    if (!f) return;
    const el = document.getElementById('map-' + inc.id);
    if (el) drawMap(el, inc.id, f);
    address(f).then(a => {
      document.querySelectorAll(`.addr[data-id="${CSS.escape(inc.id)}"]`).forEach(d => { d.textContent = a || '—'; });
    });
  }

  function copy(btn, text) {
    navigator.clipboard?.writeText(text);
    const old = btn.textContent; btn.textContent = t('copied'); setTimeout(() => { btn.textContent = old; }, 1200);
  }

  function timeline(items) {
    return `<ul class="timeline">${items.slice().reverse().map(e =>
      `<li><time>${myt(e.at)}</time><span>${esc(tl(e.action))}${e.detail ? ': ' + esc(e.detail) : ''} <span class="note">· ${esc(e.actor)}</span></span></li>`).join('')}</ul>`;
  }

  function header(titleKey, simulated) {
    document.querySelector('header h1').textContent = 'SANAD · ' + t(titleKey);
    document.querySelector('.sim').style.display = simulated ? '' : 'none';
    document.querySelector('.sim').textContent = t('simulated');
    document.querySelectorAll('.lang button').forEach(b => b.classList.toggle('on', b.dataset.l === lang));
  }


  // Refresh "age" fields without re-rendering (keeps typed input).
  function tickAges(serverNow) {
    document.querySelectorAll('.age[data-cap]').forEach(el => {
      const cap = Number(el.dataset.cap);
      el.textContent = cap ? age(Math.max(0, Math.round((serverNow - cap) / 1000))) : '—';
    });
  }

  // Polls a list endpoint; calls render only when the data or the language changed.
  function poll(path, render, every = 2000) {
    let sig = '';
    let last = null;
    const run = async () => {
      try {
        const data = await api(path);
        last = data;
        const s = SANAD.getLang() + '|' + data.simulated + '|' + data.incidents.map(i => i.id + ':' + i.updated_at).join(',');
        if (s !== sig) { sig = s; render(data); }
        tickAges(data.now);
      } catch (e) { console.warn(e); }
    };
    onLang(() => { sig = ''; if (last) { sig = ''; run(); } });
    run();
    setInterval(run, every);
    return { refresh: () => { sig = ''; run(); } };
  }

  return { poll, tickAges, t, tl, setLang, onLang, getLang, esc, myt, age, api, locationBlock, afterRender, copy, timeline, header };
})();
