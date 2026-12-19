import { describe, expect, it } from "vitest";
import home from "../edge-functions/home.js";

const origin = `<div class="stage" data-section="md"></div><button class="button type-medium" type="submit">Order | $1</button>`;
const render = async (query = "") => {
  const context = { next: async () => new Response(origin, { headers: { "content-type": "text/html" } }) };
  return (await home(new Request(`https://shop.test/${query}`), context)).text();
};

describe("home edge function", () => {
  it("puts the charged price on the order button", async () => {
    expect(await render()).toContain(">Order | $23</button>");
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
