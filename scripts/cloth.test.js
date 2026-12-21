import { describe, expect, it } from "vitest";
import { createCloth } from "../public/js/cloth.js";

// A 10 x 10 vertex sheet in the XY plane: the top row is pinned and softness grows downward.
const N = 10;
const rest = new Float32Array(N * N * 3);
const soft = new Float32Array(N * N);
const index = [];
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
  rest.set([c * 0.05, 0.5 - r * 0.05, 0], (r * N + c) * 3);
  soft[r * N + c] = r / (N - 1);
}
for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {
  const a = r * N + c;
  index.push(a, a + 1, a + N, a + 1, a + N + 1, a + N);
}

const turnY = (arr, angle) => Float32Array.from(arr, (val, i) => {
  const k = i % 3, base = i - k, [px, pz] = [arr[base], arr[base + 2]];
  return k === 0 ? px * Math.cos(angle) + pz * Math.sin(angle) : k === 2 ? -px * Math.sin(angle) + pz * Math.cos(angle) : val;
});

describe("createCloth", () => {
  it("keeps pinned particles exactly on their targets", () => {
    const cloth = createCloth(rest, index, soft);
    const target = Float32Array.from(rest, (val, i) => (i % 3 === 0 ? val + 0.1 : val));
    cloth.step(1 / 60, target);
    for (let c = 0; c < N; c++) expect(cloth.x[c * 3]).toBeCloseTo(rest[c * 3] + 0.1, 5);
  });

  it("hangs close to its rest shape under gravity", () => {
    const cloth = createCloth(rest, index, soft);
    for (let f = 0; f < 120; f++) cloth.step(1 / 60, rest);
    let worst = 0;
    for (let i = 0; i < N * N; i++) worst = Math.max(worst, Math.hypot(cloth.x[i * 3] - rest[i * 3], cloth.x[i * 3 + 1] - rest[i * 3 + 1], cloth.x[i * 3 + 2] - rest[i * 3 + 2]));
    expect(worst).toBeLessThan(0.05);
  });

  it("lags more when its options are loosened while it runs", () => {
    const lagAfterTurn = (options) => {
      const cloth = createCloth(rest, index, soft);
      cloth.setOptions(options);
      for (let f = 0; f < 30; f++) cloth.step(1 / 60, rest);
      const turned = turnY(rest, 0.3);
      for (let f = 0; f < 4; f++) cloth.step(1 / 60, turned);
      const corner = (N * N - 1) * 3;
      return Math.hypot(...[0, 1, 2].map((a) => cloth.x[corner + a] - turned[corner + a]));
    };
    expect(lagAfterTurn({ attachSoft: 3e-2 })).toBeGreaterThan(lagAfterTurn({ attachSoft: 3e-4 }));
  });

  it("swings after a sudden turn, then settles without blowing up", () => {
    const cloth = createCloth(rest, index, soft);
    for (let f = 0; f < 60; f++) cloth.step(1 / 60, rest);
    const turned = turnY(rest, Math.PI / 2);
    cloth.step(1 / 60, turned);
    const early = Math.hypot(...[0, 1, 2].map((a) => cloth.x[(N * N - 1) * 3 + a] - turned[(N * N - 1) * 3 + a]));
    for (let f = 0; f < 240; f++) cloth.step(1 / 60, turned);
    expect(early).toBeGreaterThan(0.05); // the loose corner lags behind the turn
    expect(cloth.x.every(Number.isFinite)).toBe(true);
    const speed = cloth.v.reduce((s, val) => s + Math.abs(val), 0) / cloth.v.length;
    expect(speed).toBeLessThan(0.01);
  });

  it("never lets a particle stray further from its target than the leash", () => {
    const cloth = createCloth(rest, index, soft, { stray: 0.03 });
    for (let f = 0; f < 30; f++) cloth.step(1 / 60, rest);
    let worst = 0;
    for (let f = 0; f < 60; f++) { // shake it a quarter turn each way, three times a second
      const turned = turnY(rest, (Math.PI / 2) * Math.sin(f / 60 * 2 * Math.PI * 3));
      cloth.step(1 / 60, turned);
      for (let i = 0; i < N * N; i++) worst = Math.max(worst, Math.hypot(...[0, 1, 2].map((a) => cloth.x[i * 3 + a] - turned[i * 3 + a])));
    }
    expect(worst).toBeGreaterThan(0.029); // the shake does pull it to the end of the leash
    expect(worst).toBeLessThan(0.0301);
  });
});
