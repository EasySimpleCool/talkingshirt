import { describe, expect, it } from "vitest";
import { buildShell, smoothShirt } from "../public/js/shirt-shell.js";
import { joinSeams, openLoops } from "../public/js/clo-shirt.js";
import { readShirt } from "./model/shirt-pieces.mjs";

const bbox = (p) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[i + a]); hi[a] = Math.max(hi[a], p[i + a]); }
  return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
};

// The shell is built from the shipped Thin shirt, so the tests run against the real asset.
const shirt = await readShirt("public/assets/models/shirt.glb");
const thickness = 0.002, segments = 6;
const shell = buildShell(shirt.position, shirt.index, undefined, { thickness, segments });

describe("thick shell", () => {
  it("finds the four open loops", () => {
    expect(shell.loopCount).toBe(4); // neck, hem, two sleeve ends
  });

  it("closes the mesh: outer + inner + rim have no open edges", () => {
    const nR = shell.nRender;
    const position = Float32Array.from([...shirt.position, ...shell.innerPosition, ...shell.rimPosition]);
    const index = [
      ...shirt.index,
      ...Array.from(shell.innerIndex, (v) => v + nR),
      ...Array.from(shell.rimIndex, (v) => v + 2 * nR),
    ];
    const sim = joinSeams(position, Uint32Array.from(index));
    expect(openLoops(sim.index).loops).toHaveLength(0); // watertight
  });

  it("puts the inner layer `thickness` in from the outer", () => {
    for (const i of [0, 137, 999, shell.nRender - 1]) {
      const dx = shirt.position[i * 3] - shell.innerPosition[i * 3];
      const dy = shirt.position[i * 3 + 1] - shell.innerPosition[i * 3 + 1];
      const dz = shirt.position[i * 3 + 2] - shell.innerPosition[i * 3 + 2];
      expect(Math.hypot(dx, dy, dz)).toBeCloseTo(thickness, 5);
    }
  });

  it("has about 2x the vertices plus the rim", () => {
    const rimVerts = shell.rimPosition.length / 3;
    expect(shell.innerPosition.length / 3).toBe(shell.nRender);
    expect(rimVerts).toBeGreaterThan(0);
    expect(rimVerts % (segments + 1)).toBe(0); // whole columns of (segments+1)
  });
});

describe("smoothShirt (Taubin)", () => {
  it("keeps every vertex and barely shrinks the shirt", () => {
    const before = Float32Array.from(shirt.position);
    const sz0 = bbox(before);
    const pos = Float32Array.from(shirt.position);
    smoothShirt(pos, shirt.index, { iterations: 5 });
    expect(pos.length).toBe(before.length); // same vertex count
    const sz1 = bbox(pos);
    for (let a = 0; a < 3; a++) expect(sz1[a]).toBeGreaterThan(sz0[a] * 0.95); // Taubin doesn't deflate it
    let moved = 0;
    for (let i = 0; i < pos.length; i++) if (Math.abs(pos[i] - before[i]) > 1e-5) moved++;
    expect(moved).toBeGreaterThan(0); // it actually smooths
  });
});
