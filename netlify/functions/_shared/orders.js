import { orderTimezone, shopDate } from "./constants.js";

// Whether the shop can take an order, for the home page and checkout to agree on.
// Paid orders are counted from Stripe, which is the only record of them.

function ordersDisabled() {
  return /^(true|1|yes)$/i.test(Netlify.env.get("ORDERS_DISABLED")?.trim() ?? "");
}

// null is no limit. 0 is a limit: nothing left.
function weeklyLimit() {
  const raw = Netlify.env.get("MAX_ORDERS_PER_WEEK")?.trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  console.error(`MAX_ORDERS_PER_WEEK "${raw}" is not a whole number; no limit applied`);
  return null;
}

// Monday 00:00 in the shop's time zone, in epoch seconds (what Stripe filters by).
export function weekStart(now = new Date()) {
  const today = new Date(shopDate(now).iso);
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const monday = new Date(today.getTime() - daysSinceMonday * 86_400_000);
  // "GMT+11:00", or just "GMT" for UTC.
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: orderTimezone(), timeZoneName: "longOffset" })
    .formatToParts(monday)
    .find((part) => part.type === "timeZoneName").value;
  return Date.parse(`${monday.toISOString().slice(0, 10)}T00:00:00${zone.slice(3) || "Z"}`) / 1000;
}

// Counts our Checkout Sessions matching a Stripe list filter. A session without
// Text (custom_text until December 2026) isn't a shirt but a Payment Link or a
// dashboard test. Plain fetch, not the SDK, because the home page's edge function
// runs this too.
export async function countCheckouts(filter) {
  let count = 0;
  let after;
  do {
    const query = new URLSearchParams({ ...filter, limit: 100, ...(after && { starting_after: after }) });
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions?${query}`, {
      headers: {
        Authorization: `Bearer ${Netlify.env.get("STRIPE_SECRET_KEY")}`,
        // The installed SDK's version: the account's own default is from 2019.
        "Stripe-Version": "2026-03-25.dahlia",
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Stripe list failed: ${res.status}`);
    const page = await res.json();
    count += page.data.filter((session) => session.metadata?.Text || session.metadata?.custom_text).length;
    after = page.has_more && page.data.at(-1).id;
  } while (after);
  return count;
}

// `closed` is null, "paused" or "sold_out". `remaining` is null when there is no
// limit. Fails open: if Stripe can't be counted, orders stay open.
export async function orderStatus() {
  if (ordersDisabled()) return { closed: "paused", remaining: 0 };
  const limit = weeklyLimit();
  if (limit === null) return { closed: null, remaining: null };
  try {
    // Complete means paid: checkout only takes cards.
    const sold = await countCheckouts({ status: "complete", "created[gte]": weekStart() });
    const remaining = Math.max(0, limit - sold);
    return { closed: remaining === 0 ? "sold_out" : null, remaining };
  } catch (err) {
    console.error("Order count failed; orders stay open:", err);
    return { closed: null, remaining: null };
  }
}
