import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orderCapacityStatus, readOrdersFile, weekStartEpoch } from "./constants.js";

let env;
beforeEach(() => {
  env = { GH_ORDERS_REPO: "owner/orders", GH_TOKEN: "t" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// GitHub returns file content as base64 of the UTF-8 bytes.
function githubFile(text, extra = {}) {
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
  return { content: b64, encoding: "base64", sha: "abc", ...extra };
}

function stubFetch(status, body) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

const order = (ts) => JSON.stringify({ text: "hi", ts }) + "\n";

describe("weekStartEpoch", () => {
  it("is Monday 00:00 Melbourne, even when it's still Sunday in UTC", () => {
    vi.useFakeTimers();
    // Mon 9 Dec 2024 08:00 Melbourne (AEDT, UTC+11) = Sun 8 Dec 21:00 UTC.
    vi.setSystemTime(new Date("2024-12-08T21:00:00Z"));
    expect(new Date(weekStartEpoch("Australia/Melbourne")).toISOString()).toBe(
      "2024-12-08T13:00:00.000Z",
    );
  });
});

describe("readOrdersFile", () => {
  it("decodes non-ASCII text as UTF-8", async () => {
    stubFetch(200, githubFile('{"text":"café 😀"}\n'));
    expect((await readOrdersFile()).text).toBe('{"text":"café 😀"}\n');
  });

  it("treats a missing file as empty", async () => {
    stubFetch(404, {});
    expect(await readOrdersFile()).toEqual({ text: "", sha: undefined });
  });

  it("throws instead of returning empty content for files over 1 MB", async () => {
    stubFetch(200, { content: "", encoding: "none", sha: "abc" });
    await expect(readOrdersFile()).rejects.toThrow(/not inlined/);
  });
});

describe("orderCapacityStatus", () => {
  it("is unlimited when no cap is set", async () => {
    expect(await orderCapacityStatus()).toEqual({ ordersOpen: true, remaining: null, reason: null });
  });

  it("is closed by the kill switch", async () => {
    env.ORDERS_DISABLED = "true";
    expect((await orderCapacityStatus()).ordersOpen).toBe(false);
  });

  it("counts only this week's orders against the weekly cap", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2024-12-11T00:00:00Z")); // Wed in Melbourne
    env.MAX_ORDERS_PER_WEEK = "3";
    stubFetch(200, githubFile(order("2024-12-01T00:00:00Z") + order("2024-12-10T00:00:00Z")));
    expect(await orderCapacityStatus()).toEqual({ ordersOpen: true, remaining: 2, reason: null });
  });

  it("closes at the total cap, nearest cap wins", async () => {
    env.MAX_ORDERS_TOTAL = "2";
    env.MAX_ORDERS_PER_WEEK = "10";
    stubFetch(200, githubFile(order("2024-12-01T00:00:00Z") + order("2024-12-10T00:00:00Z")));
    expect(await orderCapacityStatus()).toEqual({ ordersOpen: false, remaining: 0, reason: "total" });
  });

  it("fails open when GitHub is down", async () => {
    env.MAX_ORDERS_TOTAL = "2";
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(500, {});
    expect((await orderCapacityStatus()).ordersOpen).toBe(true);
  });
});
