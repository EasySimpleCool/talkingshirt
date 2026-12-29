import { describe, expect, it } from "vitest";
import { MAX_TURN, caretX, fitScale, springTo, turnGoal, viewOffset } from "../public/js/order-text.js";

describe("springTo", () => {
  // Run the spring from rest at 1 toward 0 and return every [x, v] along the way.
  const run = (dt, frames, rate = 12) => {
    const steps = [[1, 0]];
    for (let f = 0; f < frames; f++) steps.push(springTo(...steps.at(-1), 0, rate, dt));
    return steps;
  };

  it("starts gently, never overshoots and arrives", () => {
    const steps = run(1 / 60, 60);
    expect(1 - steps[1][0]).toBeLessThan(0.02); // an ease at the same rate would already have moved 18%
    for (const [x] of steps) expect(x).toBeGreaterThanOrEqual(0);
    expect(steps.at(-1)[0]).toBeLessThan(1e-3);
    expect(Math.abs(steps.at(-1)[1])).toBeLessThan(1e-2);
  });

  it("lands in the same place whatever the frame rate", () => {
    expect(run(1 / 30, 6).at(-1)[0]).toBeCloseTo(run(1 / 120, 24).at(-1)[0], 6);
  });
});

describe("turnGoal", () => {
  it("turns with the drag, further for the same drag on a smaller shirt", () => {
    expect(turnGoal(0, 55, 800)).toBeCloseTo(0.25); // 55px on an 800px square: 55 / (0.275 * 800) radians
    expect(turnGoal(0, -55, 800)).toBeCloseTo(-0.25); // dragging left turns it left
    expect(turnGoal(0.25, 55, 800)).toBeCloseTo(0.5); // a drag adds to where it was heading
    expect(turnGoal(0, 55, 400)).toBeCloseTo(0.5);
  });

  it("stops at 45° either way, so the back never shows", () => {
    expect(turnGoal(0, 5000, 800)).toBe(MAX_TURN);
    expect(turnGoal(0, -5000, 800)).toBe(-MAX_TURN);
    expect(turnGoal(MAX_TURN, 10, 800)).toBe(MAX_TURN);
    expect(MAX_TURN).toBeCloseTo(Math.PI / 4);
  });
});

describe("viewOffset", () => {
  it("shows the whole square, chest 27% down, when the canvas is the frame", () => {
    // The old setup: the canvas was the 900px square itself, slid down 23% so the centred chest sits at 27%.
    const square = { x: 0, y: 0, width: 900, height: 900 };
    const [fullW, fullH, x, y, w, h] = viewOffset(square, square, 0.27);
    expect([fullW, fullH, x, w, h]).toEqual([900, 900, 0, 900, 900]);
    expect(y).toBeCloseTo(207); // 0.23 * 900
  });

  it("draws only the canvas's window of a frame that is bigger than it", () => {
    // Zoomed in: a 4000px shirt square around a 1000x800 canvas. The chest row (27% down the frame, at
    // page y = -680 + 1080 = 400) must land on the camera's centre line (y = 2000 of 4000).
    const frame = { x: -1500, y: -680, width: 4000, height: 4000 };
    const canvas = { x: 0, y: 0, width: 1000, height: 800 };
    const [fullW, fullH, x, y, w, h] = viewOffset(frame, canvas, 0.27);
    expect([fullW, fullH, x, w, h]).toEqual([4000, 4000, 1500, 1000, 800]);
    expect(y + 400).toBeCloseTo(2000);
  });
});

// A fake measurer: every character is 10 wide (like a monospace font), so widths are easy to reason about.
const mono = (s) => s.length * 10;

describe("fitScale", () => {
  it("shrinks only a word wider than the print, to exactly its width", () => {
    expect(fitScale(200, 100)).toBe(0.5);
    expect(fitScale(100, 100)).toBe(1);
    expect(fitScale(40, 100)).toBe(1); // a short word is never blown up
    expect(fitScale(0, 100)).toBe(1); // an empty field
  });
});

describe("caretX", () => {
  it("places the caret from the centred word's left edge", () => {
    // "abcd" is 40 wide in a 100-wide canvas, so it starts at x = 30. The caret after "ab" is at 30 + 20.
    expect(caretX(mono, "abcd", 2, 100)).toBe(50);
  });

  it("puts the caret at the word's start and end", () => {
    expect(caretX(mono, "abcd", 0, 100)).toBe(30); // left edge of the centred word
    expect(caretX(mono, "abcd", 4, 100)).toBe(70); // right edge
  });

  it("centres the caret of an empty word", () => {
    expect(caretX(mono, "", 0, 100)).toBe(50);
  });

  it("clamps a caret index past the ends", () => {
    expect(caretX(mono, "abcd", 99, 100)).toBe(70);
    expect(caretX(mono, "abcd", -5, 100)).toBe(30);
  });
});
