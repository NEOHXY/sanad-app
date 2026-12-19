// T15 page: Zakat goes to the state body's own site; Sadaqah goes to programs.
// One language at a time, with an EN / BM switch.
(() => {
  const T = {
    en: {
      title: 'Zakat & Sadaqah',
      never: 'Sanad never holds Zakat money. You pay on the state zakat body\'s own site.',
      zakat: 'Zakat', body: 'State zakat body', pay: 'Pay Zakat', asnaf: 'Apply as asnaf',
      asnaf_note: 'Affected by a crash or flood? Apply on the body\'s own site. They decide.',
      demo_body: 'Demo body. Opens a stand-in page, not a real site.',
      checked: 'Links checked', no_body: 'No zakat body yet.',
      estimate: 'Quick estimate', savings: 'Savings (RM)', held: 'Held for a full year (haul)',
      nisab: 'Nisab (RM)', nisab_from: 'From {body}', nisab_demo: 'Demo value, not a real nisab',
      nisab_need: 'Type the nisab shown on {body}\'s site.', open_site: 'Open site',
      estimate_note: 'Savings only, at 2.5%. A guide, not a ruling. The body\'s own calculator is final.',
      due: 'Estimated Zakat', below: 'Below the nisab. No Zakat due on these savings.',
      no_haul: 'Not held for a full year yet. No Zakat due now.', need: 'Add the nisab to see an estimate.',
      bad: 'Check the amounts.', pay_on: 'Pay on {body}',
      sadaqah: 'Sadaqah for flood families',
      sadaqah_note: 'General giving through programs. This is Sadaqah, not Zakat.',
      give: 'Give', share: 'Share', share_members: 'Share with members', copied: 'Link copied',
      raised: 'RM {raised} of RM {goal}', simulated: 'Simulated', verified_ngo: 'Verified NGO',
      mosque_group: 'Mosque group', community_group: 'Community group', none: 'No programs yet.',
      stub: 'Demo programs until giving is live.',
    },
    bm: {
      title: 'Zakat & Sedekah',
      never: 'Sanad tidak pernah memegang wang Zakat. Anda bayar di laman rasmi badan zakat negeri.',
      zakat: 'Zakat', body: 'Badan zakat negeri', pay: 'Bayar Zakat', asnaf: 'Mohon sebagai asnaf',
      asnaf_note: 'Terjejas akibat kemalangan atau banjir? Mohon di laman badan itu sendiri. Mereka yang memutuskan.',
      demo_body: 'Badan demo. Membuka halaman ganti, bukan laman sebenar.',
      checked: 'Pautan disemak', no_body: 'Belum ada badan zakat.',
      estimate: 'Anggaran pantas', savings: 'Simpanan (RM)', held: 'Disimpan cukup setahun (haul)',
      nisab: 'Nisab (RM)', nisab_from: 'Daripada {body}', nisab_demo: 'Nilai demo, bukan nisab sebenar',
      nisab_need: 'Taip nisab yang tertera di laman {body}.', open_site: 'Buka laman',
      estimate_note: 'Simpanan sahaja, pada 2.5%. Panduan, bukan fatwa. Kalkulator badan itu yang muktamad.',
      due: 'Anggaran Zakat', below: 'Di bawah nisab. Tiada Zakat atas simpanan ini.',
      no_haul: 'Belum cukup setahun. Tiada Zakat buat masa ini.', need: 'Masukkan nisab untuk melihat anggaran.',
      bad: 'Semak jumlah.', pay_on: 'Bayar di {body}',
      sadaqah: 'Sedekah untuk keluarga banjir',
      sadaqah_note: 'Sumbangan umum melalui program. Ini Sedekah, bukan Zakat.',
      give: 'Beri', share: 'Kongsi', share_members: 'Kongsi dengan ahli', copied: 'Pautan disalin',
      raised: 'RM {raised} daripada RM {goal}', simulated: 'Simulasi', verified_ngo: 'NGO disahkan',
      mosque_group: 'Kumpulan masjid', community_group: 'Kumpulan komuniti', none: 'Belum ada program.',
      stub: 'Program demo sehingga sumbangan dibuka.',
    },
  };
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const params = new URLSearchParams(location.search);
  const asGroup = params.get('group'); // a mosque group sharing with its members
  const $ = id => document.getElementById(id);
  const t = (k, vars = {}) => (T[lang][k] || T.en[k] || k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rm = n => Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let bodies = [];
  let programs = { programs: [], from_stub: false };
  let nisabTyped = false;

  const current = () => bodies.find(b => b.id === $('body').value) || null;

  function setLink(a, url) {
    if (url) { a.href = url; a.removeAttribute('aria-disabled'); } else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
  }

  function renderStatic() {
    document.documentElement.lang = lang === 'bm' ? 'ms' : 'en';
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll('.lang button').forEach(b => b.classList.toggle('on', b.dataset.l === lang));
  }

  function renderBody() {
    const b = current();
    setLink($('pay'), b && b.links.pay);
    setLink($('asnaf'), b && b.links.asnaf);
    $('body-note').innerHTML = !b ? esc(t('no_body'))
      : b.demo ? `<span class="tag">${esc(t('demo_body'))}</span>`
      : `<span class="tag verified">${esc(t('checked'))} ${esc(b.checked_on)}</span>`;
    if (!nisabTyped) $('nisab').value = b && b.nisab ? b.nisab.amount_rm : '';
    renderNisabNote();
  }

  function renderNisabNote() {
    const b = current();
    const name = b ? b.name : '';
    const site = b ? (b.links.calculator || b.links.home) : null;
    const link = site ? ` <a href="${esc(site)}" target="_blank" rel="noopener noreferrer">${esc(t('open_site'))}</a>` : '';
    if (b && b.nisab && !nisabTyped) {
      $('nisab-note').innerHTML = esc(b.demo ? t('nisab_demo') : t('nisab_from', { body: name })) + link;
    } else {
      $('nisab-note').innerHTML = esc(t('nisab_need', { body: name })) + link;
    }
  }

  async function renderEstimate() {
    const savings = $('savings').value.trim();
    const box = $('result');
    if (!savings) { box.hidden = true; return; }
    const q = new URLSearchParams({ savings, held: $('held').checked ? 'yes' : 'no' });
    const b = current();
    if (b) q.set('body', b.id);
    if (nisabTyped && $('nisab').value.trim()) q.set('nisab', $('nisab').value.trim());
    const r = await fetch('/api/zakat/estimate?' + q).then(x => x.json()).catch(() => ({ status: 'invalid' }));
    box.hidden = false;
    if (r.status === 'due') {
      const pay = r.body && r.body.pay ? `<div class="row"><a class="pill primary" href="${esc(r.body.pay)}" target="_blank" rel="noopener noreferrer">${esc(t('pay_on', { body: r.body.name }))}</a></div>` : '';
      box.innerHTML = `${esc(t('due'))}<br><b>RM ${rm(r.amount_rm)}</b>${pay}`;
    } else {
      box.textContent = t({ below_nisab: 'below', no_haul: 'no_haul', need_nisab: 'need' }[r.status] || 'bad');
    }
  }

  function renderPrograms() {
    const list = programs.programs || [];
    const head = programs.from_stub ? `<p class="note"><span class="tag">${esc(t('stub'))}</span></p>` : '';
    if (!list.length) { $('programs').innerHTML = head + `<p class="note">${esc(t('none'))}</p>`; return; }
    $('programs').innerHTML = head + list.map(p => {
      const pct = p.goal_rm ? Math.min(100, Math.round((p.raised_rm || 0) / p.goal_rm * 100)) : null;
      const progress = pct === null ? '' : `<div class="bar"><span style="width:${pct}%"></span></div><div class="note">${esc(t('raised', { raised: rm(p.raised_rm || 0), goal: rm(p.goal_rm) }))}</div>`;
      const typeTag = `<span class="tag ${p.organiser_type === 'verified_ngo' ? 'verified' : ''}">${esc(t(p.organiser_type))}</span>`;
      const sim = p.simulated ? `<span class="tag purple">${esc(t('simulated'))}</span>` : '';
      return `<div class="prog">${typeTag}${sim}<h3>${esc(p.title)}</h3><div class="note">${esc(p.organiser)}</div>${progress}
        <div class="row"><a class="pill primary" href="${esc(p.link)}">${esc(t('give'))}</a>
        <button class="pill" data-share="${esc(p.id)}">${esc(t(asGroup ? 'share_members' : 'share'))}</button></div></div>`;
    }).join('');
  }

  async function share(id, btn) {
    const p = (programs.programs || []).find(x => x.id === id);
    if (!p) return;
    const url = new URL(p.link, location.origin).href;
    const text = asGroup ? `${p.title} · ${asGroup}` : p.title;
    if (navigator.share) { try { await navigator.share({ title: p.title, text, url }); return; } catch { /* fall back to copy */ } }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); btn.textContent = t('copied'); } catch { /* nothing to do */ }
  }

  function renderAll() { renderStatic(); renderBody(); renderPrograms(); renderEstimate(); }

  document.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => {
    lang = b.dataset.l; localStorage.setItem('sanad.lang', lang); renderAll();
  }));
  $('body').addEventListener('change', () => { nisabTyped = false; renderBody(); renderEstimate(); });
  $('savings').addEventListener('input', renderEstimate);
  $('held').addEventListener('change', renderEstimate);
  $('nisab').addEventListener('input', () => { nisabTyped = true; renderNisabNote(); renderEstimate(); });
  $('programs').addEventListener('click', e => { const b = e.target.closest('[data-share]'); if (b) share(b.dataset.share, b); });

  Promise.all([
    fetch('/api/zakat/bodies').then(r => r.json()),
    fetch('/api/zakat/sadaqah').then(r => r.json()).catch(() => ({ programs: [] })),
  ]).then(([b, p]) => {
    bodies = b.bodies || [];
    programs = p;
    $('body').innerHTML = bodies.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
    renderAll();
  });
})();
