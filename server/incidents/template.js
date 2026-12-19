// Req 8.1, 8.2, 8.9: fact set and fixed English / Malay templates.
// No model call here. S7 (Nebius) may later replace the text with setAiText().

const MYT = 'Asia/Kuala_Lumpur';

function fmtMyt(ms) {
  if (!ms) return null;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: MYT, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date(ms)) + ' MYT';
}

function validFix(f) {
  return f && Number.isFinite(f.lat) && Number.isFinite(f.lng) &&
    Math.abs(f.lat) <= 90 && Math.abs(f.lng) <= 180;
}

function buildFacts(input, now) {
  const fix = validFix(input.lastFix) ? {
    lat: input.lastFix.lat,
    lng: input.lastFix.lng,
    accuracy_m: Number.isFinite(input.lastFix.accuracy_m) ? input.lastFix.accuracy_m : null,
    captured_at: input.lastFix.captured_at || null,
    address: input.lastFix.address || null,
  } : null;
  return {
    driver_name: input.driverName || 'Driver',
    reasons: input.reasons,
    kind: input.kind,
    last_update_myt: fmtMyt(fix && fix.captured_at ? fix.captured_at : now),
    last_fix: fix,
    // A map link only if there is a valid fix (Req 8.1).
    map_link: fix ? `https://www.openstreetmap.org/?mlat=${fix.lat}&mlon=${fix.lng}#map=17/${fix.lat}/${fix.lng}` : null,
    context: input.context || null,
  };
}

function templateText(f) {
  const name = f.driver_name;
  const fix = f.last_fix;
  const manual = f.kind === 'manual';
  const accEn = fix && fix.accuracy_m != null ? `, within about ${Math.round(fix.accuracy_m)} m` : '';
  const accBm = fix && fix.accuracy_m != null ? `, dalam lingkungan ${Math.round(fix.accuracy_m)} m` : '';

  const en = [
    manual ? `${name} asked for help.` : `Please check on ${name}.`,
    manual ? '' : `${name}'s phone may have lost connection. A crash has not been confirmed.`,
    `Reason: ${f.reasons.join('; ')}.`,
    fix ? `Last known spot at ${f.last_update_myt}${accEn}. This is not a crash site.` : 'No location received.',
    'The mosque team has been told at the same time.',
  ].filter(Boolean).join(' ');

  const bm = [
    manual ? `${name} meminta bantuan.` : `Sila hubungi ${name}.`,
    manual ? '' : `Telefon ${name} mungkin terputus sambungan. Kemalangan belum disahkan.`,
    `Sebab: ${f.reasons.join('; ')}.`,
    fix ? `Lokasi terakhir diketahui pada ${f.last_update_myt}${accBm}. Ini bukan lokasi kemalangan.` : 'Tiada lokasi diterima.',
    'Pasukan masjid telah dimaklumkan pada masa yang sama.',
  ].filter(Boolean).join(' ');

  return { en, bm };
}

module.exports = { buildFacts, templateText, fmtMyt };
