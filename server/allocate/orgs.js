// Stub for T1 (accounts, roles and organisations) until it lands.
// T1 replaces actingOrg() with the signed-in member's organisation, checked on the server.
// All names are fictional (demo).

const DEMO_ORGS = [
  { name: 'Kasih Relief (demo)', type: 'ngo', verified: true },
  { name: 'Surau Taman Rimbun (demo)', type: 'mosque', verified: true },
  { name: 'Taman Rimbun residents (demo)', type: 'community', verified: false },
];

/** The organisation a request acts for, or a 403. Today: the "org" field, checked against the demo list. */
function actingOrg(body) {
  const name = typeof body?.org === 'string' ? body.org.trim() : '';
  const org = DEMO_ORGS.find(o => o.name === name);
  if (!org) {
    const e = new Error('Act as an organisation first');
    e.status = 403;
    throw e;
  }
  return org;
}

module.exports = { DEMO_ORGS, actingOrg };
