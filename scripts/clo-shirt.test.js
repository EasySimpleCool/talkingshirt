import { describe, expect, it } from "vitest";
import { joinSeams, openLoops, seamProblems, syncRender } from "../public/js/clo-shirt.js";
import { readShirt } from "./model/shirt-pieces.mjs";

// Two unit quads side by side, as CLO exports them: each piece owns its vertices, so the shared
// edge (x = 1) is stored twice.
const position = () => Float32Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0]);
const index = Uint16Array.from([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);

describe("joinSeams", () => {
  it("joins the doubled seam into one edge", () => {
    const sim = joinSeams(position(), index);
    expect(sim.rest.length / 3).toBe(6);
    expect(sim.map[1]).toBe(sim.map[4]);
    expect(sim.map[2]).toBe(sim.map[7]);
    expect(openLoops(sim.index).loops).toHaveLength(1); // two joined quads are one open sheet
  });

  it("leaves pieces that don't touch apart", () => {
    const apart = position().map((v, i) => (i >= 12 && i % 3 === 0 ? v + 0.5 : v));
    expect(joinSeams(apart, index).rest.length / 3).toBe(8);
  });
});

describe("syncRender", () => {
  it("copies the simulated positions through the map", () => {
    const sim = joinSeams(position(), index);
    const x = sim.rest.map((v) => v + 10);
    const render = new Float32Array(position().length);
    syncRender(x, sim.map, render);
    for (let i = 0; i < sim.map.length; i++) expect([...render.slice(i * 3, i * 3 + 3)]).toEqual([...x.slice(sim.map[i] * 3, sim.map[i] * 3 + 3)]);
  });
});

describe("seamProblems", () => {
  it("says what is wrong when the seams don't make a shirt", () => {
    const problems = seamProblems(joinSeams(position(), index).index);
    expect(problems[0]).toContain("1 open edge loops, expected 4");
    expect(problems.at(-1)).toContain("particle distance");
  });
});

// The export contract, checked on the shipped file (docs/3d-shirt.md, "Exporting from CLO").
describe("public/assets/models/shirt.glb", () => {
  it("is a shirt the page can use as exported", async () => {
    const { position: p, index: i } = await readShirt("public/assets/models/shirt.glb");
    const sim = joinSeams(p, i);
    expect(seamProblems(sim.index)).toEqual([]);

    const range = (axis) => {
      const values = Array.from({ length: p.length / 3 }, (_, v) => p[v * 3 + axis]);
      return [Math.min(...values), Math.max(...values)];
    };
    const [minX, maxX] = range(0), [minY, maxY] = range(1), [minZ, maxZ] = range(2);
    expect(maxY - minY).toBeGreaterThan(0.6); // metres, not centimetres
    expect(maxY - minY).toBeLessThan(1);
    // Centred on the avatar, where the pages turn the shirt (about x = 0, z = 0). The height doesn't matter.
    expect(Math.abs(minX + maxX) / 2).toBeLessThan(0.02);
    expect(Math.abs(minZ + maxZ) / 2).toBeLessThan(0.05);
    expect(sim.rest.length / 3).toBeLessThanOrEqual(6000); // the solver's budget

    // The front faces +Z: the neck opening (the highest open loop) dips lowest on the +Z side.
    const loops = openLoops(sim.index).loops;
    const top = (loop) => Math.max(...loop.map((v) => sim.rest[v * 3 + 1]));
    const neck = loops.sort((a, b) => top(b) - top(a))[0];
    const lowest = neck.reduce((best, v) => (sim.rest[v * 3 + 1] < sim.rest[best * 3 + 1] ? v : best), neck[0]);
    expect(sim.rest[lowest * 3 + 2]).toBeGreaterThan((minZ + maxZ) / 2);
  });
});
