import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import home from "../edge-functions/home.js";

let env;
beforeEach(() => {
  env = {};
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-04T03:00:00Z")); // 14:00 on 4 March in Melbourne
});
afterEach(() => vi.useRealTimers());

const origin = `<div class="stage" data-section="md"></div><!--ORDER_STATE_POST--><!--STOCK_LEFT--><button class="button type-medium" type="submit">Order | $23</button>`;
const render = async (query = "") => {
  const context = { next: async () => new Response(origin, { headers: { "content-type": "text/html" } }) };
  return (await home(new Request(`https://shop.test/${query}`), context)).text();
};

describe("home edge function", () => {
  it("dates the paused post today, not the day it was written", async () => {
    env.ORDERS_DISABLED = "true";
    const html = await render();
    expect(html).toContain('id="ordersPausedPost"');
    expect(html).toContain('datetime="2027-03-04">04/03/27');
    expect(html).toContain("Orders paused");
  });

  it("shows the checkout notice and the open button when orders are open", async () => {
    vi.setSystemTime(new Date("2027-03-04T03:02:00Z")); // past the 60s status cache
    const html = await render("?checkout_error=held");
    expect(html).toContain('data-notice="Back soon"');
    expect(html).toContain("Order | $23");
    expect(html).not.toContain("ordersPausedPost");
  });
});
