import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import checkout, { config } from "../functions/create-checkout.js";
import { ALLOWED_TEXT, MAX_TEXT_LENGTH } from "../functions/_shared/constants.js";

const stripe = vi.hoisted(() => ({
  checkout: { sessions: { create: vi.fn() } },
}));
vi.mock("stripe", () => ({ default: vi.fn(function () { return stripe; }) }));

let env;

beforeEach(() => {
  env = { STRIPE_SECRET_KEY: "sk_test_x", URL: "https://shop.test" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_test_new", url: "https://checkout.stripe.test/pay" });
});

afterEach(() => {
  vi.clearAllMocks();
});

const post = (fields) =>
  new Request("https://shop.test/api/create-checkout", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
const valid = { size: "Large", text: "hello" };
const errorOf = (res) => new URL(res.headers.get("location")).searchParams.get("checkout_error");

describe("create-checkout", () => {
  it("opens a Stripe checkout", async () => {
    const res = await checkout(post(valid));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://checkout.stripe.test/pay");
    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { size: "Large", custom_text: "hello" } }),
    );
  });

  it("rejects bad input before spending a Stripe call", async () => {
    expect(errorOf(await checkout(post({ size: "Huge", text: "hello" })))).toBe("size");
    expect(errorOf(await checkout(post({ size: "Large", text: "hi" })))).toBe("text");
    expect(errorOf(await checkout(new Request("https://shop.test/api/create-checkout")))).toBe("method");
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("sends the buyer back with an error when Stripe isn't configured", async () => {
    delete env.STRIPE_SECRET_KEY;
    expect(errorOf(await checkout(post(valid)))).toBe("server");
  });

  it("is the path the page's form posts to, and is rate limited", () => {
    const page = readFileSync("public/index.html", "utf8");
    expect(page).toContain(`action="${config.path}"`);
    expect(config.rateLimit.windowLimit).toBeGreaterThan(0);
  });

  it("checks the same text rules as the page, so a buyer is never bounced for text the page allowed", () => {
    const page = readFileSync("public/index.html", "utf8");
    expect(page).toContain(`maxlength="${MAX_TEXT_LENGTH}"`);
    // ALLOWED_TEXT is ^[class]+$; the page strips anything outside the same class.
    const cls = ALLOWED_TEXT.source.match(/^\^\[(.+)\]\+\$$/)[1];
    expect(page).toContain(`const DISALLOWED = /[^${cls}]/gu;`);
  });

  it("declares its path as a string literal, which is all Netlify reads from the config", () => {
    const source = readFileSync("netlify/functions/create-checkout.js", "utf8");
    expect(source).toMatch(/export const config = \{\s*path: "\/[^"]+",/);
  });
});
