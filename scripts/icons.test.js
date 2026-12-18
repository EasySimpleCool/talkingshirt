import { describe, expect, it } from "vitest";
import { symbol } from "./icons.mjs";

const svg = (inner, viewBox = "0 0 24 24") =>
  `<svg width="24" height="24" viewBox="${viewBox}" fill="none" xmlns="http://www.w3.org/2000/svg">\n${inner}\n</svg>`;

describe("symbol", () => {
  it("turns a Figma export into a recolourable symbol without layer ids", () => {
    const out = symbol("ball", svg('<g id="ball">\n<path id="Style" d="M0 0Z" fill="#424242"/>\n</g>'));
    expect(out).toBe('<symbol id="icon-ball" viewBox="0 0 24 24"><g><path d="M0 0Z" fill="currentColor"/></g></symbol>');
  });

  it("keeps fill none and existing currentColor", () => {
    const out = symbol("x", svg('<path d="M0 0Z" fill="none"/><path d="M1 1Z" fill="currentColor"/>'));
    expect(out).toContain('fill="none"');
    expect(out).toContain('d="M1 1Z" fill="currentColor"');
  });

  it("rejects an export cropped to the glyph", () => {
    expect(() => symbol("arrow", svg('<path d="M0 0Z" fill="#000"/>', "0 0 10 16"))).toThrow(/viewBox/);
  });

  it("rejects the component's full-size background rectangle", () => {
    const withBackground = svg('<rect width="24" height="24" fill="#E5E5E5"/>\n<path d="M0 0Z" fill="#000"/>');
    expect(() => symbol("x", withBackground)).toThrow(/background rectangle/);
  });

  it("rejects strokes and unsupported elements", () => {
    expect(() => symbol("x", svg('<path d="M0 0" stroke="#000"/>'))).toThrow(/strokes/);
    expect(() => symbol("x", svg("<defs></defs>"))).toThrow(/defs/);
  });
});
