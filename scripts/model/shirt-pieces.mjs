// Reads a CLO GLB for the checks and the benchmark: every pattern piece's positions and triangles in
// world space, merged into one list (the same shape the pages build with mergeGeometries). Node only.
import { NodeIO } from '@gltf-transform/core';

export async function readShirt(path) {
  const doc = await new NodeIO().read(path);
  const position = [], index = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const m = node.getWorldMatrix(), v = [0, 0, 0];
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), base = position.length / 3;
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        position.push(
          m[0]*v[0] + m[4]*v[1] + m[8]*v[2] + m[12],
          m[1]*v[0] + m[5]*v[1] + m[9]*v[2] + m[13],
          m[2]*v[0] + m[6]*v[1] + m[10]*v[2] + m[14],
        );
      }
      for (let i = 0; i < idx.getCount(); i++) index.push(base + idx.getScalar(i));
    }
  }
  return { position: Float32Array.from(position), index: Uint32Array.from(index) };
}
