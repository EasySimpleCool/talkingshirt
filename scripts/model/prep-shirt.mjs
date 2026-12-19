// Turn a CLO glTF export into a drop-in shirt-sim.glb for public/cloth.html:
// one mesh, one primitive, seams welded (so the cloth constraints cross them), metres,
// hem at y = 0, centred on x and z, front facing +Z, plain material, u16 indices.
// Usage: node prep-shirt.mjs IN.glb OUT.glb [--tol=0.003]
import { NodeIO, VertexLayout } from '@gltf-transform/core';

const [, , IN, OUT, ...flags] = process.argv;
const arg = (k, d) => { const f = flags.find((s) => s.startsWith(`--${k}=`)); return f ? Number(f.split('=')[1]) : d; };
// SEPARATE, not the default interleaved: cloth.html simulates in place on the position attribute's own array.
const io = new NodeIO().setVertexLayout(VertexLayout.SEPARATE);
const doc = await io.read(IN);
const root = doc.getRoot();

// 1. gather every triangle of every primitive into one soup, in world space
const P = [], T = [];
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), idx = prim.getIndices();
    const base = P.length / 3, v = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      P.push(m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]);
    }
    const n = idx ? idx.getCount() : pos.getCount();
    for (let i = 0; i < n; i++) T.push(base + (idx ? idx.getScalar(i) : i));
  }
}

// 2. weld: merge vertices within `tol` metres (spatial hash), then drop degenerate triangles
function weld(P, T, tol) {
  const n = P.length / 3, cell = Math.max(tol, 1e-6), grid = new Map(), remap = new Int32Array(n), out = [];
  const key = (x, y, z) => `${x},${y},${z}`;
  for (let i = 0; i < n; i++) {
    const x = P[i*3], y = P[i*3+1], z = P[i*3+2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let hit = -1;
    for (let a = -1; a <= 1 && hit < 0; a++) for (let b = -1; b <= 1 && hit < 0; b++) for (let c = -1; c <= 1 && hit < 0; c++) {
      const list = grid.get(key(cx+a, cy+b, cz+c)); if (!list) continue;
      for (const j of list) { if (Math.hypot(out[j*3]-x, out[j*3+1]-y, out[j*3+2]-z) <= tol) { hit = j; break; } }
    }
    if (hit < 0) { hit = out.length / 3; out.push(x, y, z); const k = key(cx, cy, cz); (grid.get(k) || grid.set(k, []).get(k)).push(hit); }
    remap[i] = hit;
  }
  const tris = [], seen = new Set();
  for (let t = 0; t < T.length; t += 3) {
    const a = remap[T[t]], b = remap[T[t+1]], c = remap[T[t+2]];
    if (a === b || b === c || a === c) continue;
    const s = [a, b, c].sort((p, q) => p - q).join(',');
    if (seen.has(s)) continue; seen.add(s); tris.push(a, b, c);
  }
  return { P: out, T: tris };
}

// boundary loops + edges shared by >2 faces (non-manifold) - the cloth solver ignores a 3rd face
function topology(T) {
  const edges = new Map();
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t+k], b = T[t+(k+1)%3], key = a < b ? `${a}_${b}` : `${b}_${a}`;
    edges.set(key, (edges.get(key) || 0) + 1);
  }
  const bnd = [...edges].filter(([, c]) => c === 1).map(([k]) => k.split('_').map(Number));
  const nonManifold = [...edges].filter(([, c]) => c > 2).length;
  const adj = new Map(); for (const [a, b] of bnd) { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
  const seen = new Set(); const loops = [];
  for (const s of adj.keys()) {
    if (seen.has(s)) continue; const stack = [s], comp = []; seen.add(s);
    while (stack.length) { const v = stack.pop(); comp.push(v); for (const w of adj.get(v)) if (!seen.has(w)) { seen.add(w); stack.push(w); } }
    loops.push(comp);
  }
  return { loops, nonManifold, boundaryEdges: bnd.length };
}

const tolArg = flags.find((s) => s.startsWith('--tol='));
let tol = arg('tol', 0), W;
if (!tolArg) {
  // try increasing tolerances, take the smallest that closes all seams (4 open loops: neck, hem, 2 sleeves)
  for (const t of [0.0005, 0.001, 0.002, 0.003, 0.004, 0.005, 0.006, 0.008]) {
    const w = weld(P, T, t), topo = topology(w.T);
    console.log(`tol ${(t*1000).toFixed(1)} mm -> ${w.P.length/3} verts, ${w.T.length/3} tris, ${topo.loops.length} open loops, ${topo.nonManifold} non-manifold edges`);
    if (!W && topo.loops.length <= 4) { tol = t; W = w; }
  }
  if (!W) { tol = 0.005; W = weld(P, T, tol); }
} else W = weld(P, T, tol);
console.log(`chosen tol ${(tol*1000).toFixed(1)} mm`);

// 3. orient: the front neckline dips lower than the back. Find the neck loop (highest open loop)
// and check which z side its lowest point is on; rotate 180 deg about Y if the front faces -Z.
let { P: Q, T: F } = W;
const nv = Q.length / 3;
const bb = (arr) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < arr.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], arr[i+a]); mx[a] = Math.max(mx[a], arr[i+a]); } return { mn, mx }; };
let { mn, mx } = bb(Q);
const cx = (mn[0]+mx[0])/2, cz = (mn[2]+mx[2])/2;
const topo = topology(F);
const loopTop = (l) => Math.max(...l.map((v) => Q[v*3+1]));
const neck = [...topo.loops].sort((a, b) => loopTop(b) - loopTop(a))[0];
const lowest = neck.reduce((best, v) => (Q[v*3+1] < Q[best*3+1] ? v : best), neck[0]);
const frontSign = Math.sign(Q[lowest*3+2] - cz) || 1;
console.log(`neck loop ${neck.length} verts; front neck dips on ${frontSign > 0 ? '+Z' : '-Z'} side`);
for (let i = 0; i < nv; i++) {
  let x = Q[i*3] - cx, y = Q[i*3+1] - mn[1], z = Q[i*3+2] - cz;
  if (frontSign < 0) { x = -x; z = -z; } // 180 deg about Y
  Q[i*3] = x; Q[i*3+1] = y; Q[i*3+2] = z;
}
// keep winding consistent with outward normals: if most normals point inward, flip all triangles
{
  let out = 0, tot = 0; const c = bb(Q); const mid = [(c.mn[0]+c.mx[0])/2, (c.mn[1]+c.mx[1])/2, 0];
  for (let t = 0; t < F.length; t += 3) {
    const [a, b, d] = [F[t], F[t+1], F[t+2]].map((v) => [Q[v*3], Q[v*3+1], Q[v*3+2]]);
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], w = [d[0]-a[0], d[1]-a[1], d[2]-a[2]];
    const nrm = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
    const cen = [(a[0]+b[0]+d[0])/3 - mid[0], 0, (a[2]+b[2]+d[2])/3 - mid[2]];
    out += Math.sign(nrm[0]*cen[0] + nrm[2]*cen[2]); tot++;
  }
  console.log(`outward-facing triangles ${(100*(out/tot+1)/2).toFixed(0)}%`);
  if (out < 0) { for (let t = 0; t < F.length; t += 3) [F[t+1], F[t+2]] = [F[t+2], F[t+1]]; console.log('flipped winding'); }
}

// 4. write a fresh, minimal document
const { Document } = await import('@gltf-transform/core');
const out = new Document();
const buf = out.createBuffer();
const posAcc = out.createAccessor('POSITION').setType('VEC3').setArray(new Float32Array(Q)).setBuffer(buf);
const idxAcc = out.createAccessor('indices').setType('SCALAR').setArray(nv < 65535 ? new Uint16Array(F) : new Uint32Array(F)).setBuffer(buf);
// smooth vertex normals (cloth.html recomputes them, but other viewers want them)
const N = new Float32Array(nv * 3);
for (let t = 0; t < F.length; t += 3) {
  const [i, j, k] = [F[t], F[t+1], F[t+2]];
  const u = [0,1,2].map((a) => Q[j*3+a]-Q[i*3+a]), w = [0,1,2].map((a) => Q[k*3+a]-Q[i*3+a]);
  const nrm = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
  for (const v of [i, j, k]) for (let a = 0; a < 3; a++) N[v*3+a] += nrm[a];
}
for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i*3], N[i*3+1], N[i*3+2]) || 1; for (let a = 0; a < 3; a++) N[i*3+a] /= l; }
const nAcc = out.createAccessor('NORMAL').setType('VEC3').setArray(N).setBuffer(buf);
const mat = out.createMaterial('shirt').setBaseColorFactor([0.26, 0.26, 0.26, 1]).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
const prim = out.createPrimitive().setAttribute('POSITION', posAcc).setAttribute('NORMAL', nAcc).setIndices(idxAcc).setMaterial(mat);
const mesh = out.createMesh('shirt').addPrimitive(prim);
const node = out.createNode('shirt').setMesh(mesh);
out.createScene('scene').addChild(node);
out.getRoot().getAsset().generator = 'TalkingShirt prep-shirt.mjs (from CLO export)';
await io.write(OUT, out);
const fin = bb(Q), ft = topology(F);
console.log(JSON.stringify({ verts: nv, tris: F.length / 3, openLoops: ft.loops.length, loopSizes: ft.loops.map((l) => l.length), nonManifold: ft.nonManifold,
  size_m: [0,1,2].map((a) => +(fin.mx[a]-fin.mn[a]).toFixed(3)), min: fin.mn.map((v) => +v.toFixed(3)), max: fin.mx.map((v) => +v.toFixed(3)) }));
