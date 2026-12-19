import { describe, expect, it } from "vitest";
import { caretX } from "../public/js/order-text.js";

// A fake measurer: every character is 10 wide (like a monospace font), so widths are easy to reason about.
const mono = (s) => s.length * 10;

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
