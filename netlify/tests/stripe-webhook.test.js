import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import webhook from "../functions/stripe-webhook.js";

const SECRET = "whsec_test";
let env;
let file; // the orders file in a fake GitHub: { text, sha }, or null before the first order
let puts;
let beforePut; // lets a test land another order between our read and our write

beforeEach(() => {
  env = { STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: SECRET, GH_ORDERS_REPO: "o/r", GH_TOKEN: "t" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  file = null;
  puts = 0;
  beforePut = undefined;
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});

  // GitHub's rule: a write must name the version it read (409 if stale, 422 if missing).
  vi.stubGlobal("fetch", vi.fn(async (_url, init = {}) => {
    if (!init.method) {
      if (!file) return new Response("{}", { status: 404 });
      const content = btoa(String.fromCharCode(...new TextEncoder().encode(file.text)));
      return Response.json({ encoding: "base64", content, sha: file.sha });
    }
    puts += 1;
    await beforePut?.();
    const body = JSON.parse(init.body);
    if (file && body.sha !== file.sha) return new Response("conflict", { status: body.sha ? 409 : 422 });
    const bytes = Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0));
    file = { text: new TextDecoder().decode(bytes), sha: `sha${puts}` };
    return Response.json({});
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const session = (extra = {}) => ({
  id: "cs_test_abc123",
  metadata: { size: "Large", custom_text: "hello" },
  customer_details: { phone: "+61400000000" },
  shipping_cost: { amount_total: 1000 },
  ...extra,
});

async function send(object, secret = SECRET) {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", data: { object } });
  const signature = new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret });
  return webhook(new Request("https://shop.test/hook", { method: "POST", headers: { "stripe-signature": signature }, body: payload }));
}

const orders = () => file.text.trim().split("\n").map((line) => JSON.parse(line));

describe("stripe-webhook", () => {
  it("records a paid order with its size, fulfilment and phone", async () => {
    expect((await send(session())).status).toBe(200);
    expect(orders()).toEqual([
      expect.objectContaining({ sid: "cs_test_abc123", text: "hello", size: "Large", fulfillment: "delivery", phone: "+61400000000" }),
    ]);
  });

  it("marks a free-shipping order as pickup", async () => {
    await send(session({ shipping_cost: { amount_total: 0 } }));
    expect(orders()[0].fulfillment).toBe("pickup");
  });

  it("records a session once when Stripe retries the webhook", async () => {
    await send(session());
    await send(session());
    expect(orders()).toHaveLength(1);
    expect(puts).toBe(1);
  });

  it("reads again and retries at once when another order lands mid-write", async () => {
    file = { text: '{"sid":"cs_test_first"}\n', sha: "sha0" };
    let raced = false;
    beforePut = () => {
      if (raced) return;
      raced = true;
      file = { text: file.text + '{"sid":"cs_test_racer"}\n', sha: "sha-racer" };
    };
    expect((await send(session())).status).toBe(200);
    expect(orders().map((o) => o.sid)).toEqual(["cs_test_first", "cs_test_racer", "cs_test_abc123"]);
    expect(puts).toBe(2);
  });

  it("answers 500 after repeated conflicts so Stripe retries later", async () => {
    file = { text: "", sha: "sha0" };
    let n = 0;
    beforePut = () => { file = { ...file, sha: `racer${n++}` }; };
    expect((await send(session())).status).toBe(500);
    expect(puts).toBe(3);
  });

  it("ignores a session that isn't ours instead of failing it forever", async () => {
    expect((await send(session({ metadata: {} }))).status).toBe(200);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a bad signature", async () => {
    expect((await send(session(), "whsec_wrong")).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the customer's phone number out of the logs", async () => {
    await send(session());
    const logged = JSON.stringify([...console.log.mock.calls, ...console.error.mock.calls]);
    expect(logged).not.toContain("+61400000000");
  });
});
