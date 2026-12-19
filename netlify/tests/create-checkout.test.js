import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import checkout, { config } from "../functions/create-checkout.js";

const stripe = vi.hoisted(() => ({
  checkout: { sessions: { list: vi.fn(), create: vi.fn(), expire: vi.fn() } },
}));
vi.mock("stripe", () => ({ default: vi.fn(function () { return stripe; }) }));

let env;
let open; // Stripe's open sessions

beforeEach(() => {
  env = { STRIPE_SECRET_KEY: "sk_test_x", URL: "https://shop.test", GH_ORDERS_REPO: "o/r", GH_TOKEN: "t" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  open = [];
  stripe.checkout.sessions.list.mockImplementation(async () => ({ data: open }));
  stripe.checkout.sessions.create.mockResolvedValue({ id: "cs_test_new", url: "https://checkout.stripe.test/pay" });
  stripe.checkout.sessions.expire.mockResolvedValue({});
  // GitHub, only read when a cap is set: an empty orders log.
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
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
  it("opens a Stripe checkout and remembers it in a cookie", async () => {
    const res = await checkout(post(valid));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://checkout.stripe.test/pay");
    expect(res.headers.get("set-cookie")).toMatch(/^ts_checkout=cs_test_new; .*HttpOnly.*Secure/);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { size: "Large", custom_text: "hello" } }),
    );
  });

  it("rejects bad input before spending a GitHub or Stripe call", async () => {
    env.MAX_ORDERS_TOTAL = "5";
    expect(errorOf(await checkout(post({ size: "Huge", text: "hello" })))).toBe("size");
    expect(errorOf(await checkout(post({ size: "Large", text: "hi" })))).toBe("text");
    expect(errorOf(await checkout(new Request("https://shop.test/api/create-checkout")))).toBe("method");
    expect(fetch).not.toHaveBeenCalled();
    expect(stripe.checkout.sessions.list).not.toHaveBeenCalled();
  });

  it("is paused by the kill switch", async () => {
    env.ORDERS_DISABLED = "true";
    expect(errorOf(await checkout(post(valid)))).toBe("paused");
  });

  it("holds the last shirts for open checkouts", async () => {
    env.MAX_ORDERS_TOTAL = "2";
    open = [{ id: "cs_test_a" }, { id: "cs_test_b" }];
    expect(errorOf(await checkout(post(valid)))).toBe("held");
    open = [{ id: "cs_test_a" }];
    expect((await checkout(post(valid))).headers.get("location")).toBe("https://checkout.stripe.test/pay");
  });

  it("releases the buyer's own earlier checkout so a retry isn't blocked by it", async () => {
    env.MAX_ORDERS_TOTAL = "1";
    open = [{ id: "cs_test_old" }];
    stripe.checkout.sessions.expire.mockImplementation(async () => { open = []; });

    expect(errorOf(await checkout(post(valid)))).toBe("held"); // no cookie: someone else's

    open = [{ id: "cs_test_old" }];
    const res = await checkout(post(valid, { cookie: "a=b; ts_checkout=cs_test_old" }));
    expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_test_old");
    expect(res.headers.get("location")).toBe("https://checkout.stripe.test/pay");
  });

  it("carries on when the earlier checkout was already paid or expired", async () => {
    stripe.checkout.sessions.expire.mockRejectedValue(new Error("not open"));
    const res = await checkout(post(valid, { cookie: "ts_checkout=cs_test_old" }));
    expect(res.headers.get("location")).toBe("https://checkout.stripe.test/pay");
  });

  it("is the path the page's form posts to, and is rate limited", () => {
    const page = readFileSync("public/index.html", "utf8");
    expect(page).toContain(`action="${config.path}"`);
    expect(config.rateLimit.windowLimit).toBeGreaterThan(0);
  });

  it("declares its path as a string literal, which is all Netlify reads from the config", () => {
    const source = readFileSync("netlify/functions/create-checkout.js", "utf8");
    expect(source).toMatch(/export const config = \{\s*path: "\/[^"]+",/);
  });
});
