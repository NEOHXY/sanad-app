// Stub for T1 (accounts, roles and organisations). Volunteers of the demo mosque team.
// T1 replaces this file: keep the same three functions and the volunteer shape, and
// read people, skills and approvals from its own tables instead of this list.
//
// Volunteer = { id, name, org, skills: string[], rescue_trained: boolean, base: { lat, lng } }
// Fictional names and places only (Req 13.1). `base` is where they usually are, for the
// distance shown to the coordinator. It is not live tracking.

const ORG = 'Masjid Al-Hidayah (demo)';

const VOLUNTEERS = [
  { id: 'v-imran', name: 'Brother Imran (demo)', org: ORG, skills: ['first_aid', 'crash_scene', 'car'], rescue_trained: true, base: { lat: 2.2802, lng: 102.2431 } },
  { id: 'v-nurul', name: 'Sister Nurul (demo)', org: ORG, skills: ['first_aid', 'car'], rescue_trained: false, base: { lat: 2.2689, lng: 102.2530 } },
  { id: 'v-farid', name: 'Brother Farid (demo)', org: ORG, skills: ['car'], rescue_trained: false, base: { lat: 2.2950, lng: 102.2610 } },
];

function listVolunteers() { return VOLUNTEERS.map(v => ({ ...v, skills: [...v.skills], base: { ...v.base } })); }
function getVolunteer(id) { const v = VOLUNTEERS.find(x => x.id === id); return v ? { ...v } : null; }
function findVolunteerByName(name) {
  const n = String(name || '').trim().toLowerCase();
  const v = VOLUNTEERS.find(x => x.name.toLowerCase() === n);
  return v ? { ...v } : null;
}

module.exports = { listVolunteers, getVolunteer, findVolunteerByName };
