import { describe, expect, it, vi } from "vitest";
import home from "../edge-functions/home.js";

const origin = `<div class="stage" data-section="md"></div><button class="button type-medium" type="submit">Order | $1</button>`;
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
    vi.doMock("../functions/_shared/constants.js", () => ({ UNIT_AMOUNT_CENTS: 1500 }));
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

  it("leaves non-HTML responses alone", async () => {
    const asset = new Response("{}", { headers: { "content-type": "application/json" } });
    const res = await home(new Request("https://shop.test/"), { next: async () => asset });
    expect(res).toBe(asset);
  });
});
