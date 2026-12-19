// A fictional town for the demo: a street grid in metres, not a real place.
// Real maps wait for the map-tiles decision (docs/roles-and-flows.md, open questions).
// x grows east, y grows south. Streets are 200 m apart.

const STEP = 200;
const COLS = 6; // x = 0 .. 1000
const ROWS = 5; // y = 0 .. 800

function buildTown() {
  const nodes = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) nodes.push({ id: `c${c}r${r}`, x: c * STEP, y: r * STEP });
  }
  const edges = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (c + 1 < COLS) edges.push([`c${c}r${r}`, `c${c + 1}r${r}`]);
      if (r + 1 < ROWS) edges.push([`c${c}r${r}`, `c${c}r${r + 1}`]);
    }
  }
  return {
    name: 'Taman Rimbun (demo)',
    width: (COLS - 1) * STEP,
    height: (ROWS - 1) * STEP,
    nodes,
    edges,
    // Area labels for the map only.
    areas: [
      { name: 'Taman Rimbun', x: 250, y: 120 },
      { name: 'Kampung Sungai', x: 500, y: 560 },
      { name: 'Bukit Indah', x: 120, y: 740 },
    ],
  };
}

module.exports = { buildTown, STEP };
