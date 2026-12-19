// T15 needs Sadaqah programs from T14 (Programs, giving and QR receipts).
// Until T14 lands, this stub stands in with fictional "(demo)" programs.
//
// The contract T14 should provide (pass it to the router as `programs`):
//   programs.list({ purpose: 'sadaqah' }) -> Program[]
//   Program = {
//     id, title, organiser, organiser_type: 'verified_ngo'|'mosque_group'|'community_group',
//     situation: 'flood'|'crash'|null,
//     goal_rm|null, raised_rm|null,   // added up by the server, never typed in
//     simulated: true|false,          // demo payments are labelled simulated
//     link,                           // the T14 program page where people give
//   }
// Zakat never goes through these programs: they are Sadaqah only.

const DEMO_PROGRAMS = [
  {
    id: 'demo-flood-food',
    title: 'Food packs for flood families (demo)',
    organiser: 'Kasih Relief (demo)',
    organiser_type: 'verified_ngo',
    situation: 'flood',
    goal_rm: 5000,
    raised_rm: 1850,
    simulated: true,
    link: '/programs/demo-flood-food',
  },
  {
    id: 'demo-flood-cleanup',
    title: 'Clean-up kits for Taman Rimbun (demo)',
    organiser: 'Surau Taman Rimbun (demo)',
    organiser_type: 'mosque_group',
    situation: 'flood',
    goal_rm: null,
    raised_rm: null,
    simulated: true,
    link: '/programs/demo-flood-cleanup',
  },
];

function createStub(list = DEMO_PROGRAMS) {
  return {
    stub: true,
    list({ purpose } = {}) {
      return purpose === 'sadaqah' ? list.map(p => ({ ...p })) : [];
    },
  };
}

module.exports = { createStub, DEMO_PROGRAMS };
