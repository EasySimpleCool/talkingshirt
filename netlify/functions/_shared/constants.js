export const MIN_TEXT_LENGTH = 3; // keep in sync with the pattern on .chest-text in index.html
export const MAX_TEXT_LENGTH = 12;
// Letters, numbers and spaces only. Keep in sync with DISALLOWED in public/index.html.
export const ALLOWED_TEXT = /^[\p{L}\p{Nd} ]+$/u;
export const ALLOWED_SIZES = new Set(["Small", "Medium", "Large", "XLarge", "XXLarge"]);
export const UNIT_AMOUNT_CENTS = 2300;
export const SHIPPING_AMOUNT_CENTS = 1000;
export const CURRENCY = "aud";

// Only a suburb is shown at checkout, never a precise address — the exact
// meetup spot is arranged privately by text after the order comes in.
export const PICKUP_SUBURB = "South Yarra";
export const PICKUP_SHIPPING_LABEL = `Local pickup — ${PICKUP_SUBURB} (I'll message you to arrange the exact spot)`;

const ORDERS_FILE_PATH = "orders/orders.jsonl";

// GitHub contents API endpoint + headers for the orders log, used by the
// webhook's append.
export function ordersFileApi() {
  const repo = Netlify.env.get("GH_ORDERS_REPO"); // EasySimpleCool/talkingshirt-orders
  const token = Netlify.env.get("GH_TOKEN");
  if (!repo || !token) throw new Error("Missing GH_ORDERS_REPO / GH_TOKEN");
  return {
    api: `https://api.github.com/repos/${repo}/contents/${ORDERS_FILE_PATH}`,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "talkingshirt-orders",
    },
  };
}

// Reads the orders log as UTF-8 text. A missing file (404) is empty with no
// sha. Throws rather than return empty content for files the contents API
// won't inline (over 1 MB), so the webhook can never overwrite the log.
export async function readOrdersFile() {
  const { api, headers } = ordersFileApi();
  const res = await fetch(api, { headers });
  if (res.status === 404) return { text: "", sha: undefined };
  if (!res.ok) throw new Error(`GitHub GET failed: ${res.status}`);

  const file = await res.json();
  if (file.encoding !== "base64") {
    throw new Error(`Orders file not inlined by GitHub (encoding: ${file.encoding})`);
  }
  const bytes = Uint8Array.from(atob(file.content.replace(/\n/g, "")), (c) => c.charCodeAt(0));
  return { text: new TextDecoder().decode(bytes), sha: file.sha };
}

const DEFAULT_TIMEZONE = "Australia/Melbourne";

// The IANA timezone the shop's dates are shown in (the date on the confirmation
// page). Defaults to Melbourne.
export function orderTimezone() {
  const tz = Netlify.env.get("ORDER_TIMEZONE")?.trim();
  if (!tz) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    // A typo would otherwise throw when the confirmation page renders its date.
    console.error(`ORDER_TIMEZONE "${tz}" is not a time zone; using ${DEFAULT_TIMEZONE}`);
    return DEFAULT_TIMEZONE;
  }
}

// Today in the shop's time zone, for posts dated by when they're shown:
// `iso` for <time datetime>, `label` as dd/mm/yy to read.
export function shopDate(now = new Date()) {
  const timeZone = orderTimezone();
  return {
    iso: new Intl.DateTimeFormat("en-CA", { timeZone }).format(now),
    label: new Intl.DateTimeFormat("en-AU", { timeZone, day: "2-digit", month: "2-digit", year: "2-digit" }).format(now),
  };
}

// The free shipping line is the pickup option (see create-checkout).
export const isPickup = (session) => session.shipping_cost?.amount_total === 0;
