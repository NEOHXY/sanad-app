// T21 · Route that avoids confirmed hazards. Pure functions, no database.
//
// Rules, in plain words:
//   - A confirmed hazard closes every street it touches (a circle closes streets that pass within
//     its radius plus BUFFER_M; a closed road closes that one street).
//   - A reported hazard does not close streets. If the route passes it, the route says so.
//   - The route goes to the nearest open centre by street distance, or to the centre asked for.
//   - If no street path avoids the confirmed hazards, there is no route. We never draw one through.
// The result is advice only. It does not know about water depth, traffic or anything not reported.

const BUFFER_M = 20;

const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function indexTown(town) {
  const byId = new Map(town.nodes.map(n => [n.id, n]));
  const adj = new Map(town.nodes.map(n => [n.id, []]));
  for (const [a, b] of town.edges) {
    const w = dist(byId.get(a), byId.get(b));
    adj.get(a).push({ to: b, w });
    adj.get(b).push({ to: a, w });
  }
  return { byId, adj };
}

/** Street keys a hazard touches. */
function edgesHit(town, idx, h) {
  const out = new Set();
  if (h.shape === 'road') {
    if (idx.byId.has(h.a) && idx.byId.has(h.b)) out.add(key(h.a, h.b));
    return out;
  }
  for (const [a, b] of town.edges) {
    if (distToSegment(h, idx.byId.get(a), idx.byId.get(b)) < h.r + BUFFER_M) out.add(key(a, b));
  }
  return out;
}

const inside = (p, h) => h.shape === 'circle' && dist(p, h) < h.r;

function dijkstra(idx, from, blocked) {
  const d = new Map([[from, 0]]);
  const prev = new Map();
  const done = new Set();
  // The town is small; a plain scan is clear and fast enough.
  for (;;) {
    let u = null, best = Infinity;
    for (const [n, v] of d) if (!done.has(n) && v < best) { best = v; u = n; }
    if (u === null) break;
    done.add(u);
    for (const { to, w } of idx.adj.get(u)) {
      if (blocked.has(key(u, to))) continue;
      const nd = best + w;
      if (nd < (d.get(to) ?? Infinity)) { d.set(to, nd); prev.set(to, u); }
    }
  }
  return { d, prev };
}

function pathTo(prev, from, to) {
  const out = [to];
  while (out[0] !== from) out.unshift(prev.get(out[0]));
  return out;
}

/**
 * @param town    from town.js
 * @param opts.start   { x, y } in town metres. Never stored.
 * @param opts.centres [{ id, node, status: 'open'|'full'|'closed', ... }]
 * @param opts.hazards active hazards [{ id, status: 'reported'|'confirmed', shape: 'circle'|'road', x, y, r, a, b }]
 * @param opts.to      a centre id, or empty for the nearest open centre
 */
function planRoute(town, { start, centres, hazards, to }) {
  const idx = indexTown(town);
  const confirmed = hazards.filter(h => h.status === 'confirmed');
  const reported = hazards.filter(h => h.status === 'reported');

  const blocked = new Set();
  for (const h of confirmed) for (const k of edgesHit(town, idx, h)) blocked.add(k);

  const startIn = hazards.filter(h => inside(start, h)).map(h => h.id);

  // Join the street grid at the nearest corner that is not inside a confirmed hazard.
  const join = [...town.nodes]
    .filter(n => !confirmed.some(h => inside(n, h)))
    .sort((a, b) => dist(start, a) - dist(start, b))[0];
  const base = { start: { x: start.x, y: start.y, in_hazard: startIn }, blocked: [...blocked] };
  if (!join) return { ...base, route: null, reason: 'no_safe_route' };

  const { d, prev } = dijkstra(idx, join.id, blocked);

  let targets;
  if (to) {
    const c = centres.find(x => x.id === to);
    if (!c) { const e = new Error('Unknown centre'); e.status = 404; throw e; }
    targets = [c];
  } else {
    targets = centres.filter(c => c.status === 'open');
    if (!targets.length) return { ...base, route: null, reason: 'no_open_centre' };
  }
  const reach = targets.filter(c => d.has(c.node)).sort((a, b) => d.get(a.node) - d.get(b.node));
  if (!reach.length) return { ...base, route: null, reason: 'no_safe_route' };
  const centre = reach[0];

  const nodes = pathTo(prev, join.id, centre.node);
  const pathEdges = new Set();
  for (let i = 1; i < nodes.length; i++) pathEdges.add(key(nodes[i - 1], nodes[i]));
  const points = [{ x: start.x, y: start.y }, ...nodes.map(n => ({ x: idx.byId.get(n).x, y: idx.byId.get(n).y }))];

  const touches = h => {
    const hit = edgesHit(town, idx, h);
    return [...pathEdges].some(k => hit.has(k)) || points.some(p => inside(p, h));
  };

  // What the route goes around: confirmed hazards on the shortest street path with nothing closed.
  const plain = dijkstra(idx, join.id, new Set());
  const plainNodes = pathTo(plain.prev, join.id, centre.node);
  const plainEdges = new Set();
  for (let i = 1; i < plainNodes.length; i++) plainEdges.add(key(plainNodes[i - 1], plainNodes[i]));
  const avoided = confirmed
    .filter(h => [...edgesHit(town, idx, h)].some(k => plainEdges.has(k)))
    .map(h => h.id);

  return {
    ...base,
    route: {
      centre_id: centre.id,
      nodes,
      points,
      length_m: Math.round(dist(start, join) + d.get(centre.node)),
      shortest_m: Math.round(dist(start, join) + plain.d.get(centre.node)),
      avoided,
      reported_on_route: reported.filter(touches).map(h => h.id),
    },
  };
}

module.exports = { planRoute, edgesHit, indexTown, distToSegment, BUFFER_M };
