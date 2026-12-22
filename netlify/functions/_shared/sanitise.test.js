import { describe, expect, it } from "vitest";
import { sanitiseCustomText } from "./sanitise.js";

describe("sanitiseCustomText", () => {
  it("trims and accepts 2 to 12 characters", () => {
    expect(sanitiseCustomText("  ab  ")).toEqual({ ok: true, text: "ab" });
    expect(sanitiseCustomText("123456789012").ok).toBe(true);
  });

  it("rejects empty, too short and too long text", () => {
    for (const bad of [undefined, "", "   ", "a", " a ", "1234567890123"]) {
      expect(sanitiseCustomText(bad).ok).toBe(false);
    }
  });

  it("allows letters, numbers, accents and spaces", () => {
    for (const ok of ["café", "Ünï", "route 66", "a b", "42abc"]) {
      expect(sanitiseCustomText(ok).ok).toBe(true);
    }
  });

  it("rejects emoji and every symbol", () => {
    for (const bad of ["hi 😀", "👍🏽 ok", "🇦🇺 aus", "I ❤️ it", "1️⃣ one", "#123", "© me", "a*b*c", "hi!!", "x-y-z"]) {
      expect(sanitiseCustomText(bad).ok).toBe(false);
    }
  });
});
