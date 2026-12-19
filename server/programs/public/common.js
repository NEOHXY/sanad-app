// Shared helpers for the T14 pages. One language at a time, with an EN / BM switch.
const SANAD = (() => {
  let lang = localStorage.getItem('sanad.lang') || 'en';
  const listeners = [];
  const T = {
    en: {
      programs: 'Programs', fundraising: 'Fundraising', volunteering: 'Volunteering', charity: 'Charity',
      raised: 'raised', of: 'of', goal: 'Goal', items: 'Items', still_needed: 'still needed', needed: 'needed',
      give: 'Give', give_items: 'Give items', cash: 'Cash', cash_hint: "Give the item itself. Pick Cash only if you don't have it.",
      amount: 'Amount (RM)', your_name: 'Your name (optional)', pledge: 'Pledge', join: 'Join', joined: 'You joined',
      people: 'people', place: 'Place', when: 'When', theme: 'Theme', organiser: 'Organiser', for_what: 'What it is for',
      verified: 'Verified NGO', community: 'Community group', simulated: 'Simulated payment. No real money moves.',
      sim_receipt: 'Simulated record', receipt: 'Receipt', pledge_id: 'Pledge ID',
      st_pledged: 'Pledged', st_received: 'Received and verified at drop-off', st_given: 'Given to a family',
      show_qr: 'Show this at the drop-off point.', open_receipt: 'Open receipt', all_full: 'Fully pledged. Thank you.',
      dropoff: 'Drop-off desk', acting_as: 'Acting as', scan: 'Scan QR', paste: 'Or paste the code', check: 'Check',
      mark_given: 'Mark given to a family', note: 'Note (no names)', already: 'Already scanned', ok_received: 'Marked received',
      not_signed: 'Not signed in', empty: 'No programs yet.', seed: 'Add demo programs', live: 'Live',
      err: { more_than_still_needed: 'More than still needed', item_fully_pledged: 'Fully pledged', not_member: 'Not your organisation',
        receipt_not_found: 'Receipt not found', not_a_sanad_receipt: 'Not a Sanad receipt', bad_amount: 'Check the amount',
        not_received_yet: 'Scan it first', full: 'No places left', program_takes_no_cash: 'This program takes items only' },
    },
    bm: {
      programs: 'Program', fundraising: 'Kutipan dana', volunteering: 'Sukarelawan', charity: 'Amal',
      raised: 'terkumpul', of: 'daripada', goal: 'Sasaran', items: 'Barang', still_needed: 'masih diperlukan', needed: 'diperlukan',
      give: 'Beri', give_items: 'Beri barang', cash: 'Wang tunai', cash_hint: 'Beri barang itu sendiri. Pilih Wang tunai hanya jika tiada.',
      amount: 'Jumlah (RM)', your_name: 'Nama anda (pilihan)', pledge: 'Ikrar', join: 'Sertai', joined: 'Anda telah sertai',
      people: 'orang', place: 'Tempat', when: 'Bila', theme: 'Tema', organiser: 'Penganjur', for_what: 'Untuk apa',
      verified: 'NGO disahkan', community: 'Kumpulan komuniti', simulated: 'Bayaran simulasi. Tiada wang sebenar.',
      sim_receipt: 'Rekod simulasi', receipt: 'Resit', pledge_id: 'ID ikrar',
      st_pledged: 'Diikrarkan', st_received: 'Diterima dan disahkan di tempat hantar', st_given: 'Diberi kepada keluarga',
      show_qr: 'Tunjukkan ini di tempat hantar.', open_receipt: 'Buka resit', all_full: 'Sudah cukup. Terima kasih.',
      dropoff: 'Kaunter terima', acting_as: 'Bertindak sebagai', scan: 'Imbas QR', paste: 'Atau tampal kod', check: 'Semak',
      mark_given: 'Tanda diberi kepada keluarga', note: 'Nota (tanpa nama)', already: 'Sudah diimbas', ok_received: 'Ditanda diterima',
      not_signed: 'Belum log masuk', empty: 'Belum ada program.', seed: 'Tambah program demo', live: 'Langsung',
      err: { more_than_still_needed: 'Lebih daripada yang diperlukan', item_fully_pledged: 'Sudah cukup', not_member: 'Bukan organisasi anda',
        receipt_not_found: 'Resit tidak dijumpai', not_a_sanad_receipt: 'Bukan resit Sanad', bad_amount: 'Semak jumlah',
        not_received_yet: 'Imbas dahulu', full: 'Tiada tempat lagi', program_takes_no_cash: 'Program ini terima barang sahaja' },
    },
  };
  const t = k => T[lang][k] ?? k;
  const err = k => T[lang].err[k] || k;
  function setLang(l) { lang = l; localStorage.setItem('sanad.lang', l); paintLang(); listeners.forEach(f => f()); }
  function paintLang() {
    document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  }
  function onLang(f) { listeners.push(f); }
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
    paintLang();
  });
  const rm = sen => 'RM ' + (sen / 100).toLocaleString('en-MY', { minimumFractionDigits: sen % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const when = ms => ms ? new Date(ms).toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }) : '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(url, opts = {}) {
    const headers = { 'content-type': 'application/json' };
    const actor = localStorage.getItem('sanad.demoActor');
    if (actor) headers['x-demo-actor'] = actor;
    const r = await fetch(url, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(body.error || 'error'); e.body = body; throw e; }
    return body;
  }
  return { t, err, lang: () => lang, onLang, rm, when, esc, api };
})();
