// Shared "Simulated time" badge (Req 4.3). Every view includes:
//   <script src="/clock-badge.js" defer></script>
(function () {
  var el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;background:#1A1A1E;color:#fff;font:600 12px Arial,Helvetica,sans-serif;padding:8px 12px;border-radius:999px;box-shadow:0 6px 16px rgba(0,0,0,.2)';
  document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(el); tick(); });
  function tick() {
    fetch('/api/demo/clock').then(function (r) { return r.json(); }).then(function (s) {
      var t = new Date(s.nowMs).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kuala_Lumpur' });
      el.textContent = s.label + ' · ' + t + ' MYT' + (s.offsetSeconds ? ' (+' + s.offsetSeconds + ' s)' : '');
    }).catch(function () { el.textContent = 'Simulated time · server offline'; });
  }
  setInterval(tick, 2000);
})();
