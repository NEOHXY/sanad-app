// Stub for T1 (accounts, roles and organisations) until it lands.
// T1 replaces actingOrg() with the signed-in member's organisation, checked on the server.
// All names are fictional (demo).

const DEMO_ORGS = [
  { name: 'Demo authority (demo)', type: 'authority', verified: true },
  { name: 'Kasih Relief (demo)', type: 'ngo', verified: true },
  { name: 'Surau Taman Rimbun (demo)', type: 'mosque', verified: true },
  { name: 'Taman Rimbun residents (demo)', type: 'community', verified: false },
];

/** The organisation named in the request, or null for a member of the public. A wrong name is a 403. */
function actingOrg(body) {
  const name = typeof body?.org === 'string' ? body.org.trim() : '';
  if (!name) return null;
  const org = DEMO_ORGS.find(o => o.name === name);
  if (!org) {
    const e = new Error('Unknown organisation');
    e.status = 403;
    throw e;
  }
  return org;
}

module.exports = { DEMO_ORGS, actingOrg };
