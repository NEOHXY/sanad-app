const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const store = require('../store');
const { USERS } = require('../auth-stub');

const T0 = Date.UTC(2026, 11, 19, 5, 0, 0);
const aina = USERS['u-aina'];
const hafiz = USERS['u-hafiz'];
const siti = USERS['u-siti'];
const ravi = USERS['u-ravi'];
const otherNgo = { id: 'u-x', name: 'Other NGO (demo)', org: { id: 'org-x', name: 'Other (demo)', type: 'ngo', verified: true }, role: 'member' };

function fresh() { const db = new DatabaseSync(':memory:'); store.ensureSchema(db); return db; }
const req = { category: 'food', description: 'Rumah dinaiki air, perlukan beras dan air minuman.', household_size: 5, description_source: 'voice', documents: ['IC copy'] };
const allChecks = { identity: true, in_area: true, need_matches: true, not_duplicate: true };

test('done when: a request moves through every status and the person sees each change', () => {
  const db = fresh();
  const seen = [];
  const look = () => { const r = store.getForRequester(db, aina, id); seen.push(r.status); return r; };

  const id = store.createRequest(db, aina, req, T0).id;
  look();
  store.startReview(db, siti, id, T0 + 1000); look();
  store.askMoreInfo(db, siti, id, 'Please add a utility bill for your address.', T0 + 2000);
  assert.equal(look().info_request, 'Please add a utility bill for your address.');
  store.addInfo(db, aina, id, { text: 'Added the bill.', documents: ['TNB bill'] }, T0 + 3000); look();
  store.saveReview(db, siti, id, { checks: allChecks, medical_referral: 'Klinik Kesihatan (demo)', takaful_guidance: 'Check your home Takaful policy for flood cover.' }, T0 + 4000);
  store.approve(db, siti, id, 'Food pack for 5', T0 + 5000); look();
  store.markDelivered(db, siti, id, null, T0 + 6000);
  const last = look();

  assert.deepEqual(seen, ['submitted', 'in_review', 'more_info', 'in_review', 'approved', 'delivered']);
  assert.deepEqual(last.timeline.map(t => t.action),
    ['submitted', 'in_review', 'more_info', 'info_added', 'in_review', 'medical_referral', 'takaful_guidance', 'approved', 'delivered']);
  assert.equal(last.reviewer_org, 'Pertubuhan Bantu Banjir (demo)');
  assert.equal(last.medical_referral, 'Klinik Kesihatan (demo)');
  assert.match(last.takaful_guidance, /Takaful/);
  assert.equal(last.decision_note, 'Food pack for 5');
  assert.deepEqual(last.documents.map(d => d.label), ['IC copy', 'TNB bill']);
  assert.equal(last.description_source, 'voice');
  assert.ok(!('checks' in last), 'internal checks stay with the NGO');
});

test('reject needs a reason and is final; the person sees the reason', () => {
  const db = fresh();
  const id = store.createRequest(db, aina, req, T0).id;
  store.startReview(db, siti, id, T0);
  assert.throws(() => store.reject(db, siti, id, '  ', T0), { status: 400 });
  store.reject(db, siti, id, 'Outside our area. Try the district welfare office.', T0 + 1);
  const r = store.getForRequester(db, aina, id);
  assert.equal(r.status, 'rejected');
  assert.match(r.decision_note, /Outside our area/);
  assert.throws(() => store.markDelivered(db, siti, id, null, T0 + 2), { status: 409 });
  assert.throws(() => store.addInfo(db, aina, id, { text: 'hi' }, T0 + 2), { status: 409 });
});

test('approve needs every check ticked by a person', () => {
  const db = fresh();
  const id = store.createRequest(db, aina, req, T0).id;
  store.startReview(db, siti, id, T0);
  store.saveReview(db, siti, id, { checks: { identity: true, in_area: true } }, T0);
  assert.throws(() => store.approve(db, siti, id, null, T0), { status: 409 });
  store.saveReview(db, siti, id, { checks: allChecks }, T0);
  assert.equal(store.approve(db, siti, id, null, T0).status, 'approved');
});

test('steps go in order', () => {
  const db = fresh();
  const id = store.createRequest(db, aina, req, T0).id;
  assert.throws(() => store.approve(db, siti, id, null, T0), { status: 409 });
  assert.throws(() => store.askMoreInfo(db, siti, id, 'x', T0), { status: 409 });
  assert.throws(() => store.markDelivered(db, siti, id, null, T0), { status: 409 });
  store.startReview(db, siti, id, T0);
  assert.throws(() => store.startReview(db, siti, id, T0), { status: 409 });
});

test('private: only verified NGOs and the person can see a request', () => {
  const db = fresh();
  const id = store.createRequest(db, aina, req, T0).id;
  assert.throws(() => store.listForReviewer(db, null), { status: 401 });
  assert.throws(() => store.listForReviewer(db, aina), { status: 403 });
  assert.throws(() => store.listForReviewer(db, ravi), { status: 403 }, 'unverified community group');
  assert.throws(() => store.getForReviewer(db, ravi, id), { status: 403 });
  assert.throws(() => store.getForRequester(db, hafiz, id), { status: 404 });
  assert.equal(store.listForRequester(db, hafiz).length, 0);
  assert.equal(store.listForReviewer(db, siti).length, 1);
});

test('once one NGO picks it up, other NGOs no longer see it', () => {
  const db = fresh();
  const id = store.createRequest(db, aina, req, T0).id;
  assert.equal(store.listForReviewer(db, otherNgo).length, 1);
  store.startReview(db, siti, id, T0);
  assert.equal(store.listForReviewer(db, otherNgo).length, 0);
  assert.throws(() => store.approve(db, otherNgo, id, null, T0), { status: 404 });
});

test('never share passwords or PINs', () => {
  const db = fresh();
  assert.throws(() => store.createRequest(db, aina, { ...req, description: 'My bank PIN is 1234' }, T0), { status: 400, message: /Never share passwords or PINs/ });
  assert.throws(() => store.createRequest(db, aina, { ...req, description: 'kata laluan saya abc' }, T0), { status: 400 });
  const id = store.createRequest(db, aina, req, T0).id;
  store.startReview(db, siti, id, T0);
  assert.throws(() => store.askMoreInfo(db, siti, id, 'Send your OTP please', T0), { status: 400 });
  // Words that only contain the letters are fine.
  assert.ok(store.createRequest(db, aina, { ...req, description: 'Need a pinggan and spinach' }, T0).id);
});

test('input checks', () => {
  const db = fresh();
  assert.throws(() => store.createRequest(db, null, req, T0), { status: 401 });
  assert.throws(() => store.createRequest(db, aina, { ...req, category: 'gold' }, T0), { status: 400 });
  assert.throws(() => store.createRequest(db, aina, { ...req, description: ' ' }, T0), { status: 400 });
  assert.throws(() => store.createRequest(db, aina, { ...req, household_size: 0 }, T0), { status: 400 });
  assert.throws(() => store.createRequest(db, aina, { ...req, household_size: 2.5 }, T0), { status: 400 });
});
