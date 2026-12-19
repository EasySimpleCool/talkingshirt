// The load-time part of the CLO shirt (docs/3d-shirt.md). The GLB from CLO is used as exported, where
// CLO put it (hung on the avatar, about 0.8 m up and centred on it): this only builds the joined mesh
// the solver needs. Plain JS with no dependencies, like cloth.js, so the pages, the tests and the
// benchmark share it.
//
// glTF stores every seam twice, once per pattern piece, because each piece has its own UVs. The
// solver needs a seam joined and the renderer needs it split, so the render mesh stays as exported
// and a joined copy (`rest` and `index`) is built for the solver, with `map` taking each render
// vertex to its joined one. CLO puts both sides of a seam at the same coordinates when the sewn
// pieces share a particle distance, so vertices at the same position are one.

const GRID = 1e-4; // metres: far below the ~20 mm between particles, above float noise

// Joins vertices at the same position. Returns the solver's mesh (`rest`, `index`) and `map`
// (render vertex -> joined vertex).
export function joinSeams(position, index) {
  const map = new Uint32Array(position.length / 3), ids = new Map(), rest = [];
  for (let i = 0; i < map.length; i++) {
    const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2];
    const key = `${Math.round(x / GRID)},${Math.round(y / GRID)},${Math.round(z / GRID)}`;
    let id = ids.get(key);
    if (id === undefined) { id = rest.length / 3; ids.set(key, id); rest.push(x, y, z); }
    map[i] = id;
  }
  return { rest: Float32Array.from(rest), index: Uint32Array.from(index, (v) => map[v]), map };
}

// Copies the simulated positions into the render mesh. Call it after every cloth step.
export function syncRender(simX, map, renderPosition) {
  for (let i = 0; i < map.length; i++) {
    const s = map[i] * 3, r = i * 3;
    renderPosition[r] = simX[s]; renderPosition[r + 1] = simX[s + 1]; renderPosition[r + 2] = simX[s + 2];
  }
}

// The open edge loops of a mesh (an edge used by one triangle is open), as lists of vertices, and how
// many edges are used by more than two triangles.
export function openLoops(index) {
  const uses = new Map();
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[t + k], b = index[t + (k + 1) % 3];
      const key = Math.min(a, b) * 1e7 + Math.max(a, b);
      uses.set(key, (uses.get(key) || 0) + 1);
    }
  }
  const next = new Map();
  let nonManifold = 0;
  for (const [key, count] of uses) {
    if (count > 2) nonManifold++;
    if (count !== 1) continue;
    const a = Math.floor(key / 1e7), b = key % 1e7;
    (next.get(a) || next.set(a, []).get(a)).push(b);
    (next.get(b) || next.set(b, []).get(b)).push(a);
  }
  const seen = new Set(), loops = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [], stack = [start];
    seen.add(start);
    while (stack.length) {
      const v = stack.pop();
      loop.push(v);
      for (const w of next.get(v)) if (!seen.has(w)) { seen.add(w); stack.push(w); }
    }
    loops.push(loop);
  }
  return { loops, nonManifold };
}

// What is wrong with the joined mesh, in words for whoever exports from CLO. Empty when it is fine: a
// shirt has exactly four open loops (neck, hem, two sleeve ends) and no edge shared by three triangles.
export function seamProblems(index) {
  const { loops, nonManifold } = openLoops(index), problems = [];
  if (loops.length !== 4) problems.push(`${loops.length} open edge loops, expected 4 (neck, hem, two sleeve ends).`);
  if (nonManifold) problems.push(`${nonManifold} edges are shared by more than two triangles.`);
  if (problems.length) problems.push("The seams don't line up: give every pattern piece, rib and bands included, the same particle distance in CLO, and sew edges of equal length.");
  return problems;
}
