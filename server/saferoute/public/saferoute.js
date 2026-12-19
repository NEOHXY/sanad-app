// T21 web view. One language at a time, with an EN / BM switch.
(() => {
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const T = {
    en: {
      title: 'Safe routes', demo: 'Demo data', acting: 'Acting as', public: 'Public (not signed in)', anyone: 'a member of the public',
      tap_here: 'Tap map: my place', tap_report: 'Tap map: report flood',
      route: 'Route to a relief centre', tap_first: 'Tap the map to set your place.',
      to: 'Go to', length: 'Street distance', shortest: 'shortest street path', avoids: 'Goes around',
      on_route: 'Reported on this route, not confirmed', in_hazard: 'You may be inside a risk area. Move to higher ground if it is safe, and call 999 in an emergency.',
      no_route: 'No route found that avoids confirmed hazards. Stay where you are safe, follow the authorities, and call 999 in an emergency.',
      no_open: 'No open relief centre right now. Follow the authorities.',
      centres: 'Relief centres', hazards: 'Risk areas', none: 'None now.',
      open: 'Open', full: 'Full', closed: 'Closed', confirmed: 'Confirmed', reported: 'Reported',
      confirm: 'Confirm', clear: 'Clear', route_here: 'Route here', official: 'Official list',
      by: 'by', source: 'Source', checked: 'checked', updated: 'Updated', as_of: 'Data as of', m: 'm', ago: 'ago', min: 'min',
      kinds: { flood_zone: 'Flood zone', closed_road: 'Road closed', landslide: 'Landslide', other: 'Hazard' },
      legend_c: 'Confirmed hazard', legend_r: 'Reported, not confirmed', legend_o: 'Open centre', legend_f: 'Full or closed', legend_route: 'Route',
      foot: 'Fictional town and demo data. Your place is used for the route only and is not stored. The route does not know water depth or anything not reported.',
      reported_ok: 'Thanks. It shows as "Reported" until a verified organisation confirms it.',
    },
    bm: {
      title: 'Laluan selamat', demo: 'Data demo', acting: 'Bertindak sebagai', public: 'Orang awam (belum log masuk)', anyone: 'orang awam',
      tap_here: 'Ketik peta: lokasi saya', tap_report: 'Ketik peta: lapor banjir',
      route: 'Laluan ke pusat pemindahan', tap_first: 'Ketik peta untuk tetapkan lokasi anda.',
      to: 'Ke', length: 'Jarak jalan', shortest: 'laluan jalan terpendek', avoids: 'Mengelak',
      on_route: 'Dilaporkan di laluan ini, belum disahkan', in_hazard: 'Anda mungkin dalam kawasan berisiko. Pergi ke tempat tinggi jika selamat, dan hubungi 999 jika kecemasan.',
      no_route: 'Tiada laluan yang mengelak bahaya yang disahkan. Kekal di tempat yang selamat, ikut arahan pihak berkuasa, dan hubungi 999 jika kecemasan.',
      no_open: 'Tiada pusat pemindahan dibuka sekarang. Ikut arahan pihak berkuasa.',
      centres: 'Pusat pemindahan', hazards: 'Kawasan berisiko', none: 'Tiada buat masa ini.',
      open: 'Dibuka', full: 'Penuh', closed: 'Ditutup', confirmed: 'Disahkan', reported: 'Dilaporkan',
      confirm: 'Sahkan', clear: 'Selesai', route_here: 'Laluan ke sini', official: 'Senarai rasmi',
      by: 'oleh', source: 'Sumber', checked: 'disemak', updated: 'Dikemas kini', as_of: 'Data setakat', m: 'm', ago: 'lalu', min: 'min',
      kinds: { flood_zone: 'Zon banjir', closed_road: 'Jalan ditutup', landslide: 'Tanah runtuh', other: 'Bahaya' },
      legend_c: 'Bahaya disahkan', legend_r: 'Dilaporkan, belum disahkan', legend_o: 'Pusat dibuka', legend_f: 'Penuh atau ditutup', legend_route: 'Laluan',
      foot: 'Bandar rekaan dan data demo. Lokasi anda hanya digunakan untuk laluan dan tidak disimpan. Laluan tidak tahu paras air atau apa-apa yang tidak dilaporkan.',
      reported_ok: 'Terima kasih. Ia dipapar "Dilaporkan" sehingga organisasi yang disahkan mengesahkannya.',
    },
  };
  const t = k => T[lang][k] ?? k;
  const kind = k => T[lang].kinds[k] || k;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);
  const svgNS = 'http://www.w3.org/2000/svg';

  let map = null, orgs = [], org = localStorage.getItem('sanad.org') || '';
  let start = null, to = '', routeRes = null, mode = 'here', msg = '';

  async function api(p, body) {
    const r = await fetch(p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  }
  const ago = ms => `${Math.max(0, Math.round((map.now - ms) / 60000))} ${t('min')} ${t('ago')}`;
  const time = ms => new Date(ms).toLocaleTimeString(lang === 'bm' ? 'ms-MY' : 'en-MY', { hour: '2-digit', minute: '2-digit' });
  const myOrg = () => orgs.find(o => o.name === org);

  async function load() {
    try {
      map = await api('/api/saferoute/map');
      if (start) routeRes = await api(`/api/saferoute/route?x=${start.x}&y=${start.y}&to=${encodeURIComponent(to)}`);
      $('err').textContent = '';
    } catch (e) { $('err').textContent = e.message; }
    draw();
  }

  function drawMap() {
    const svg = $('map');
    const byId = Object.fromEntries(map.town.nodes.map(n => [n.id, n]));
    let h = '';
    for (const a of map.town.areas) h += `<text x="${a.x}" y="${a.y}" font-size="26" fill="#aaa" text-anchor="middle">${esc(a.name)}</text>`;
    for (const [a, b] of map.town.edges) h += `<line x1="${byId[a].x}" y1="${byId[a].y}" x2="${byId[b].x}" y2="${byId[b].y}" stroke="#cfcfcf" stroke-width="14" stroke-linecap="round"/>`;
    for (const z of map.hazards) {
      const c = z.status === 'confirmed' ? '#C8382F' : '#B26A00';
      const dash = z.status === 'reported' ? 'stroke-dasharray="12 8"' : '';
      if (z.shape === 'circle') h += `<circle cx="${z.x}" cy="${z.y}" r="${z.r}" fill="${c}" fill-opacity=".18" stroke="${c}" stroke-width="4" ${dash}/>`;
      else {
        const p = byId[z.a], q = byId[z.b], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        h += `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${c}" stroke-width="14" ${dash}/>` +
          `<path d="M${mx - 16} ${my - 16}L${mx + 16} ${my + 16}M${mx + 16} ${my - 16}L${mx - 16} ${my + 16}" stroke="#fff" stroke-width="6"/>`;
      }
    }
    const r = routeRes?.route;
    if (r) h += `<polyline points="${r.points.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#116E64" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (const c of map.centres) {
      const col = c.status === 'open' ? '#116E64' : '#9a9a9a';
      h += `<rect x="${c.x - 22}" y="${c.y - 22}" width="44" height="44" rx="10" fill="${col}"/>` +
        `<path d="M${c.x - 10} ${c.y}h20M${c.x} ${c.y - 10}v20" stroke="#fff" stroke-width="6"/>` +
        `<text x="${c.x}" y="${c.y + 50}" font-size="22" text-anchor="${c.x < 150 ? 'start' : c.x > map.town.width - 150 ? 'end' : 'middle'}" fill="#333">${esc(c.name.replace(' (demo)', ''))}</text>`;
    }
    if (start) h += `<circle cx="${start.x}" cy="${start.y}" r="16" fill="#1A1A1E" stroke="#fff" stroke-width="5"/>`;
    svg.innerHTML = h;
  }

  function source(s) {
    if (!s) return '';
    return `${t('source')}: ${s.kind === 'official' ? `<span class="tag official">${t('official')}</span>` : ''}${esc(s.name)}${s.checked_at ? ` · ${t('checked')} ${time(s.checked_at)}` : ''}`;
  }

  function drawResult() {
    if (!start) { $('result').innerHTML = `<p class="note">${t('tap_first')}</p>`; return; }
    if (!routeRes) { $('result').innerHTML = ''; return; }
    const hz = Object.fromEntries(map.hazards.map(z => [z.id, z]));
    const name = id => kind(hz[id]?.kind) + (hz[id]?.status ? ` (${t(hz[id].status).toLowerCase()})` : '');
    let h = '';
    if (routeRes.start.in_hazard.length) h += `<p class="warn">${t('in_hazard')}</p>`;
    const r = routeRes.route;
    if (!r) {
      h += `<p class="warn">${routeRes.reason === 'no_open_centre' ? t('no_open') : t('no_route')}</p>`;
    } else {
      const c = map.centres.find(x => x.id === r.centre_id);
      h += `<div class="note">${t('to')}</div><div class="big">${esc(c.name)}</div>
        <div><span class="tag ${c.status}">${t(c.status)}</span></div>
        <p>${t('length')}: <b>${r.length_m} ${t('m')}</b>${r.length_m > r.shortest_m ? ` <span class="note">(${t('shortest')}: ${r.shortest_m} ${t('m')})</span>` : ''}</p>`;
      if (r.avoided.length) h += `<p>${t('avoids')}: ${r.avoided.map(id => `<span class="tag confirmed">${esc(name(id))}</span>`).join('')}</p>`;
      if (r.reported_on_route.length) h += `<p class="warn">${t('on_route')}: ${r.reported_on_route.map(id => esc(kind(hz[id]?.kind))).join(', ')}</p>`;
    }
    if (routeRes.data_as_of) h += `<p class="note">${t('as_of')} ${time(routeRes.data_as_of)} (${ago(routeRes.data_as_of)})</p>`;
    $('result').innerHTML = h;
  }

  function drawLists() {
    const o = myOrg();
    $('centres').innerHTML = map.centres.length ? map.centres.map(c => `<div class="line">
      <b>${esc(c.name)}</b> <span class="tag ${c.status}">${t(c.status)}</span>
      <div class="note">${esc(c.area)} · ${source(c.source)} · ${t('updated')} ${ago(c.updated_at)}</div>
      <div class="row">${start ? `<button class="pill" data-to="${esc(c.id)}">${t('route_here')}</button>` : ''}
      ${o?.verified ? `<select class="st" data-centre="${esc(c.id)}">${['open', 'full', 'closed'].map(s => `<option value="${s}" ${s === c.status ? 'selected' : ''}>${t(s)}</option>`).join('')}</select>` : ''}</div>
    </div>`).join('') : `<p class="note">${t('none')}</p>`;

    $('hazards').innerHTML = map.hazards.length ? map.hazards.map(z => `<div class="line">
      <b>${esc(kind(z.kind))}</b> <span class="tag ${z.status}">${t(z.status)}</span>
      <div class="note">${z.note ? esc(z.note) + ' · ' : ''}${t('by')} ${esc((z.confirmed_by || z.reported_by) === 'Public' ? t('anyone') : (z.confirmed_by || z.reported_by))}${z.source ? ' · ' + source(z.source) : ''} · ${ago(z.updated_at)}</div>
      ${o?.verified ? `<div class="row">${z.status === 'reported' ? `<button class="pill danger" data-confirm="${esc(z.id)}">${t('confirm')}</button>` : ''}<button class="pill" data-clear="${esc(z.id)}">${t('clear')}</button></div>` : ''}
    </div>`).join('') : `<p class="note">${t('none')}</p>`;
    if (msg) $('hazards').innerHTML += `<p class="note">${esc(msg)}</p>`;
  }

  function draw() {
    document.documentElement.lang = lang === 'bm' ? 'ms' : 'en';
    $('title').textContent = t('title');
    $('demo').textContent = t('demo');
    $('acting').textContent = t('acting');
    $('lang').innerHTML = ['en', 'bm'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('');
    $('mode').innerHTML = [['here', 'tap_here'], ['report', 'tap_report']].map(([m, k]) => `<button data-mode="${m}" class="${m === mode ? 'on' : ''}">${t(k)}</button>`).join('');
    $('h-route').textContent = t('route');
    $('h-centres').textContent = t('centres');
    $('h-hazards').textContent = t('hazards');
    $('foot').textContent = t('foot');
    $('org').innerHTML = `<option value="">${t('public')}</option>` + orgs.map(o => `<option ${o.name === org ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
    $('legend').innerHTML = [['#C8382F', 'legend_c'], ['#B26A00', 'legend_r'], ['#116E64', 'legend_o'], ['#9a9a9a', 'legend_f']]
      .map(([c, k]) => `<span><i style="background:${c}"></i>${t(k)}</span>`).join('');
    if (!map) return;
    $('advice').textContent = map.advice[lang];
    drawMap(); drawResult(); drawLists();
  }

  $('map').addEventListener('click', async e => {
    if (!map) return;
    const pt = $('map').createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform($('map').getScreenCTM().inverse());
    const x = Math.round(Math.min(map.town.width, Math.max(0, p.x))), y = Math.round(Math.min(map.town.height, Math.max(0, p.y)));
    if (mode === 'here') { start = { x, y }; to = ''; load(); return; }
    try {
      await api('/api/saferoute/hazards', { org: org || undefined, kind: 'flood_zone', shape: 'circle', x, y, r: 80 });
      msg = t('reported_ok'); mode = 'here';
    } catch (err) { $('err').textContent = err.message; }
    load();
  });

  document.addEventListener('click', async e => {
    const d = e.target.dataset;
    if (d.l) { lang = d.l; localStorage.setItem('sanad.lang', lang); draw(); return; }
    if (d.mode) { mode = d.mode; draw(); return; }
    if (d.to) { to = d.to; load(); return; }
    if (!d.confirm && !d.clear) return;
    e.target.disabled = true;
    try {
      await api(`/api/saferoute/hazards/${d.confirm || d.clear}/${d.confirm ? 'confirm' : 'clear'}`, { org });
      msg = '';
    } catch (err) { $('err').textContent = err.message; }
    load();
  });

  document.addEventListener('change', async e => {
    if (e.target.id === 'org') { org = e.target.value; localStorage.setItem('sanad.org', org); draw(); return; }
    const id = e.target.dataset.centre;
    if (!id) return;
    try { await api(`/api/saferoute/centres/${id}/status`, { org, status: e.target.value }); } catch (err) { $('err').textContent = err.message; }
    load();
  });

  (async () => {
    ({ orgs } = await api('/api/saferoute/orgs'));
    if (org && !orgs.some(o => o.name === org)) org = '';
    await load();
    setInterval(load, 5000);
  })();
})();
