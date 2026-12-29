import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import checkout, { config } from "../functions/create-checkout.js";
import { ALLOWED_TEXT, MAX_TEXT_LENGTH } from "../functions/_shared/constants.js";

const stripe = vi.hoisted(() => ({
  checkout: { sessions: { create: vi.fn(), expire: vi.fn() } },
}));
vi.mock("stripe", () => ({ default: vi.fn(function () { return stripe; }) }));

let env;
let paid; // how many shirts Stripe lists as paid this week
let open; // how many are in unpaid checkouts

beforeEach(() => {
  env = { STRIPE_SECRET_KEY: "sk_test_x", URL: "https://shop.test" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  paid = 0;
  open = 0;
  vi.stubGlobal("fetch", vi.fn(async (url) => {
    const count = new URL(url).searchParams.get("status") === "open" ? open : paid;
    return Response.json({ data: Array(count).fill({ metadata: { Text: "hi" } }), has_more: false });
  }));
  stripe.checkout.sessions.expire.mockResolvedValue({});
  stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_test_new", url: "https://checkout.stripe.test/pay" });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const post = (fields, headers = {}) =>
  new Request("https://shop.test/api/create-checkout", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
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
      expect.objectContaining({ metadata: { Text: "hello", Size: "Large" } }),
    );
  });

  it("is closed by the pause switch and by the weekly limit", async () => {
    env.ORDERS_DISABLED = "true";
    expect(errorOf(await checkout(post(valid)))).toBe("paused");
    delete env.ORDERS_DISABLED;
    env.MAX_ORDERS_PER_WEEK = "2";
    paid = 2;
    expect(errorOf(await checkout(post(valid)))).toBe("sold_out");
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("holds the last shirts for open checkouts", async () => {
    env.MAX_ORDERS_PER_WEEK = "3";
    paid = 1;
    open = 2;
    expect(errorOf(await checkout(post(valid)))).toBe("held");
    open = 1;
    expect((await checkout(post(valid))).headers.get("location")).toBe("https://checkout.stripe.test/pay");
  });

  it("releases the buyer's own earlier checkout so a retry isn't blocked by it", async () => {
    env.MAX_ORDERS_PER_WEEK = "1";
    open = 1;
    stripe.checkout.sessions.expire.mockImplementation(async () => { open = 0; });
    expect(errorOf(await checkout(post(valid)))).toBe("held"); // no cookie: someone else's

    const res = await checkout(post(valid, { cookie: "a=b; ts_checkout=cs_test_old" }));
    expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_test_old");
    expect(res.headers.get("location")).toBe("https://checkout.stripe.test/pay");
    expect(res.headers.get("set-cookie")).toMatch(/^ts_checkout=cs_test_new; .*HttpOnly.*Secure/);
  });

  it("rejects bad input before spending a Stripe call", async () => {
    env.MAX_ORDERS_PER_WEEK = "5";
    expect(errorOf(await checkout(post({ size: "Huge", text: "hello" })))).toBe("size");
    expect(errorOf(await checkout(post({ size: "Large", text: "h" })))).toBe("text");
    expect(errorOf(await checkout(new Request("https://shop.test/api/create-checkout")))).toBe("method");
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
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
    expect(page).toContain(`const DISALLOWED = /[^${cls}]/g;`);
    const sheet = readFileSync(new URL("../../.claude/skills/vinyl-sheet/sheet.js", import.meta.url), "utf8");
    expect(sheet).toContain(`!${ALLOWED_TEXT}.test(o.text`);
  });

  it("declares its path as a string literal, which is all Netlify reads from the config", () => {
    const source = readFileSync("netlify/functions/create-checkout.js", "utf8");
    expect(source).toMatch(/export const config = \{\s*path: "\/[^"]+",/);
  });
});
