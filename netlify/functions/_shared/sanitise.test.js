import { describe, expect, it } from "vitest";
import { sanitiseCustomText } from "./sanitise.js";

describe("sanitiseCustomText", () => {
  it("trims and accepts 2 to 15 characters", () => {
    expect(sanitiseCustomText("  ab  ")).toEqual({ ok: true, text: "ab" });
    expect(sanitiseCustomText("123456789012345").ok).toBe(true);
  });

  it("rejects empty, too short and too long text", () => {
    for (const bad of [undefined, "", "   ", "a", " a ", "1234567890123456"]) {
      expect(sanitiseCustomText(bad).ok).toBe(false);
    }
  });

  it("allows letters, numbers, accents and spaces", () => {
    for (const ok of ["café", "Ünï", "route 66", "a b", "42abc"]) {
      expect(sanitiseCustomText(ok).ok).toBe(true);
    }
  });

  it("allows everyday punctuation and makes apostrophes curly", () => {
    for (const ok of ["you ok?", "no.", "no, you", "hi!!", "mum & dad", "x-y-z", "?!", "sh*t happens", "*sigh*", "!@#$%^&*()", "#1 (100%)", "$5 @ 3^2", "1+1=3", "+=-_`~", ":) <3", "24/7", ':;"/\\|<>[]{}']) {
      expect(sanitiseCustomText(ok)).toEqual({ ok: true, text: ok });
    }
    expect(sanitiseCustomText("don't")).toEqual({ ok: true, text: "don’t" });
    expect(sanitiseCustomText("don’t")).toEqual({ ok: true, text: "don’t" });
  });

  it("takes the curly quotes phones type", () => {
    expect(sanitiseCustomText("“hi”")).toEqual({ ok: true, text: '"hi"' });
    expect(sanitiseCustomText("‘cause")).toEqual({ ok: true, text: "’cause" });
  });

  it("joins an accent typed as a separate mark", () => {
    expect(sanitiseCustomText("cafe\u0301")).toEqual({ ok: true, text: "caf\u00e9" });
  });

  it("rejects other alphabets and styled letters", () => {
    for (const bad of ["你好", "привет", "γεια", "مرحبا", "नमस्ते", "𝓱𝓲", "٤٢"]) {
      expect(sanitiseCustomText(bad).ok).toBe(false);
    }
  });

  it("rejects emoji and every other symbol", () => {
    for (const bad of ["hi 😀", "👍🏽 ok", "🇦🇺 aus", "I ❤️ it", "1️⃣ one", "© me", "a×b", "a÷b", "hi\u200b", "a\nb"]) {
      expect(sanitiseCustomText(bad).ok).toBe(false);
    }
  });
});
