// Shared helpers for the aid pages. One language at a time, EN / BM switch.
const AID = (() => {
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const listeners = [];
  const params = new URLSearchParams(location.search);
  let who = params.get('as') || '';

  const T = {
    en: {
      title_request: 'Request aid', title_review: 'Aid requests · NGO', never: 'Never share passwords or PINs.',
      category: 'What do you need?', cat_food: 'Food', cat_shelter: 'Shelter', cat_medical: 'Medical', cat_cash: 'Cash help', cat_cleanup: 'Clean-up', cat_other: 'Other',
      describe: 'Tell us more', speak: 'Speak', listening: 'Listening… tap to stop', voice_check: 'Check the words before you send.',
      no_voice: 'Voice is not available in this browser. Please type.',
      household: 'People in your home', area: 'Area (optional)', docs: 'Documents you can show (names only)', docs_hint: 'e.g. IC copy, utility bill',
      private: 'Private. Only verified NGOs see this.', send: 'Send request', sent: 'Sent',
      mine: 'My requests', none_mine: 'No requests yet.', none_review: 'No requests.',
      st_submitted: 'Submitted', st_in_review: 'In review', st_more_info: 'More info', st_approved: 'Approved', st_rejected: 'Not approved', st_delivered: 'Delivered',
      they_ask: 'The NGO asks', reply: 'Your answer', add_docs: 'Add documents (names only)', send_info: 'Send',
      decision: 'Note from the NGO', med: 'Medical referral', takaful: 'Takaful guidance', reviewed_by: 'Reviewed by', timeline: 'Timeline',
      household_n: 'People', voice_src: 'by voice', documents: 'Documents', from: 'From',
      start: 'Start review', checks: 'Checks', save: 'Save', saved: 'Saved',
      c_identity: 'ID checked', c_in_area: 'Lives in the affected area', c_need_matches: 'Need matches the documents', c_not_duplicate: 'Not a duplicate request',
      med_hint: 'Clinic or hospital to refer to', takaful_hint: 'What their Takaful or insurance may cover',
      ask_more: 'Ask for more info', ask_hint: 'What do you need from them?', approve: 'Approve', approve_hint: 'Note (optional)',
      reject: 'Do not approve', reject_hint: 'Reason (required)', delivered: 'Mark delivered',
      human: 'A person decides. The AI never decides who gets aid.', not_reviewer: 'Only a verified NGO can see aid requests.',
      sign_in: 'Pick a demo person at the top.', who: 'Demo person',
      tl: {
        submitted: 'Request sent', in_review: 'In review', more_info: 'More info asked', info_added: 'Info added',
        approved: 'Approved', rejected: 'Not approved', delivered: 'Delivered', medical_referral: 'Medical referral',
        takaful_guidance: 'Takaful guidance', checks_saved: 'Checks saved',
      },
    },
    bm: {
      title_request: 'Mohon bantuan', title_review: 'Permohonan bantuan · NGO', never: 'Jangan sesekali kongsi kata laluan atau PIN.',
      category: 'Apa yang anda perlukan?', cat_food: 'Makanan', cat_shelter: 'Tempat tinggal', cat_medical: 'Perubatan', cat_cash: 'Bantuan tunai', cat_cleanup: 'Pembersihan', cat_other: 'Lain-lain',
      describe: 'Ceritakan lagi', speak: 'Cakap', listening: 'Sedang mendengar… tekan untuk berhenti', voice_check: 'Semak perkataan sebelum hantar.',
      no_voice: 'Suara tidak tersedia dalam pelayar ini. Sila taip.',
      household: 'Bilangan orang di rumah', area: 'Kawasan (pilihan)', docs: 'Dokumen yang boleh ditunjuk (nama sahaja)', docs_hint: 'cth. salinan IC, bil utiliti',
      private: 'Sulit. Hanya NGO yang disahkan boleh lihat.', send: 'Hantar permohonan', sent: 'Dihantar',
      mine: 'Permohonan saya', none_mine: 'Belum ada permohonan.', none_review: 'Tiada permohonan.',
      st_submitted: 'Dihantar', st_in_review: 'Sedang disemak', st_more_info: 'Perlu maklumat', st_approved: 'Diluluskan', st_rejected: 'Tidak diluluskan', st_delivered: 'Diserahkan',
      they_ask: 'NGO bertanya', reply: 'Jawapan anda', add_docs: 'Tambah dokumen (nama sahaja)', send_info: 'Hantar',
      decision: 'Nota daripada NGO', med: 'Rujukan perubatan', takaful: 'Panduan Takaful', reviewed_by: 'Disemak oleh', timeline: 'Garis masa',
      household_n: 'Orang', voice_src: 'melalui suara', documents: 'Dokumen', from: 'Daripada',
      start: 'Mula semak', checks: 'Semakan', save: 'Simpan', saved: 'Disimpan',
      c_identity: 'IC disemak', c_in_area: 'Tinggal di kawasan terjejas', c_need_matches: 'Keperluan sepadan dengan dokumen', c_not_duplicate: 'Bukan permohonan pendua',
      med_hint: 'Klinik atau hospital untuk dirujuk', takaful_hint: 'Apa yang mungkin dilindungi Takaful atau insurans mereka',
      ask_more: 'Minta maklumat lanjut', ask_hint: 'Apa yang anda perlukan daripada mereka?', approve: 'Luluskan', approve_hint: 'Nota (pilihan)',
      reject: 'Tidak lulus', reject_hint: 'Sebab (wajib)', delivered: 'Tanda diserahkan',
      human: 'Manusia yang membuat keputusan. AI tidak menentukan siapa dapat bantuan.', not_reviewer: 'Hanya NGO yang disahkan boleh lihat permohonan bantuan.',
      sign_in: 'Pilih orang demo di atas.', who: 'Orang demo',
      tl: {
        submitted: 'Permohonan dihantar', in_review: 'Sedang disemak', more_info: 'Maklumat diminta', info_added: 'Maklumat ditambah',
        approved: 'Diluluskan', rejected: 'Tidak diluluskan', delivered: 'Diserahkan', medical_referral: 'Rujukan perubatan',
        takaful_guidance: 'Panduan Takaful', checks_saved: 'Semakan disimpan',
      },
    },
  };

  const t = k => T[lang][k] ?? k;
  const tl = k => T[lang].tl[k] ?? k;
  const getLang = () => lang;
  function setLang(l) { lang = l; localStorage.setItem('sanad.lang', l); listeners.forEach(f => f()); }
  function onLang(f) { listeners.push(f); }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myt = ms => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));

  async function api(method, url, body) {
    const res = await fetch(url, {
      method, headers: { 'content-type': 'application/json', ...(who ? { 'x-sanad-user': who } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || 'Error'); e.status = res.status; throw e; }
    return data;
  }

  // Header: title, demo person picker (stands in for T1 sign-in), EN / BM.
  async function header(titleKey, defaultWho) {
    if (!who) who = defaultWho;
    const h = document.querySelector('header');
    let users = [];
    try { users = (await api('GET', '/api/aid/demo/users')).users; } catch { /* real auth: no picker */ }
    function draw() {
      document.documentElement.lang = lang === 'bm' ? 'ms' : 'en';
      document.title = t(titleKey) + ' · SANAD';
      h.innerHTML = `<h1>${esc(t(titleKey))}</h1>` +
        (users.length ? `<select class="who" title="${esc(t('who'))}">${users.map(u => `<option value="${esc(u.id)}" ${u.id === who ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : '') +
        `<span class="lang"><button data-l="en" class="${lang === 'en' ? 'on' : ''}">EN</button> <button data-l="bm" class="${lang === 'bm' ? 'on' : ''}">BM</button></span>`;
      h.querySelectorAll('.lang button').forEach(b => b.onclick = () => setLang(b.dataset.l));
      const sel = h.querySelector('select.who');
      if (sel) sel.onchange = () => { who = sel.value; const u = new URL(location); u.searchParams.set('as', who); history.replaceState(null, '', u); listeners.forEach(f => f()); };
    }
    onLang(draw);
    draw();
  }

  function steps(status) {
    const order = ['submitted', 'in_review', 'more_info', 'approved', 'delivered'];
    if (status === 'rejected') return `<div class="box bad"><b>${esc(t('st_rejected'))}</b></div>`;
    // More info is a side step: once back in review or later, it counts as passed.
    const idx = order.indexOf(status);
    return `<div class="steps">${order.map((s, i) => `<div class="${i < idx || (i === idx) ? 'done' : ''} ${i === idx ? 'now' : ''}"><span></span>${esc(t('st_' + s))}</div>`).join('')}</div>`;
  }

  function timeline(list) {
    return `<h3>${esc(t('timeline'))}</h3><ul class="timeline">${list.map(x =>
      `<li><time>${esc(myt(x.at))}</time><span><b>${esc(tl(x.action))}</b> · ${esc(x.actor)}${x.detail ? ' · ' + esc(x.detail) : ''}</span></li>`).join('')}</ul>`;
  }

  const docsList = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

  return { t, tl, esc, myt, api, header, onLang, getLang, steps, timeline, docsList, who: () => who };
})();
