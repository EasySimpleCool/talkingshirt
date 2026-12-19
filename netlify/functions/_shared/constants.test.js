import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orderTimezone, readOrdersFile, shopDate } from "./constants.js";

let env;
beforeEach(() => {
  env = { GH_ORDERS_REPO: "owner/orders", GH_TOKEN: "t" };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
});
afterEach(() => {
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

describe("shopDate", () => {
  it("is the shop's day, not UTC's", () => {
    // Sun 8 Dec 21:00 UTC is already Mon 9 Dec in Melbourne.
    expect(shopDate(new Date("2024-12-08T21:00:00Z"))).toEqual({ iso: "2024-12-09", label: "09/12/24" });
  });
});

describe("orderTimezone", () => {
  it("falls back to Melbourne, and says so, when ORDER_TIMEZONE is not a time zone", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    env.ORDER_TIMEZONE = "Melbourne";
    expect(orderTimezone()).toBe("Australia/Melbourne");
    expect(log).toHaveBeenCalled();
  });

  it("uses a valid ORDER_TIMEZONE", () => {
    env.ORDER_TIMEZONE = " Australia/Perth ";
    expect(orderTimezone()).toBe("Australia/Perth");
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
