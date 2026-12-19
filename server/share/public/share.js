// T16 share page: Share sheet, Copy link, Save image, and app links. EN / BM.
(() => {
  const c = window.SANAD_CARD;
  const lang = c.lang;
  const $ = id => document.getElementById(id);
  document.querySelectorAll('[data-en]').forEach(el => { el.textContent = el.dataset[lang]; });
  document.querySelectorAll('[data-lang]').forEach(b => {
    b.classList.toggle('on', b.dataset.lang === lang);
    b.onclick = () => { localStorage.setItem('sanad.lang', b.dataset.lang); location.search = '?lang=' + b.dataset.lang; };
  });
  const text = c.title + ' · Sanad';
  const u = encodeURIComponent(c.link), t = encodeURIComponent(text);
  $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + c.link);
  $('tg').href = 'https://t.me/share/url?url=' + u + '&text=' + t;
  $('fb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + u;
  $('th').href = 'https://www.threads.net/intent/post?text=' + encodeURIComponent(text + ' ' + c.link);
  $('save').href = c.image + '&download=1';
  const say = m => { $('msg').textContent = m; };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(c.link); say(lang === 'bm' ? 'Pautan disalin' : 'Link copied'); }
    catch { say(c.link); }
  };
  $('share').onclick = async () => {
    if (!navigator.share) return $('copy').onclick();
    try { await navigator.share({ title: c.title, text, url: c.link }); } catch { /* closed */ }
  };
})();
