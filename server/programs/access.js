// Who is calling, and what they may do. A stand-in for T1 (accounts, roles
// and organisations) until it lands.
//
// T1 swaps `demoActor` for its own session lookup by passing `getActor` to the
// router. Whatever it returns must have this shape:
//   { id, name, orgs: [{ id, name, type: 'ngo'|'mosque'|'community', role: 'admin'|'member', verified }] }
// or null for someone not signed in (they can still give and see receipts).
//
// The rules below run on the server, so changing the app can't get around them.

const DEMO_ORGS = {
  kasih: { id: 'kasih', name: 'Kasih Relief (demo)', type: 'ngo', verified: true },
  surau: { id: 'surau', name: 'Surau Taman Rimbun (demo)', type: 'mosque', verified: false },
  rimbun: { id: 'rimbun', name: 'Taman Rimbun residents (demo)', type: 'community', verified: false },
};

const DEMO_ACTORS = {
  'kasih-admin': { id: 'kasih-admin', name: 'Kasih admin (demo)', orgs: [{ ...DEMO_ORGS.kasih, role: 'admin' }] },
  'kasih-member': { id: 'kasih-member', name: 'Kasih member (demo)', orgs: [{ ...DEMO_ORGS.kasih, role: 'member' }] },
  'surau-admin': { id: 'surau-admin', name: 'Surau admin (demo)', orgs: [{ ...DEMO_ORGS.surau, role: 'admin' }] },
  'rimbun-admin': { id: 'rimbun-admin', name: 'Residents admin (demo)', orgs: [{ ...DEMO_ORGS.rimbun, role: 'admin' }] },
  'public': { id: 'public', name: 'Public (demo)', orgs: [] },
};

// Demo only: pick an actor with the `x-demo-actor` header. No header = not signed in.
function demoActor(req) {
  const key = req.get('x-demo-actor');
  return (key && DEMO_ACTORS[key]) || null;
}

function membership(actor, orgId) {
  if (!actor || !Array.isArray(actor.orgs)) return null;
  return actor.orgs.find(o => o.id === orgId) || null;
}

// A money program (one that takes cash) needs a verified organisation, and an
// admin of it. Goods drives, volunteer calls and events need any member.
function checkPublish(actor, orgId, takesMoney) {
  const m = membership(actor, orgId);
  if (!m) return { ok: false, status: 403, error: 'not_member' };
  if (takesMoney && !m.verified) return { ok: false, status: 403, error: 'org_not_verified' };
  if (takesMoney && m.role !== 'admin') return { ok: false, status: 403, error: 'not_admin' };
  return { ok: true, org: m };
}

// Drop-off scans and "given to a family" are done by the program's own organisation.
function checkOrgMember(actor, orgId) {
  const m = membership(actor, orgId);
  return m ? { ok: true, org: m } : { ok: false, status: 403, error: 'not_member' };
}

// The real thing, once T1 (server/accounts) is mounted on the same db:
//   const accountsStore = require('../accounts/store');
//   app.use(programs({ db, getActor: access.fromAccounts(db, accountsStore) }));
// Reads the "Authorization: Bearer <token>" header the T1 sign-in returns.
function fromAccounts(db, accounts) {
  return req => {
    const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
    const user = m ? accounts.userFromToken(db, m[1]) : null;
    if (!user) return null;
    const { orgs } = accounts.me(db, user.id);
    return {
      id: user.id,
      name: user.name,
      orgs: orgs.map(o => ({
        id: o.id, name: o.name, role: o.role, verified: o.status === 'verified',
        // Anything not verified shows the grey "Community group" tag, never the badge.
        type: o.status === 'verified' ? (o.kind === 'ngo' ? 'ngo' : 'mosque') : 'community',
      })),
    };
  };
}

module.exports = { demoActor, fromAccounts, checkPublish, checkOrgMember, DEMO_ORGS, DEMO_ACTORS };
