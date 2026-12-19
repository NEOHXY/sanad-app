// Makes one demo alert (Get help now) on the running server, then prints its text source.
const base = process.argv[2] || 'http://localhost:3000';
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
(async () => {
  const t = await post('/api/trips', { request_id: 'nebius-proof-' + Date.now(), driver_name: 'Aina (demo)', contact_name: 'Mum (demo)', backup_name: 'Ayah (demo)', consent_mosque: true });
  const id = t.trip_id;
  await post(`/api/trips/${id}/heartbeats`, { seq: 1, captured_at: Date.now(), lat: 2.2741, lng: 102.2486, accuracy_m: 15, speed_kmh: 40, heading: 90, peak_g: 1.0, battery_pct: 60, signal: 'good' });
  const h = await post(`/api/trips/${id}/help`, { request_id: 'help-' + Date.now(), source: 'manual_sos' });
  console.log('trip', id, 'help', JSON.stringify(h).slice(0, 200));
  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 2500));
    const inbox = await fetch(base + '/api/inbox/incidents').then(r => r.json());
    const inc = inbox.incidents.find(x => x.trip_id === id) || inbox.incidents[0];
    const src = inc && inc.text && inc.text.source;
    console.log(i, inc && inc.id, 'text_source=', src);
    if (src === 'ai' || i === 11) { console.log(JSON.stringify({ id: inc.id, text: inc.text, deliveries: inc.deliveries }, null, 2)); break; }
  }
})();
