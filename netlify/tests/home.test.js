import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let env;
let home; // a fresh copy per test: it keeps the order status for a minute
beforeEach(async () => {
  env = {};
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  vi.stubGlobal("fetch", vi.fn(async () =>
    Response.json({ data: Array(3).fill({ metadata: { Text: "hi" } }), has_more: false })));
  vi.resetModules();
  ({ default: home } = await import("../edge-functions/home.js"));
});
afterEach(() => vi.unstubAllGlobals());

const origin = `<div class="stage" data-section="md"></div><!--STOCK_LEFT--><button class="button type-medium" type="submit">Order | $1</button>`;
const render = async (query = "", fn = home) => {
  const context = { next: async () => new Response(origin, { headers: { "content-type": "text/html" } }) };
  return (await fn(new Request(`https://shop.test/${query}`), context)).text();
};

describe("home edge function", () => {
  it("puts the charged price on the order button", async () => {
    expect(await render()).toContain(">Order | $23</button>");
  });

  it("prints a price starting with 1 as a price, not as a replacement pattern", async () => {
    vi.resetModules();
    vi.doMock("../functions/_shared/constants.js", async (original) => ({ ...(await original()), UNIT_AMOUNT_CENTS: 1500 }));
    const { default: home15 } = await import("../edge-functions/home.js");
    vi.doUnmock("../functions/_shared/constants.js");
    expect(await render("", home15)).toContain('type="submit">Order | $15</button>');
  });

  it("shows no notice unless a checkout failed", async () => {
    expect(await render()).not.toContain("data-notice");
  });

  it("shows the checkout notice after a failed checkout", async () => {
    expect(await render("?checkout_error=stripe")).toContain('data-notice="Try again"');
  });

  it("shows what's left, asking Stripe once a minute", async () => {
    env.MAX_ORDERS_PER_WEEK = "10";
    expect(await render()).toContain(">7 Left</span>");
    await render();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("closes the button and says why on the shirt, over any checkout error", async () => {
    env.MAX_ORDERS_PER_WEEK = "3";
    const html = await render("?checkout_error=stripe");
    expect(html).toContain('data-notice="Sold out"');
    expect(html).toContain('type="submit" disabled>Sold out</button>');
    expect(html).not.toContain("Left");
  });

  it("says Paused when paused", async () => {
    env.ORDERS_DISABLED = "true";
    expect(await render()).toContain('type="submit" disabled>Paused</button>');
  });

  it("tells a buyer the last shirts are in other checkouts", async () => {
    expect(await render("?checkout_error=held")).toContain('data-notice="Back soon"');
  });

  it("has its placeholder in the page", () => {
    expect(readFileSync("public/index.html", "utf8")).toContain("<!--STOCK_LEFT-->");
  });

  it("leaves non-HTML responses alone", async () => {
    const asset = new Response("{}", { headers: { "content-type": "application/json" } });
    const res = await home(new Request("https://shop.test/"), { next: async () => asset });
    expect(res).toBe(asset);
  });
});
