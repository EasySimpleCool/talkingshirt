import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orderStatus, weekStart } from "../functions/_shared/orders.js";

const shirt = { id: "cs_shirt", metadata: { Text: "hi" } };
let env;
let pages; // what Stripe's list answers, one page per call

beforeEach(() => {
  env = { STRIPE_SECRET_KEY: "sk_test_x", MAX_ORDERS_PER_WEEK: "3" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  pages = [{ data: [], has_more: false }];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(pages.shift())));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("weekStart", () => {
  const iso = (now) => new Date(weekStart(new Date(now)) * 1000).toISOString();

  it("is Monday 00:00 in Melbourne, even when it's still Sunday in UTC", () => {
    expect(iso("2024-12-08T21:00:00Z")).toBe("2024-12-08T13:00:00.000Z"); // Monday 08:00
    expect(iso("2024-12-08T12:59:00Z")).toBe("2024-12-01T13:00:00.000Z"); // Sunday 23:59
  });

  it("follows daylight saving within the week", () => {
    // Clocks went forward on Sunday 4 October 2026; that week's Monday was still UTC+10.
    expect(iso("2026-10-04T05:00:00Z")).toBe("2026-09-27T14:00:00.000Z");
    expect(iso("2026-10-05T05:00:00Z")).toBe("2026-10-04T13:00:00.000Z");
  });

  it("works in UTC, which has no offset to read", () => {
    env.ORDER_TIMEZONE = "UTC";
    expect(iso("2024-12-11T00:00:00Z")).toBe("2024-12-09T00:00:00.000Z");
  });
});

describe("orderStatus", () => {
  it("counts this week's completed shirt checkouts, and nothing else in the account", async () => {
    pages = [{ data: [shirt, { id: "cs_link", metadata: {} }], has_more: false }];
    expect(await orderStatus()).toEqual({ closed: null, remaining: 2 });
    const query = new URL(fetch.mock.calls[0][0]).searchParams;
    expect(query.get("status")).toBe("complete");
    expect(query.get("created[gte]")).toBe(String(weekStart()));
  });

  it("counts orders from before the text was renamed", async () => {
    pages = [{ data: [shirt, { id: "cs_old", metadata: { custom_text: "hi" } }], has_more: false }];
    expect((await orderStatus()).remaining).toBe(1);
  });

  it("reads every page", async () => {
    pages = [{ data: [shirt, shirt], has_more: true }, { data: [shirt], has_more: false }];
    expect(await orderStatus()).toEqual({ closed: "sold_out", remaining: 0 });
    expect(fetch.mock.calls[1][0]).toContain("starting_after=cs_shirt");
  });

  it("stays at zero when the limit is lowered below what's sold", async () => {
    env.MAX_ORDERS_PER_WEEK = "1";
    pages = [{ data: [shirt, shirt], has_more: false }];
    expect(await orderStatus()).toEqual({ closed: "sold_out", remaining: 0 });
  });

  it("never asks Stripe when paused or without a limit", async () => {
    env.ORDERS_DISABLED = "true";
    expect((await orderStatus()).closed).toBe("paused");
    env = {};
    expect(await orderStatus()).toEqual({ closed: null, remaining: null });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("takes 0 as sold out, and says so when the limit isn't a number", async () => {
    env.MAX_ORDERS_PER_WEEK = "0";
    expect((await orderStatus()).closed).toBe("sold_out");
    env.MAX_ORDERS_PER_WEEK = "ten";
    expect((await orderStatus()).remaining).toBe(null);
    expect(console.error).toHaveBeenCalled();
  });

  it("stays open when Stripe can't be counted", async () => {
    fetch.mockResolvedValue(new Response("{}", { status: 500 }));
    expect(await orderStatus()).toEqual({ closed: null, remaining: null });
  });
});
