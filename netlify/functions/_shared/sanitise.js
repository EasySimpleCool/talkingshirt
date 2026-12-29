import { ALLOWED_TEXT, MAX_TEXT_LENGTH, MIN_TEXT_LENGTH } from "./constants.js";

/**
 * Trim and validate custom chest text from checkout payload. Apostrophes
 * become curly and double quotes straight, so every shirt prints the same ones.
 * @param {unknown} rawText
 * @returns {{ ok: true, text: string } | { ok: false, error: string }}
 */
export function sanitiseCustomText(rawText) {
  const text = typeof rawText === "string" ? rawText.normalize("NFC").replace(/['‘]/g, "’").replace(/[“”]/g, '"').trim() : "";

  if (text.length === 0) {
    return { ok: false, error: "Custom text is required" };
  }
  if (!ALLOWED_TEXT.test(text)) {
    return { ok: false, error: "Custom text can only use English letters, numbers, spaces and keyboard symbols" };
  }
  if (text.length < MIN_TEXT_LENGTH) {
    return { ok: false, error: "Custom text is too short" };
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: "Custom text is too long" };
  }

  return { ok: true, text };
}
