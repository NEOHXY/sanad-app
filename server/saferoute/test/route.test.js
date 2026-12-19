// T21 · Route rules. Fictional town only.
const test = require('node:test');
const assert = require('node:assert');
const { buildTown } = require('../town');
const { planRoute } = require('../route');

const town = buildTown();
const open = (id, node) => ({ id, node, status: 'open' });

test('goes around a confirmed flood zone and says so', () => {
  // Start at the west end of row 2, centre at the east end. The straight path runs through x = 500.
  const flood = { id: 'F', status: 'confirmed', shape: 'circle', x: 500, y: 400, r: 60 };
  const out = planRoute(town, { start: { x: 0, y: 400 }, centres: [open('C', 'c5r2')], hazards: [flood] });
  assert.ok(out.route);
  assert.equal(out.route.shortest_m, 1000);
  assert.ok(out.route.length_m > 1000, 'the safe route is longer');
  assert.deepEqual(out.route.avoided, ['F']);
  assert.ok(!out.route.nodes.includes('c2r2') || !out.route.nodes.includes('c3r2'), 'never takes the flooded street');
});

test('a reported hazard does not close streets, but the route names it', () => {
  const slide = { id: 'S', status: 'reported', shape: 'circle', x: 500, y: 400, r: 60 };
  const out = planRoute(town, { start: { x: 0, y: 400 }, centres: [open('C', 'c5r2')], hazards: [slide] });
  assert.equal(out.route.length_m, 1000);
  assert.deepEqual(out.route.avoided, []);
  assert.deepEqual(out.route.reported_on_route, ['S']);
});

test('a closed road closes only that street', () => {
  const road = { id: 'R', status: 'confirmed', shape: 'road', a: 'c2r2', b: 'c3r2' };
  const out = planRoute(town, { start: { x: 0, y: 400 }, centres: [open('C', 'c5r2')], hazards: [road] });
  assert.equal(out.route.length_m, 1400);
  assert.deepEqual(out.route.avoided, ['R']);
});

test('no route when every way out is closed; never draws one through', () => {
  // A wall of flood across the whole town at y = 400.
  const wall = [0, 200, 400, 600, 800, 1000].map((x, i) => ({ id: 'W' + i, status: 'confirmed', shape: 'circle', x, y: 400, r: 90 }));
  const out = planRoute(town, { start: { x: 0, y: 0 }, centres: [open('C', 'c5r4')], hazards: wall });
  assert.equal(out.route, null);
  assert.equal(out.reason, 'no_safe_route');
});

test('nearest open centre by street distance; full centres are skipped', () => {
  const centres = [{ id: 'NEAR', node: 'c1r0', status: 'full' }, open('MID', 'c3r0'), open('FAR', 'c5r4')];
  const out = planRoute(town, { start: { x: 0, y: 0 }, centres, hazards: [] });
  assert.equal(out.route.centre_id, 'MID');
  const none = planRoute(town, { start: { x: 0, y: 0 }, centres: [{ id: 'X', node: 'c1r0', status: 'closed' }], hazards: [] });
  assert.equal(none.reason, 'no_open_centre');
});

test('a start inside a risk area is flagged and the route leaves it', () => {
  const flood = { id: 'F', status: 'confirmed', shape: 'circle', x: 400, y: 400, r: 120 };
  const out = planRoute(town, { start: { x: 410, y: 410 }, centres: [open('C', 'c0r0')], hazards: [flood] });
  assert.deepEqual(out.start.in_hazard, ['F']);
  assert.ok(out.route);
  assert.notEqual(out.route.nodes[0], 'c2r2', 'joins the streets outside the flood');
});
