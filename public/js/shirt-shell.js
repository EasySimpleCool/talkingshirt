// The geometry maths behind the thick shell (docs/3d-shirt-plan.md), kept free of three so the pages,
// the tests and any tool can share it (like cloth.js and clo-shirt.js). It turns the thin shirt surface
// into CLO's "Thick" look: an inner layer pushed in along the smooth normals, and a half-round rim that
// closes the four open edges (neck, hem, two sleeve ends).
//
// buildShell returns the inner + rim geometry as plain arrays plus update(): call it to (re)fill them
// from the outer surface's current positions — once for a still shirt, every frame while the cloth moves.

import { joinSeams } from "./clo-shirt.js";

// Merge a per-triangle material list (draw order) into contiguous { start, count, materialIndex } groups.
function runGroups(triMat) {
  const groups = [];
  for (let t = 0; t < triMat.length; t++) {
    const last = groups[groups.length - 1];
    if (last && last.materialIndex === triMat[t]) last.count += 3;
    else groups.push({ start: t * 3, count: 3, materialIndex: triMat[t] });
  }
  return groups;
}

export function buildShell(position, index, groups, { thickness = 0.002, segments = 6 } = {}) {
  const nRender = position.length / 3, nTri = index.length / 3;

  // Weld coincident vertices once (seams are doubled; the weld is topological, so it holds as the cloth
  // moves). It gives crack-free smooth normals and the real open-edge loops.
  const { map } = joinSeams(position, index);
  let nWeld = 0;
  for (let i = 0; i < nRender; i++) if (map[i] + 1 > nWeld) nWeld = map[i] + 1;
  const weldIndex = Uint32Array.from(index, (v) => map[v]);
  const weldToRender = new Uint32Array(nWeld); // one render vertex per welded vertex, to read a position back
  for (let i = 0; i < nRender; i++) weldToRender[map[i]] = i;

  // Material per triangle (from the merged geometry's groups; default 0).
  const triMat = new Uint8Array(nTri);
  for (const g of groups || []) for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) triMat[t] = g.materialIndex || 0;

  // Boundary edges of the welded mesh (used by one triangle): the four open loops, edge by edge, each with
  // the triangle's third vertex (for the outward direction) and its material.
  const edges = new Map();
  for (let t = 0; t < weldIndex.length; t += 3) {
    const tri = [weldIndex[t], weldIndex[t + 1], weldIndex[t + 2]], mat = triMat[t / 3];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3], c = tri[(k + 2) % 3];
      const key = Math.min(a, b) * nWeld + Math.max(a, b);
      const e = edges.get(key);
      if (e) e.count++; else edges.set(key, { a, b, c, mat, count: 1 });
    }
  }
  const boundary = [...edges.values()].filter((e) => e.count === 1);

  // Walk the boundary into ordered rings so neighbouring rim quads share a column (and the shell closes).
  const nb = new Map(); // welded vertex -> [{ to, c }]
  const edgeMat = new Map(); // edge key -> material
  const add = (v, to, c) => (nb.get(v) || nb.set(v, []).get(v)).push({ to, c });
  for (const e of boundary) {
    add(e.a, e.b, e.c); add(e.b, e.a, e.c);
    edgeMat.set(Math.min(e.a, e.b) * nWeld + Math.max(e.a, e.b), e.mat);
  }
  const visited = new Set(), loops = [];
  for (const start of nb.keys()) {
    if (visited.has(start)) continue;
    const loop = []; let prev = -1, cur = start;
    while (cur !== -1 && !visited.has(cur)) {
      visited.add(cur); loop.push(cur);
      const nx = nb.get(cur).find((x) => x.to !== prev && !visited.has(x.to));
      prev = cur; cur = nx ? nx.to : -1;
    }
    loops.push(loop);
  }
  const col = new Map(); // welded boundary vertex -> its rim column
  let nCols = 0;
  for (const loop of loops) for (const v of loop) col.set(v, nCols++);

  // Inner layer: the outer index reversed (so it faces inward), groups rebuilt over the reversed order.
  const innerIndex = Uint32Array.from(index).reverse();
  const innerTriMat = new Uint8Array(nTri);
  for (let t = 0; t < nTri; t++) innerTriMat[t] = triMat[nTri - 1 - t];
  const innerGroups = runGroups(innerTriMat);
  const innerPosition = new Float32Array(position.length);
  const innerNormal = new Float32Array(position.length);

  // Rim: a half-round strip, one column of (segments+1) points per boundary vertex, quads between
  // consecutive columns around each ring.
  const ring = segments + 1;
  const rimPosition = new Float32Array(nCols * ring * 3);
  const rimNormal = new Float32Array(nCols * ring * 3);
  const rimIndexList = [], rimTriMat = [];
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const v = loop[i], w = loop[(i + 1) % loop.length];
      const cv = col.get(v) * ring, cw = col.get(w) * ring;
      const mat = edgeMat.get(Math.min(v, w) * nWeld + Math.max(v, w)) ?? 0;
      for (let s = 0; s < segments; s++) {
        rimIndexList.push(cv + s, cw + s, cv + s + 1, cv + s + 1, cw + s, cw + s + 1);
        rimTriMat.push(mat, mat);
      }
    }
  }
  const rimIndex = Uint32Array.from(rimIndexList);
  const rimGroups = runGroups(Uint8Array.from(rimTriMat));

  const outerNormal = new Float32Array(position.length);
  const N = new Float32Array(nWeld * 3); // smooth welded normals, rebuilt each update

  const update = (pos = position) => {
    N.fill(0);
    for (let t = 0; t < weldIndex.length; t += 3) {
      const a = weldIndex[t], b = weldIndex[t + 1], c = weldIndex[t + 2];
      const ax = pos[weldToRender[a] * 3], ay = pos[weldToRender[a] * 3 + 1], az = pos[weldToRender[a] * 3 + 2];
      const bx = pos[weldToRender[b] * 3], by = pos[weldToRender[b] * 3 + 1], bz = pos[weldToRender[b] * 3 + 2];
      const cx = pos[weldToRender[c] * 3], cy = pos[weldToRender[c] * 3 + 1], cz = pos[weldToRender[c] * 3 + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      N[a * 3] += fx; N[a * 3 + 1] += fy; N[a * 3 + 2] += fz;
      N[b * 3] += fx; N[b * 3 + 1] += fy; N[b * 3 + 2] += fz;
      N[c * 3] += fx; N[c * 3 + 1] += fy; N[c * 3 + 2] += fz;
    }
    for (let w = 0; w < nWeld; w++) {
      const l = Math.hypot(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]) || 1;
      N[w * 3] /= l; N[w * 3 + 1] /= l; N[w * 3 + 2] /= l;
    }
    for (let i = 0; i < nRender; i++) {
      const w = map[i] * 3;
      outerNormal[i * 3] = N[w]; outerNormal[i * 3 + 1] = N[w + 1]; outerNormal[i * 3 + 2] = N[w + 2];
      innerPosition[i * 3] = pos[i * 3] - N[w] * thickness;
      innerPosition[i * 3 + 1] = pos[i * 3 + 1] - N[w + 1] * thickness;
      innerPosition[i * 3 + 2] = pos[i * 3 + 2] - N[w + 2] * thickness;
      innerNormal[i * 3] = -N[w]; innerNormal[i * 3 + 1] = -N[w + 1]; innerNormal[i * 3 + 2] = -N[w + 2];
    }
    const r = thickness / 2;
    for (const [v, c] of col) {
      const base = c * ring;
      const px = pos[weldToRender[v] * 3], py = pos[weldToRender[v] * 3 + 1], pz = pos[weldToRender[v] * 3 + 2];
      const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
      // outward: average of (edge midpoint - opposite vertex) over incident boundary edges, in the tangent plane
      let ox = 0, oy = 0, oz = 0;
      for (const { to, c: cc } of nb.get(v)) {
        ox += (px + pos[weldToRender[to] * 3]) / 2 - pos[weldToRender[cc] * 3];
        oy += (py + pos[weldToRender[to] * 3 + 1]) / 2 - pos[weldToRender[cc] * 3 + 1];
        oz += (pz + pos[weldToRender[to] * 3 + 2]) / 2 - pos[weldToRender[cc] * 3 + 2];
      }
      const dot = ox * nx + oy * ny + oz * nz;
      let tx = ox - nx * dot, ty = oy - ny * dot, tz = oz - nz * dot;
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      for (let s = 0; s <= segments; s++) {
        const th = Math.PI * s / segments, cs = Math.cos(th), sn = Math.sin(th);
        const dx = cs * nx + sn * tx, dy = cs * ny + sn * ty, dz = cs * nz + sn * tz;
        const o = (base + s) * 3;
        rimPosition[o] = px - nx * r + dx * r; rimPosition[o + 1] = py - ny * r + dy * r; rimPosition[o + 2] = pz - nz * r + dz * r;
        rimNormal[o] = dx; rimNormal[o + 1] = dy; rimNormal[o + 2] = dz;
      }
    }
  };

  update();
  return {
    nRender, nWeld, boundaryCount: boundary.length, loopCount: loops.length, segments,
    outerNormal, innerPosition, innerIndex, innerNormal, innerGroups,
    rimPosition, rimIndex, rimNormal, rimGroups, update,
  };
}
