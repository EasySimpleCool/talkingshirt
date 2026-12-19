// Load a shirt GLB the way public/cloth.html does, build the same softness map, run the
// repo's XPBD solver through a flick + settle, report ms/frame, stability and sway.
// Usage: node bench-cloth.mjs CLOTH_JS MODEL.glb [MODEL2.glb ...]
import { NodeIO } from '@gltf-transform/core';
import { pathToFileURL } from 'node:url';

const [, , clothJs, ...models] = process.argv;
const { createCloth } = await import(pathToFileURL(clothJs).href);
const io = new NodeIO();
const SOFT_FEEL = { attachSoft: 3e-3, damping: 8, bend: 1e-3, gravity: 2 }; // FEELS.soft.cloth in cloth.html

for (const path of models) {
  const doc = await io.read(path);
  // the simulated mesh is the node named "shirt" (the file also holds "trims", which ride on it)
  const shirtNode = doc.getRoot().listNodes().find((n) => n.getName() === 'shirt') ?? doc.getRoot().listNodes().find((n) => n.getMesh());
  const prim = shirtNode.getMesh().listPrimitives()[0];
  const rest = Float32Array.from(prim.getAttribute('POSITION').getArray());
  const index = Uint32Array.from(prim.getIndices().getArray());
  const n = rest.length / 3;
  let top = -Infinity, bottom = Infinity, halfW = 0;
  for (let i = 0; i < n; i++) { top = Math.max(top, rest[i*3+1]); bottom = Math.min(bottom, rest[i*3+1]); halfW = Math.max(halfW, Math.abs(rest[i*3])); }
  const H = top - bottom;
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const soft = Float32Array.from({ length: n }, (_, i) => {
    const t = (top - rest[i*3+1]) / H, side = Math.abs(rest[i*3]) / halfW;
    return t < 0.06 ? 0 : Math.max(0.04, smooth(0.3, 1, t), smooth(0.55, 1, side));
  });
  const cloth = createCloth(rest, index, soft, SOFT_FEEL);
  const turned = (ang) => Float32Array.from(rest, (v, i) => { const k = i % 3, b = i - k, x = rest[b], z = rest[b+2];
    return k === 0 ? x * Math.cos(ang) + z * Math.sin(ang) : k === 2 ? -x * Math.sin(ang) + z * Math.cos(ang) : v; });
  const dt = 1 / 60;
  // warm up, then time 300 frames: a 90-degree flick eased over 20 frames, then settle
  for (let f = 0; f < 30; f++) cloth.step(dt, rest);
  let maxSway = 0, ms = 0;
  for (let f = 0; f < 300; f++) {
    const ang = f < 20 ? (Math.PI / 2) * (1 - Math.cos(Math.PI * f / 20)) / 2 : Math.PI / 2;
    const tgt = turned(ang);
    const t0 = performance.now(); cloth.step(dt, tgt); ms += performance.now() - t0;
    if (f < 60) for (let i = 0; i < n; i++) maxSway = Math.max(maxSway, Math.hypot(cloth.x[i*3]-tgt[i*3], cloth.x[i*3+1]-tgt[i*3+1], cloth.x[i*3+2]-tgt[i*3+2]));
  }
  const fin = turned(Math.PI / 2);
  let settle = 0; for (let i = 0; i < n; i++) settle = Math.max(settle, Math.hypot(cloth.x[i*3]-fin[i*3], cloth.x[i*3+1]-fin[i*3+1], cloth.x[i*3+2]-fin[i*3+2]));
  console.log(JSON.stringify({ model: path.split('/').pop(), verts: n, tris: index.length / 3, size_m: [+(2*halfW).toFixed(3), +H.toFixed(3)],
    ms_per_frame: +(ms / 300).toFixed(2), finite: cloth.x.every(Number.isFinite), maxSway_mm: +(maxSway*1000).toFixed(1), restError_after5s_mm: +(settle*1000).toFixed(1) }));
}
