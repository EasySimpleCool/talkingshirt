import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import confirmed from "../functions/order-confirmed.js";

const stripe = vi.hoisted(() => ({ checkout: { sessions: { retrieve: vi.fn() } } }));
vi.mock("stripe", () => ({ default: vi.fn(function () { return stripe; }) }));

beforeEach(() => {
  globalThis.Netlify = { env: { get: (k) => ({ STRIPE_SECRET_KEY: "sk_test_x" })[k] } };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-04T03:00:00Z")); // 14:00 on 4 March in Melbourne
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const page = async (sessionId) => {
  const url = `https://shop.test/success.html${sessionId ? `?session_id=${sessionId}` : ""}`;
  return (await confirmed(new Request(url))).text();
};

describe("order-confirmed", () => {
  it("says the shirt is on the way for a delivery order", async () => {
    stripe.checkout.sessions.retrieve.mockResolvedValue({ shipping_cost: { amount_total: 1000 } });
    const html = await page("cs_test_1");
    expect(html).toContain("your sh*rt is on the way");
    expect(html).not.toContain("hand it over");
  });

  it("says how pickup works for a free-shipping order", async () => {
    stripe.checkout.sessions.retrieve.mockResolvedValue({ shipping_cost: { amount_total: 0 } });
    const html = await page("cs_test_1");
    expect(html).toContain("hand it over");
    expect(html).not.toContain("on the way");
  });

  it("falls back to the delivery message without a session", async () => {
    expect(await page()).toContain("on the way");
  });

  it("dates the confirmation today in the shop's time zone, not the day it was written", async () => {
    stripe.checkout.sessions.retrieve.mockResolvedValue({ shipping_cost: { amount_total: 1000 } });
    const html = await page("cs_test_1");
    expect(html).toContain('datetime="2027-03-04"><!--ORDER_DATE-->04/03/27');
    expect(html).not.toContain("02/12/26");
  });
});
