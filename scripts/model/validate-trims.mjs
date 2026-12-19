// Check a prepared model's trims: rebuild them from the shirt at rest (should match the exported
// positions exactly), then run the cloth (cloth.html's softness map, Soft feel) through a 90-degree
// flick with trims.js following, and report the per-frame cost and that everything stays finite.
// With OUTDIR, also writes snaps.json (shirt + trim positions at rest, mid-swing and settled).
// Usage: node scripts/model/validate-trims.mjs public/js/cloth.js public/js/trims.js public/assets/models/shirt-sim.glb [OUTDIR]
import { NodeIO } from '@gltf-transform/core';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';

const [, , clothJs, trimsJs, model, outDir] = process.argv;
const { createCloth } = await import(pathToFileURL(clothJs).href);
const { createTrims } = await import(pathToFileURL(trimsJs).href);
const doc = await new NodeIO().read(model);
const node = (name) => doc.getRoot().listNodes().find((n) => n.getName() === name).getMesh().listPrimitives()[0];
const sp = node('shirt'), tp = node('trims');
const rest = Float32Array.from(sp.getAttribute('POSITION').getArray());
const index = Uint32Array.from(sp.getIndices().getArray());
const trimRest = Float32Array.from(tp.getAttribute('POSITION').getArray());
const trimIndex = Uint32Array.from(tp.getIndices().getArray());
const bindTri = tp.getAttribute('_BIND_TRI').getArray(), bindBary = tp.getAttribute('_BIND_BARY').getArray(), bindOff = tp.getAttribute('_BIND_OFF').getArray();

const pos = Float32Array.from(rest), trimPos = new Float32Array(trimRest.length);
const trims = createTrims(pos, index, bindTri, bindBary, bindOff, trimPos);
trims.update();
let restErr = 0; for (let i = 0; i < trimPos.length; i += 3) restErr = Math.max(restErr, Math.hypot(trimPos[i]-trimRest[i], trimPos[i+1]-trimRest[i+1], trimPos[i+2]-trimRest[i+2]));
console.log(`rest rebuild error ${(restErr*1000).toFixed(4)} mm`);

// same softness map + Soft feel as cloth.html
const n = rest.length / 3;
let top = -Infinity, bottom = Infinity, halfW = 0;
for (let i = 0; i < n; i++) { top = Math.max(top, rest[i*3+1]); bottom = Math.min(bottom, rest[i*3+1]); halfW = Math.max(halfW, Math.abs(rest[i*3])); }
const H = top - bottom;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const soft = Float32Array.from({ length: n }, (_, i) => { const t = (top - rest[i*3+1]) / H, side = Math.abs(rest[i*3]) / halfW;
  return t < 0.06 ? 0 : Math.max(0.04, smooth(0.3, 1, t), smooth(0.55, 1, side)); });
const cloth = createCloth(rest, index, soft, { attachSoft: 3e-3, damping: 8, bend: 1e-3, gravity: 2 }, pos);
const turned = (ang) => Float32Array.from(rest, (v, i) => { const k = i % 3, b = i - k, x = rest[b], z = rest[b+2];
  return k === 0 ? x * Math.cos(ang) + z * Math.sin(ang) : k === 2 ? -x * Math.sin(ang) + z * Math.cos(ang) : v; });

// how far each trim's seam-side vertices sit from the shirt, rest vs. mid-swing: use the
// trim vertices whose bind offset is small (they sit on the shirt) and track their gap
const onShirt = []; for (let i = 0; i < bindTri.length; i++) if (Math.hypot(bindOff[i*3], bindOff[i*3+1], bindOff[i*3+2]) < 0.004) onShirt.push(i);
const gap = () => { let worst = 0; for (const i of onShirt) { const t = bindTri[i], k = i*3;
  const a = index[t*3]*3, b = index[t*3+1]*3, c = index[t*3+2]*3;
  const q = [0,1,2].map((d) => bindBary[k]*pos[a+d] + bindBary[k+1]*pos[b+d] + bindBary[k+2]*pos[c+d]);
  worst = Math.max(worst, Math.hypot(trimPos[k]-q[0], trimPos[k+1]-q[1], trimPos[k+2]-q[2])); } return worst; };

const snaps = {};
let ms = 0, worstGap = 0;
for (let f = 0; f < 120; f++) {
  const ang = f < 20 ? (Math.PI / 2) * (1 - Math.cos(Math.PI * f / 20)) / 2 : Math.PI / 2;
  cloth.step(1 / 60, turned(ang));
  const t0 = performance.now(); trims.update(); ms += performance.now() - t0;
  worstGap = Math.max(worstGap, gap());
  if (f === 0 || f === 22 || f === 119) snaps[f] = { shirt: Array.from(pos), trims: Array.from(trimPos) };
}
console.log(`trims update ${(ms/120).toFixed(3)} ms/frame over a 120-frame flick; finite ${trimPos.every(Number.isFinite)}`);
if (outDir) writeFileSync(`${outDir}/snaps.json`, JSON.stringify({ index: Array.from(index), trimIndex: Array.from(trimIndex), snaps }));
