// Position-based cloth (XPBD, Macklin et al. 2016) for a triangle mesh. Plain JS with no
// dependencies, so the page and the tests share it. Particles have unit mass and live in `x`
// (pass the geometry's own position array to simulate in place).
//
// Each particle is also tied to a target position by a soft attachment. `soft[i]` runs from 0
// (pinned to the target) to 1 (loosest): the shirt keeps its shape and only sways where it is
// soft, instead of collapsing without a body inside it. Move the targets (rotate the shirt) and
// the soft parts lag, swing and settle.
//
// Compliance alpha is roughly 1 / omega^2 for a spring: 3e-3 is a ~3 Hz swing. shortcut: no
// collisions and no self-collision, which the attachments make unnecessary for a worn shirt.
//
// Two things keep it from twitching. The targets glide from where they were to where they are
// over the frame's substeps (a target that jumps once per frame kicks everything tied to it), and
// damping acts on motion relative to the target's own velocity, so it quiets ringing without
// slowing the shirt's turn.
//
// `stray` (metres, 0 = off) is a leash: no particle gets further than that from its target. The
// attachments alone don't bound it. Shake the targets faster than the loose cloth can follow and it
// stays where it was while the shirt turns inside it, which twists it into a crumple.

export function createCloth(rest, index, soft, opts = {}, x = Float32Array.from(rest)) {
  // Gravity is low on purpose: a worn shirt's rest shape already hangs, and full gravity would
  // sag the hem ~3 cm below the model.
  const o = { substeps: 8, gravity: 2, damping: 2, bend: 1e-3, attachStiff: 1e-6, attachSoft: 3e-3, stray: 0, ...opts };
  const n = rest.length / 3;
  const p = new Float32Array(n * 3);
  const v = new Float32Array(n * 3);
  const free = Float32Array.from(soft, (s) => (s > 0 ? 1 : 0));
  const alpha = new Float32Array(n);
  // Change any option while it runs (the feel presets on the page use this).
  const setOptions = (next) => {
    Object.assign(o, next);
    for (let i = 0; i < n; i++) alpha[i] = o.attachStiff + (o.attachSoft - o.attachStiff) * soft[i] * soft[i];
  };
  setOptions({});

  // Stretch along every edge; bend between the two vertices opposite a shared edge.
  const opposite = new Map();
  const stretch = [];
  const bendPairs = [];
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[t + k], b = index[t + (k + 1) % 3], c = index[t + (k + 2) % 3];
      const key = a < b ? a * n + b : b * n + a;
      const seen = opposite.get(key);
      if (seen === undefined) { opposite.set(key, c); stretch.push(a, b); }
      else if (seen >= 0 && seen !== c) { bendPairs.push(seen, c); opposite.set(key, -1); } // a third face on an edge is ignored
    }
  }
  const lengths = (pairs) => Float32Array.from({ length: pairs.length / 2 }, (_, i) =>
    Math.hypot(...[0, 1, 2].map((a) => rest[pairs[2 * i] * 3 + a] - rest[pairs[2 * i + 1] * 3 + a])));
  const stretchLen = lengths(stretch);
  const bendLen = lengths(bendPairs);

  // `a` is compliance / h^2. One pass per substep, small steps rather than many iterations.
  const solve = (pairs, len, a) => {
    for (let i = 0; i < len.length; i++) {
      const pi = pairs[2 * i], pj = pairs[2 * i + 1], wi = free[pi], wj = free[pj], w = wi + wj;
      if (!w) continue;
      const i3 = pi * 3, j3 = pj * 3;
      const dx = x[i3] - x[j3], dy = x[i3 + 1] - x[j3 + 1], dz = x[i3 + 2] - x[j3 + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const s = (len[i] - d) / (d * (w + a));
      x[i3] += dx * s * wi; x[i3 + 1] += dy * s * wi; x[i3 + 2] += dz * s * wi;
      x[j3] -= dx * s * wj; x[j3 + 1] -= dy * s * wj; x[j3 + 2] -= dz * s * wj;
    }
  };

  // Advance by `dt` seconds. `target` holds where each particle is attached (same layout as `x`);
  // `wind` is an extra +z acceleration, scaled by softness so only loose cloth catches it.
  const last = new Float32Array(n * 3); // the targets as of the previous step
  let primed = false;
  const step = (dt, target, wind = 0) => {
    if (!primed) { last.set(target); primed = true; }
    const { substeps, gravity } = o, h = dt / substeps, ih2 = 1 / (h * h), damp = Math.max(0, 1 - o.damping * h);
    for (let s = 0; s < substeps; s++) {
      const f = (s + 1) / substeps; // how far along from the old targets to the new ones
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        p[k] = x[k]; p[k + 1] = x[k + 1]; p[k + 2] = x[k + 2];
        if (!free[i]) {
          x[k] = last[k] + (target[k] - last[k]) * f;
          x[k + 1] = last[k + 1] + (target[k + 1] - last[k + 1]) * f;
          x[k + 2] = last[k + 2] + (target[k + 2] - last[k + 2]) * f;
          continue;
        }
        v[k + 1] -= gravity * h;
        v[k + 2] += wind * soft[i] * h;
        x[k] += v[k] * h; x[k + 1] += v[k + 1] * h; x[k + 2] += v[k + 2] * h;
      }
      solve(stretch, stretchLen, 0);
      solve(bendPairs, bendLen, o.bend * ih2);
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (!free[i]) continue;
        const a = 1 + alpha[i] * ih2;
        let d2 = 0;
        for (let c = 0; c < 3; c++) {
          const goal = last[k + c] + (target[k + c] - last[k + c]) * f;
          x[k + c] -= (x[k + c] - goal) / a;
          d2 += (x[k + c] - goal) ** 2;
        }
        const reach = o.stray && d2 > o.stray * o.stray ? o.stray / Math.sqrt(d2) : 1; // the leash
        for (let c = 0; c < 3; c++) {
          const goal = last[k + c] + (target[k + c] - last[k + c]) * f;
          x[k + c] = goal + (x[k + c] - goal) * reach;
          const along = (target[k + c] - last[k + c]) / dt; // the target's own velocity
          v[k + c] = along + ((x[k + c] - p[k + c]) / h - along) * damp;
        }
      }
    }
    last.set(target);
  };

  return { x, v, step, setOptions, options: o };
}
