import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orderTimezone, shopDate } from "./constants.js";

let env;
beforeEach(() => {
  env = {};
  globalThis.Netlify = { env: { get: (k) => env[k] } };
});
afterEach(() => {
  vi.restoreAllMocks();
});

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
