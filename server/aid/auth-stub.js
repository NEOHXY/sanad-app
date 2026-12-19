// Stand-in for T1 (accounts, roles and organisations) until it lands.
// T1 replaces this by passing its own `auth` to the aid router:
//   app.use(require('./aid/router')({ db, auth: t1Auth }));
//
// `auth.identify(req)` returns the signed-in person, or null:
//   { id, name, org: { id, name, type: 'ngo'|'mosque'|'community', verified } | null, role: 'admin'|'member'|null }
//
// Here the person is picked by the `x-sanad-user` header (or `?as=` on the page).
// All names are fictional demo data.

const ORGS = {
  'org-bantu': { id: 'org-bantu', name: 'Pertubuhan Bantu Banjir (demo)', type: 'ngo', verified: true },
  'org-taman': { id: 'org-taman', name: 'Kumpulan Taman Mawar (demo)', type: 'community', verified: false },
};

const USERS = {
  'u-aina': { id: 'u-aina', name: 'Aina (demo)', org: null, role: null },
  'u-hafiz': { id: 'u-hafiz', name: 'Hafiz (demo)', org: null, role: null },
  'u-siti': { id: 'u-siti', name: 'Siti, NGO officer (demo)', org: ORGS['org-bantu'], role: 'member' },
  'u-farah': { id: 'u-farah', name: 'Farah, NGO admin (demo)', org: ORGS['org-bantu'], role: 'admin' },
  'u-ravi': { id: 'u-ravi', name: 'Ravi, community group (demo)', org: ORGS['org-taman'], role: 'admin' },
};

function identify(req) {
  const id = req.get('x-sanad-user') || (req.query && req.query.as);
  return (id && USERS[id]) || null;
}

module.exports = { identify, USERS, ORGS };
