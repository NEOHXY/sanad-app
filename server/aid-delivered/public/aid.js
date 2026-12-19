// T13 shared helpers. One language at a time, EN / BM switch.
const AID = (() => {
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const listeners = [];
  const T = {
    en: {
      ngo_title: 'Aid cases', person_title: 'Your aid', simulated: 'Simulated time',
      waiting: 'Waiting for help', waiting_for: 'No help for', none_waiting: 'No area is waiting.',
      cases: 'cases', case1: 'case', all: 'All', open_only: 'Open',
      st_open: 'Needs help', st_allocated: 'Help on the way', st_delivered: 'Delivered, waiting for the person',
      st_not_received: 'Nothing came', st_received: 'Received', st_closed: 'Closed by NGO',
      household: 'Household', items: 'Items', helper: 'Helper', ngo: 'NGO', code: 'Receipt code',
      mark_delivered: 'Delivered', close: 'Close case', reason: 'Why are you closing it?', your_name: 'Your name',
      send_again: 'Send help again', demo_add: 'Add demo case', demo_alloc: 'Allocate (demo)',
      p_wait: 'Your request is in. We will show you here when help is sent.',
      p_way: 'Help is on the way.', p_delivered: 'The helper says they handed it over. Did you get it?',
      p_check: 'Check this code with the helper', received: 'Received', nothing: 'Nothing came',
      p_nothing_sent: 'We told the NGO. Your case stays open.', p_done: 'Thank you. This case is closed.',
      p_closed: 'The NGO closed this case', not_found: 'Case not found.', timeline: 'Timeline',
      wait_note: 'Area totals only. No names.', ago: 'ago', h: 'h', m: 'min',
      demo: 'Demo cases. Names are made up.',
      tl: { case_opened: 'Case opened', allocated: 'Help allocated', delivered: 'Marked delivered',
            received: 'Received', not_received: 'Nothing came', closed_by_ngo: 'Closed by NGO' },
    },
    bm: {
      ngo_title: 'Kes bantuan', person_title: 'Bantuan anda', simulated: 'Masa simulasi',
      waiting: 'Menunggu bantuan', waiting_for: 'Tiada bantuan selama', none_waiting: 'Tiada kawasan menunggu.',
      cases: 'kes', case1: 'kes', all: 'Semua', open_only: 'Dibuka',
      st_open: 'Perlu bantuan', st_allocated: 'Bantuan dalam perjalanan', st_delivered: 'Dihantar, menunggu penerima',
      st_not_received: 'Tiada yang sampai', st_received: 'Diterima', st_closed: 'Ditutup oleh NGO',
      household: 'Isi rumah', items: 'Barang', helper: 'Pembantu', ngo: 'NGO', code: 'Kod resit',
      mark_delivered: 'Dihantar', close: 'Tutup kes', reason: 'Kenapa kes ini ditutup?', your_name: 'Nama anda',
      send_again: 'Hantar bantuan semula', demo_add: 'Tambah kes demo', demo_alloc: 'Agihkan (demo)',
      p_wait: 'Permohonan anda diterima. Kami akan tunjuk di sini apabila bantuan dihantar.',
      p_way: 'Bantuan dalam perjalanan.', p_delivered: 'Pembantu kata barang sudah diserahkan. Adakah anda terima?',
      p_check: 'Semak kod ini dengan pembantu', received: 'Diterima', nothing: 'Tiada yang sampai',
      p_nothing_sent: 'Kami sudah maklumkan NGO. Kes anda kekal dibuka.', p_done: 'Terima kasih. Kes ini ditutup.',
      p_closed: 'NGO menutup kes ini', not_found: 'Kes tidak dijumpai.', timeline: 'Garis masa',
      wait_note: 'Jumlah kawasan sahaja. Tiada nama.', ago: 'lalu', h: 'j', m: 'min',
      demo: 'Kes demo. Nama rekaan.',
      tl: { case_opened: 'Kes dibuka', allocated: 'Bantuan diagihkan', delivered: 'Ditanda dihantar',
            received: 'Diterima', not_received: 'Tiada yang sampai', closed_by_ngo: 'Ditutup oleh NGO' },
    },
  };
  const t = (k) => T[lang][k] ?? k;
  const tl = (k) => T[lang].tl[k] ?? k;
  function setLang(l) { lang = l; localStorage.setItem('sanad.lang', l); listeners.forEach(f => f()); }
  const onLang = (f) => listeners.push(f);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myt = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
  function dur(s) {
    if (s == null) return '—';
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return h ? `${h} ${t('h')} ${m} ${t('m')}` : `${m} ${t('m')}`;
  }
  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  }
  function timeline(items) {
    return `<ul class="timeline">${items.slice().reverse().map(e =>
      `<li><time>${myt(e.at)}</time><span>${esc(tl(e.action))}${e.detail ? ': ' + esc(e.detail) : ''} <span class="note">· ${esc(e.actor)}</span></span></li>`).join('')}</ul>`;
  }
  function header(key, simulated) {
    document.querySelector('header h1').textContent = 'SANAD · ' + t(key);
    const sim = document.querySelector('.sim');
    sim.style.display = simulated ? '' : 'none';
    sim.textContent = t('simulated');
    document.querySelectorAll('.lang button').forEach(b => b.classList.toggle('on', b.dataset.l === lang));
  }
  const tag = (st) => `<span class="tag st-${st}">${t('st_' + st)}</span>`;
  return { t, tl, setLang, onLang, esc, myt, dur, api, timeline, header, tag };
})();
