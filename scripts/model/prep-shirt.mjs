// Turn a CLO glTF export into the cloth sandbox's model (public/cloth.html).
//
// CLO exports one primitive per pattern piece. The big pieces (front, back, sleeves) share a
// particle distance, so their seam vertices coincide: they are welded into one surface, the
// "shirt" mesh, which the XPBD solver simulates. The small pieces (collar rib, hem and sleeve
// bands) are trims: finer mesh, sewn a few mm off the body edge, so they are not welded in.
// Instead each trim vertex is bound to the nearest body triangle (barycentric position plus an
// offset in the triangle's own frame) and rebuilt from the simulated body every frame by
// public/js/trims.js. The physics never sees the trims.
//
// Output GLB, two nodes:
//   "shirt": POSITION, NORMAL, COLOR_0 (grey shade: 1 on cloth, SEAM_SHADE on seam lines), u16
//   "trims": POSITION, NORMAL, _BIND_TRI (float), _BIND_BARY (vec3), _BIND_OFF (vec3), u16
// Metres, hem (bottom of the hem band) at y = 0, centred on x and z, front facing +Z.
//
// Usage: node prep-shirt.mjs IN.glb OUT.glb [--target=14400] [--seam=0.78] [--full]
//   --target  index count for the simplified shirt (3 x triangles); 0 or --full keeps every triangle
//   --seam    shade multiplier on seam vertices (1 disables the seam line)
//   --trim-keep  fraction of trim triangles to keep (default 0.5; 1 keeps all). Borders locked.
import { NodeIO, Document, VertexLayout } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';

const [, , IN, OUT, ...flags] = process.argv;
const arg = (k, d) => { const f = flags.find((s) => s.startsWith(`--${k}=`)); return f ? Number(f.split('=')[1]) : d; };
const FULL = flags.includes('--full');
const TARGET = FULL ? 0 : arg('target', 14400);
const SEAM_SHADE = arg('seam', 0.78);
const TRIM_AREA = 0.03; // m^2; pieces smaller than this are trims

// SEPARATE, not the default interleaved layout: cloth.html simulates in place on the position
// attribute's own array, and three.js loads interleaved data as an InterleavedBufferAttribute.
const io = new NodeIO().setVertexLayout(VertexLayout.SEPARATE);
const src = await io.read(IN);

// ---- 1. read pieces (world space) ------------------------------------------------------------
const pieces = [];
for (const node of src.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), v = [0, 0, 0];
    const used = new Map(), P = [], T = [];
    const n = idx ? idx.getCount() : pos.getCount();
    for (let i = 0; i < n; i++) {
      const k = idx ? idx.getScalar(i) : i;
      if (!used.has(k)) {
        used.set(k, P.length / 3); pos.getElement(k, v);
        P.push(m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]);
      }
      T.push(used.get(k));
    }
    let area = 0;
    for (let t = 0; t < T.length; t += 3) area += triArea(P, T[t], T[t+1], T[t+2]);
    pieces.push({ P, T, area, trim: area < TRIM_AREA });
  }
}
function triArea(P, a, b, c) {
  const u = [0,1,2].map((k) => P[b*3+k]-P[a*3+k]), w = [0,1,2].map((k) => P[c*3+k]-P[a*3+k]);
  return Math.hypot(u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]) / 2;
}
console.log('pieces', pieces.map((p, i) => `${i}:${(p.area*1e4).toFixed(0)}cm2${p.trim ? ' trim' : ''}`).join('  '));

// ---- 2. merge + weld ---------------------------------------------------------------------------
// Merge a list of pieces into one soup (tracking each triangle's piece) and weld within `tol`.
function mergeWeld(list, tol) {
  const P = [], T = [], TP = [];
  for (const { p, id } of list) {
    const base = P.length / 3; P.push(...p.P);
    for (let t = 0; t < p.T.length; t += 3) { T.push(base + p.T[t], base + p.T[t+1], base + p.T[t+2]); TP.push(id); }
  }
  const n = P.length / 3, grid = new Map(), remap = new Int32Array(n), out = [];
  const key = (x, y, z) => `${x},${y},${z}`;
  for (let i = 0; i < n; i++) {
    const x = P[i*3], y = P[i*3+1], z = P[i*3+2];
    const cx = Math.floor(x / tol), cy = Math.floor(y / tol), cz = Math.floor(z / tol);
    let hit = -1;
    for (let a = -1; a <= 1 && hit < 0; a++) for (let b = -1; b <= 1 && hit < 0; b++) for (let c = -1; c <= 1 && hit < 0; c++) {
      const cell = grid.get(key(cx+a, cy+b, cz+c)); if (!cell) continue;
      for (const j of cell) if (Math.hypot(out[j*3]-x, out[j*3+1]-y, out[j*3+2]-z) <= tol) { hit = j; break; }
    }
    if (hit < 0) { hit = out.length / 3; out.push(x, y, z); const k = key(cx, cy, cz); (grid.get(k) || grid.set(k, []).get(k)).push(hit); }
    remap[i] = hit;
  }
  const tris = [], tp = [], seen = new Set();
  for (let t = 0; t < T.length; t += 3) {
    const a = remap[T[t]], b = remap[T[t+1]], c = remap[T[t+2]];
    if (a === b || b === c || a === c) continue;
    const s = [a, b, c].sort((p, q) => p - q).join(',');
    if (seen.has(s)) continue; seen.add(s); tris.push(a, b, c); tp.push(TP[t/3]);
  }
  return { P: out, T: tris, TP: tp };
}
function topology(T) {
  const edges = new Map();
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t+k], b = T[t+(k+1)%3], key = a < b ? a * 1e7 + b : b * 1e7 + a;
    edges.set(key, (edges.get(key) || 0) + 1);
  }
  const bnd = [...edges].filter(([, c]) => c === 1).map(([k]) => [Math.floor(k / 1e7), k % 1e7]);
  const adj = new Map(); for (const [a, b] of bnd) { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
  const seen = new Set(), loops = [];
  for (const s of adj.keys()) {
    if (seen.has(s)) continue; const st = [s], comp = []; seen.add(s);
    while (st.length) { const v = st.pop(); comp.push(v); for (const w of adj.get(v)) if (!seen.has(w)) { seen.add(w); st.push(w); } }
    loops.push(comp);
  }
  return { loops, nonManifold: [...edges.values()].filter((c) => c > 2).length };
}

const bodyList = pieces.map((p, id) => ({ p, id })).filter(({ p }) => !p.trim);
const trimList = pieces.map((p, id) => ({ p, id })).filter(({ p }) => p.trim);
const body = mergeWeld(bodyList, 0.0005);
const trims = mergeWeld(trimList, 0.0005); // closes each trim's own end seam (rib loop, bands)
const bt = topology(body.T);
console.log(`shirt: ${body.P.length/3} verts, ${body.T.length/3} tris, ${bt.loops.length} open loops (sizes ${bt.loops.map((l) => l.length)}), ${bt.nonManifold} non-manifold`);
console.log(`trims: ${trims.P.length/3} verts, ${trims.T.length/3} tris from ${trimList.length} pieces`);

// simplify the trims (they come in at CLO's fine particle distance); borders locked so the rib
// and band edges keep their exact outline
const TRIM_KEEP = FULL ? 1 : arg('trim-keep', 0.5);
if (TRIM_KEEP < 1) {
  await MeshoptSimplifier.ready;
  const TT = Uint32Array.from(trims.T), TPP = Float32Array.from(trims.P);
  const [res, err] = MeshoptSimplifier.simplify(TT, TPP, 3, Math.floor(TT.length * TRIM_KEEP / 3) * 3, 0.01, ['LockBorder']);
  const used = new Int32Array(TPP.length / 3).fill(-1), P = [], T = [];
  for (const v of res) { if (used[v] < 0) { used[v] = P.length / 3; P.push(TPP[v*3], TPP[v*3+1], TPP[v*3+2]); } T.push(used[v]); }
  trims.P = P; trims.T = T;
  console.log(`simplified trims to ${P.length/3} verts, ${T.length/3} tris (error ${err.toFixed(4)})`);
}

// ---- 3. frame: bottom of the whole garment at y = 0, centred, front +Z ----------------------
const all = [...body.P, ...trims.P];
const mn = [0,1,2].map((a) => Math.min(...all.filter((_, i) => i % 3 === a)));
const mx = [0,1,2].map((a) => Math.max(...all.filter((_, i) => i % 3 === a)));
const cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
// The neck is the highest open loop of the shirt; the front neckline dips lower than the back.
const loopTop = (l) => Math.max(...l.map((v) => body.P[v*3+1]));
const neck = [...bt.loops].sort((a, b) => loopTop(b) - loopTop(a))[0];
const lowest = neck.reduce((best, v) => (body.P[v*3+1] < body.P[best*3+1] ? v : best), neck[0]);
const flip = body.P[lowest*3+2] - cz < 0; // front faces -Z: turn 180 degrees about Y
const place = (P) => { for (let i = 0; i < P.length; i += 3) {
  let x = P[i] - cx, y = P[i+1] - mn[1], z = P[i+2] - cz; if (flip) { x = -x; z = -z; } P[i] = x; P[i+1] = y; P[i+2] = z; } };
place(body.P); place(trims.P);
console.log(`front neck dips on ${flip ? '-Z (turned to +Z)' : '+Z'}`);

// winding: most shirt triangles should face outward from the vertical axis
function fixWinding(P, T) {
  let s = 0;
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t], T[t+1], T[t+2]];
    const u = [0,1,2].map((k) => P[b*3+k]-P[a*3+k]), w = [0,1,2].map((k) => P[c*3+k]-P[a*3+k]);
    const nrm = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
    s += Math.sign(nrm[0] * (P[a*3] + P[b*3] + P[c*3]) + nrm[2] * (P[a*3+2] + P[b*3+2] + P[c*3+2]));
  }
  if (s < 0) for (let t = 0; t < T.length; t += 3) [T[t+1], T[t+2]] = [T[t+2], T[t+1]];
  return s < 0;
}
console.log(`winding flipped: shirt ${fixWinding(body.P, body.T)}, trims ${fixWinding(trims.P, trims.T)}`);

// ---- 4. seam lines + simplify the shirt (seams and openings locked) ------------------------
const nB0 = body.P.length / 3;
const vp = Array.from({ length: nB0 }, () => new Set());
for (let t = 0; t < body.T.length; t += 3) for (let k = 0; k < 3; k++) vp[body.T[t+k]].add(body.TP[t/3]);
const seam = Uint8Array.from(vp, (s) => (s.size > 1 ? 1 : 0));
let SP = Float32Array.from(body.P), ST = Uint32Array.from(body.T), SSEAM = seam;
if (TARGET && TARGET < ST.length) {
  await MeshoptSimplifier.ready;
  const shadeAttr = Float32Array.from(seam, (s) => (s ? 1 : 0));
  const [res, err] = MeshoptSimplifier.simplifyWithAttributes(ST, SP, 3, shadeAttr, 1, [1], seam, TARGET, 0.02, ['LockBorder']);
  const used = new Int32Array(nB0).fill(-1), P = [], S = [], T = [];
  for (const v of res) { if (used[v] < 0) { used[v] = P.length / 3; P.push(SP[v*3], SP[v*3+1], SP[v*3+2]); S.push(seam[v]); } T.push(used[v]); }
  SP = Float32Array.from(P); ST = Uint32Array.from(T); SSEAM = Uint8Array.from(S);
  console.log(`simplified shirt to ${SP.length/3} verts, ${ST.length/3} tris (error ${err.toFixed(4)}), seams locked`);
}
const nB = SP.length / 3;
const st = topology(Array.from(ST));
console.log(`shirt final: ${st.loops.length} open loops, ${st.nonManifold} non-manifold; seam verts ${SSEAM.reduce((a, b) => a + b, 0)}`);

function vertexNormals(P, T) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < T.length; t += 3) {
    const [i, j, k] = [T[t], T[t+1], T[t+2]];
    const u = [0,1,2].map((a) => P[j*3+a]-P[i*3+a]), w = [0,1,2].map((a) => P[k*3+a]-P[i*3+a]);
    const n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
    for (const v of [i, j, k]) for (let a = 0; a < 3; a++) N[v*3+a] += n[a];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i+1], N[i+2]) || 1; N[i] /= l; N[i+1] /= l; N[i+2] /= l; }
  return N;
}

// ---- 5. bind trims to the final shirt ------------------------------------------------------
// For each trim vertex: closest point on the shirt -> triangle id, barycentric (u, v, w), and the
// offset from that point in the triangle's frame (e1 along edge ab, e3 = face normal, e2 = e3 x e1).
// public/js/trims.js inverts this on the simulated positions.
function frame(P, a, b, c) {
  const ab = [0,1,2].map((k) => P[b*3+k]-P[a*3+k]), ac = [0,1,2].map((k) => P[c*3+k]-P[a*3+k]);
  const n = [ab[1]*ac[2]-ab[2]*ac[1], ab[2]*ac[0]-ab[0]*ac[2], ab[0]*ac[1]-ab[1]*ac[0]];
  const ln = Math.hypot(...n) || 1, la = Math.hypot(...ab) || 1;
  const e1 = ab.map((x) => x / la), e3 = n.map((x) => x / ln);
  const e2 = [e3[1]*e1[2]-e3[2]*e1[1], e3[2]*e1[0]-e3[0]*e1[2], e3[0]*e1[1]-e3[1]*e1[0]];
  return [e1, e2, e3];
}
function closestOnTri(p, a, b, c) { // Ericson, Real-Time Collision Detection 5.1.5; returns [point, u, v, w]
  const sub = (x, y) => [x[0]-y[0], x[1]-y[1], x[2]-y[2]], dot = (x, y) => x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1*d4 - d3*d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1-v, v, 0]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5*d2 - d1*d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1-w, 0, w]; }
  const va = d3*d6 - d5*d4; if (va <= 0 && (d4-d3) >= 0 && (d5-d6) >= 0) { const w = (d4-d3) / ((d4-d3) + (d5-d6)); return [0, 1-w, w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return [1-v-w, v, w];
}
const nTv = trims.P.length / 3;
const bindTri = new Float32Array(nTv), bindBary = new Float32Array(nTv * 3), bindOff = new Float32Array(nTv * 3);
let worst = 0, mean = 0;
for (let i = 0; i < nTv; i++) {
  const p = [trims.P[i*3], trims.P[i*3+1], trims.P[i*3+2]];
  let best = [Infinity, -1, null];
  for (let t = 0; t < ST.length; t += 3) {
    const a = ST[t], b = ST[t+1], c = ST[t+2];
    const A = [SP[a*3], SP[a*3+1], SP[a*3+2]], B = [SP[b*3], SP[b*3+1], SP[b*3+2]], C = [SP[c*3], SP[c*3+1], SP[c*3+2]];
    // cheap reject on bounding box distance
    if (p[0] < Math.min(A[0],B[0],C[0]) - best[0] || p[0] > Math.max(A[0],B[0],C[0]) + best[0] ||
        p[1] < Math.min(A[1],B[1],C[1]) - best[0] || p[1] > Math.max(A[1],B[1],C[1]) + best[0] ||
        p[2] < Math.min(A[2],B[2],C[2]) - best[0] || p[2] > Math.max(A[2],B[2],C[2]) + best[0]) continue;
    const [u, v, w] = closestOnTri(p, A, B, C);
    const q = [0,1,2].map((k) => u*A[k] + v*B[k] + w*C[k]);
    const d = Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]);
    if (d < best[0]) best = [d, t / 3, [u, v, w, q]];
  }
  const [d, tri, [u, v, w, q]] = best;
  const [e1, e2, e3] = frame(SP, ST[tri*3], ST[tri*3+1], ST[tri*3+2]);
  const off = [p[0]-q[0], p[1]-q[1], p[2]-q[2]];
  bindTri[i] = tri; bindBary.set([u, v, w], i*3);
  bindOff.set([off[0]*e1[0]+off[1]*e1[1]+off[2]*e1[2], off[0]*e2[0]+off[1]*e2[1]+off[2]*e2[2], off[0]*e3[0]+off[1]*e3[1]+off[2]*e3[2]], i*3);
  worst = Math.max(worst, d); mean += d / nTv;
}
console.log(`trims bound: mean distance to shirt ${(mean*1000).toFixed(1)} mm, worst ${(worst*1000).toFixed(1)} mm`);

// ---- 6. write ------------------------------------------------------------------------------------
const out = new Document();
const buf = out.createBuffer();
const acc = (name, type, arr) => out.createAccessor(name).setType(type).setArray(arr).setBuffer(buf);
const mat = out.createMaterial('shirt').setBaseColorFactor([0.26, 0.26, 0.26, 1]).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
const shade = new Float32Array(nB * 3); for (let i = 0; i < nB; i++) shade.fill(SSEAM[i] ? SEAM_SHADE : 1, i*3, i*3+3);
const shirtPrim = out.createPrimitive()
  .setAttribute('POSITION', acc('POSITION', 'VEC3', SP))
  .setAttribute('NORMAL', acc('NORMAL', 'VEC3', vertexNormals(SP, ST)))
  .setAttribute('COLOR_0', acc('COLOR_0', 'VEC3', shade))
  .setIndices(acc('indices', 'SCALAR', nB < 65535 ? Uint16Array.from(ST) : ST)).setMaterial(mat);
const TP_ = Float32Array.from(trims.P), TT_ = Uint32Array.from(trims.T);
const trimPrim = out.createPrimitive()
  .setAttribute('POSITION', acc('POSITION', 'VEC3', TP_))
  .setAttribute('NORMAL', acc('NORMAL', 'VEC3', vertexNormals(TP_, TT_)))
  .setAttribute('_BIND_TRI', acc('_BIND_TRI', 'SCALAR', bindTri))
  .setAttribute('_BIND_BARY', acc('_BIND_BARY', 'VEC3', bindBary))
  .setAttribute('_BIND_OFF', acc('_BIND_OFF', 'VEC3', bindOff))
  .setIndices(acc('indices', 'SCALAR', nTv < 65535 ? Uint16Array.from(TT_) : TT_)).setMaterial(mat);
const scene = out.createScene('scene');
scene.addChild(out.createNode('shirt').setMesh(out.createMesh('shirt').addPrimitive(shirtPrim)));
scene.addChild(out.createNode('trims').setMesh(out.createMesh('trims').addPrimitive(trimPrim)));
out.getRoot().getAsset().generator = 'TalkingShirt scripts/model/prep-shirt.mjs (from a CLO3D export)';
await io.write(OUT, out);
const sz = [0,1,2].map((a) => { const v = [...SP, ...TP_].filter((_, i) => i % 3 === a); return +(Math.max(...v) - Math.min(...v)).toFixed(3); });
console.log(JSON.stringify({ out: OUT, shirt: { verts: nB, tris: ST.length / 3 }, trims: { verts: nTv, tris: TT_.length / 3 }, size_m: sz }));
