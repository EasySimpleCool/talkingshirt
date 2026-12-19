// Trims (collar rib, hem and sleeve bands) that ride on the simulated shirt. Plain JS with no
// dependencies, like cloth.js, so the page and the tests share it.
//
// The trims are not simulated. scripts/model/prep-shirt.mjs binds every trim vertex to the
// nearest shirt triangle: which triangle (`bindTri`), where on it (barycentric `bindBary`), and
// how far off it (`bindOff`, in the triangle's own frame: e1 along edge ab, e3 the face normal,
// e2 = e3 x e1). Each frame, update() rebuilds the trim positions from the shirt's current
// positions, so the trims follow the cloth's sway at the cost of a few multiplies per vertex.

export function createTrims(shirtPos, shirtIndex, bindTri, bindBary, bindOff, out) {
  const n = bindTri.length;
  const tri = Int32Array.from(bindTri);
  // Only the triangles some trim vertex is bound to need a frame each update.
  const used = [...new Set(tri)];
  const frames = new Float32Array(Math.max(...used, 0) * 9 + 9);

  const update = () => {
    const x = shirtPos;
    for (const t of used) {
      const a = shirtIndex[t * 3] * 3, b = shirtIndex[t * 3 + 1] * 3, c = shirtIndex[t * 3 + 2] * 3;
      const abx = x[b] - x[a], aby = x[b + 1] - x[a + 1], abz = x[b + 2] - x[a + 2];
      const acx = x[c] - x[a], acy = x[c + 1] - x[a + 1], acz = x[c + 2] - x[a + 2];
      let nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
      const ln = Math.hypot(nx, ny, nz) || 1, la = Math.hypot(abx, aby, abz) || 1;
      nx /= ln; ny /= ln; nz /= ln;
      const e1x = abx / la, e1y = aby / la, e1z = abz / la;
      const f = t * 9;
      frames[f] = e1x; frames[f + 1] = e1y; frames[f + 2] = e1z;
      frames[f + 3] = ny * e1z - nz * e1y; frames[f + 4] = nz * e1x - nx * e1z; frames[f + 5] = nx * e1y - ny * e1x;
      frames[f + 6] = nx; frames[f + 7] = ny; frames[f + 8] = nz;
    }
    for (let i = 0; i < n; i++) {
      const t = tri[i], f = t * 9, k = i * 3;
      const a = shirtIndex[t * 3] * 3, b = shirtIndex[t * 3 + 1] * 3, c = shirtIndex[t * 3 + 2] * 3;
      const u = bindBary[k], v = bindBary[k + 1], w = bindBary[k + 2];
      const o1 = bindOff[k], o2 = bindOff[k + 1], o3 = bindOff[k + 2];
      for (let d = 0; d < 3; d++) {
        out[k + d] = u * x[a + d] + v * x[b + d] + w * x[c + d]
          + o1 * frames[f + d] + o2 * frames[f + 3 + d] + o3 * frames[f + 6 + d];
      }
    }
  };

  return { update };
}
