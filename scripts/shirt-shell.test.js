import { describe, expect, it } from "vitest";
import { buildShell } from "../public/js/shirt-shell.js";
import { joinSeams, openLoops } from "../public/js/clo-shirt.js";
import { readShirt } from "./model/shirt-pieces.mjs";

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
