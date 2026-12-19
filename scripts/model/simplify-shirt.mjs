// Simplify a prepared shirt GLB to a target vertex count with meshoptimizer, locking the open
// borders (neck, hem, sleeve ends) so their shape survives. Usage: node simplify-shirt.mjs IN OUT TARGET_TRIS
import { NodeIO, VertexLayout } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';

const [, , IN, OUT, TARGET] = process.argv;
await MeshoptSimplifier.ready;
// SEPARATE, not the default interleaved: cloth.html simulates in place on the position attribute's own array.
const io = new NodeIO().setVertexLayout(VertexLayout.SEPARATE);
const doc = await io.read(IN);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = Float32Array.from(prim.getAttribute('POSITION').getArray());
const idx = Uint32Array.from(prim.getIndices().getArray());
const [res, err] = MeshoptSimplifier.simplify(idx, pos, 3, Number(TARGET), 0.02, ['LockBorder']);
// compact: keep only used vertices
const used = new Int32Array(pos.length / 3).fill(-1); const P = []; const T = [];
for (const v of res) { if (used[v] < 0) { used[v] = P.length / 3; P.push(pos[v*3], pos[v*3+1], pos[v*3+2]); } T.push(used[v]); }
const nv = P.length / 3;
const N = new Float32Array(nv * 3);
for (let t = 0; t < T.length; t += 3) {
  const [i, j, k] = [T[t], T[t+1], T[t+2]];
  const u = [0,1,2].map((a) => P[j*3+a]-P[i*3+a]), w = [0,1,2].map((a) => P[k*3+a]-P[i*3+a]);
  const n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]];
  for (const v of [i, j, k]) for (let a = 0; a < 3; a++) N[v*3+a] += n[a];
}
for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i*3], N[i*3+1], N[i*3+2]) || 1; for (let a = 0; a < 3; a++) N[i*3+a] /= l; }
const buf = doc.getRoot().listBuffers()[0];
prim.getAttribute('POSITION').setArray(new Float32Array(P));
prim.getAttribute('NORMAL').setArray(N);
prim.getIndices().setArray(new Uint16Array(T));
await io.write(OUT, doc);
console.log(JSON.stringify({ verts: nv, tris: T.length / 3, relError: +err.toFixed(4) }));
