import { describe, expect, it } from "vitest";
import { createTrims } from "../public/js/trims.js";

// One shirt triangle in the XY plane, and three trim points bound to it: one on the triangle,
// one past its edge in the plane, and one off its face.
const shirt = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const index = new Uint32Array([0, 1, 2]);
const bindTri = new Float32Array([0, 0, 0]);
const bindBary = new Float32Array([1 / 3, 1 / 3, 1 / 3, 0.5, 0.5, 0, 1, 0, 0]);
// offsets in the triangle's frame: e1 along edge ab (+X here), e2 = e3 x e1 (+Y), e3 the normal (+Z)
const bindOff = new Float32Array([0, 0, 0, 0, -0.1, 0, 0, 0, 0.05]);

const rebuilt = (pos) => {
  const out = new Float32Array(9);
  createTrims(pos, index, bindTri, bindBary, bindOff, out).update();
  return out;
};

describe("createTrims", () => {
  it("rebuilds the bound points at rest", () => {
    const out = rebuilt(shirt);
    expect([...out].map((v) => +v.toFixed(5))).toEqual([1 / 3, 1 / 3, 0, 0.5, -0.1, 0, 0, 0, 0.05].map((v) => +v.toFixed(5)));
  });

  it("follows a moved and turned triangle rigidly", () => {
    // turn the triangle 90 degrees about Y and lift it 2 units
    const moved = new Float32Array(9);
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = [shirt[i * 3], shirt[i * 3 + 1], shirt[i * 3 + 2]];
      moved.set([z, y + 2, -x], i * 3);
    }
    const a = rebuilt(shirt), b = rebuilt(moved);
    for (let i = 0; i < 3; i++) {
      expect(b[i * 3]).toBeCloseTo(a[i * 3 + 2], 5);
      expect(b[i * 3 + 1]).toBeCloseTo(a[i * 3 + 1] + 2, 5);
      expect(b[i * 3 + 2]).toBeCloseTo(-a[i * 3], 5);
    }
  });

  it("keeps the offset off the face as the triangle stretches", () => {
    const stretched = new Float32Array([0, 0, 0, 2, 0, 0, 0, 1, 0]);
    const out = rebuilt(stretched);
    expect(out[8]).toBeCloseTo(0.05, 5); // still 5 cm above the face
    expect(out.every(Number.isFinite)).toBe(true);
  });
});
