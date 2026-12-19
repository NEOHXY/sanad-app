// One language at a time, with an EN / BM switch.
const SANAD = (() => {
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const listeners = [];
  const T = {
    en: {
      allocate: 'Allocate', give: 'Give', acting: 'Acting as', stock: 'Relief-centre stock', centre: 'Centre',
      plan: 'Suggested plan', plan_note: 'A suggestion from clear rules. You decide each line.',
      needs: 'Needs from check-ins', no_needs: 'No open needs.', shortages: 'Shortages', no_short: 'No shortages.',
      high: 'Urgent', medium: 'Medium', low: 'Low', health: 'Health need', people: 'people', waiting: 'waiting',
      from: 'From', short: 'Short', allocate_btn: 'Allocate', taken: 'Taken by', met: 'Met',
      post: 'Post to donors', posted: 'Posted in Give', share: 'Share card', still: 'still needed', of: 'of',
      why_urgency: 'Urgency', why_health: 'health need', why_people: 'people', why_waiting: 'waiting',
      no_stock: 'No stock to give.', programs: 'Shortages from relief centres', no_programs: 'Nothing posted yet.',
      by: 'by', area: 'Area', items: { food_pack: 'Food pack', water: 'Drinking water', blanket: 'Blanket', hygiene_kit: 'Hygiene kit' },
      h: 'h', m: 'min', demo: 'Demo data',
    },
    bm: {
      allocate: 'Agihan', give: 'Beri', acting: 'Bertindak sebagai', stock: 'Stok pusat bantuan', centre: 'Pusat',
      plan: 'Cadangan pelan', plan_note: 'Cadangan daripada peraturan yang jelas. Anda yang putuskan.',
      needs: 'Keperluan daripada daftar masuk', no_needs: 'Tiada keperluan terbuka.', shortages: 'Kekurangan', no_short: 'Tiada kekurangan.',
      high: 'Segera', medium: 'Sederhana', low: 'Rendah', health: 'Keperluan kesihatan', people: 'orang', waiting: 'menunggu',
      from: 'Dari', short: 'Kurang', allocate_btn: 'Agih', taken: 'Diambil oleh', met: 'Dipenuhi',
      post: 'Hantar kepada penderma', posted: 'Disiarkan di Beri', share: 'Kad kongsi', still: 'masih diperlukan', of: 'daripada',
      why_urgency: 'Tahap', why_health: 'keperluan kesihatan', why_people: 'orang', why_waiting: 'menunggu',
      no_stock: 'Tiada stok untuk diberi.', programs: 'Kekurangan di pusat bantuan', no_programs: 'Belum ada siaran.',
      by: 'oleh', area: 'Kawasan', items: { food_pack: 'Pek makanan', water: 'Air minuman', blanket: 'Selimut', hygiene_kit: 'Kit kebersihan' },
      h: 'j', m: 'min', demo: 'Data demo',
    },
  };
  const t = k => T[lang][k] ?? k;
  const item = k => T[lang].items[k] || k;
  const dur = s => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} ${t('h')} ${m} ${t('m')}` : `${m} ${t('m')}`; };
  function mountLang(el) {
    const draw = () => { el.innerHTML = ['en', 'bm'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join(''); };
    el.addEventListener('click', e => { const l = e.target.dataset.l; if (l) { lang = l; localStorage.setItem('sanad.lang', l); draw(); listeners.forEach(f => f()); } });
    draw();
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(p, body) {
    const r = await fetch(p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  }
  return { t, item, dur, esc, api, mountLang, onLang: f => listeners.push(f) };
})();
