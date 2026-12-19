import Stripe from "stripe";
import {
  ALLOWED_SIZES,
  CURRENCY,
  PICKUP_SHIPPING_LABEL,
  SHIPPING_AMOUNT_CENTS,
  UNIT_AMOUNT_CENTS,
  orderCapacityStatus,
} from "./_shared/constants.js";
import { sanitiseCustomText } from "./_shared/sanitise.js";

const OPEN_SESSION_MINUTES = 31;

// Remembers the buyer's open checkout so a retry can release it first (below).
const SESSION_COOKIE = "ts_checkout";
const SESSION_COOKIE_RE = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=(cs_\\w+)`);

function redirect(location, headers = {}) {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store", ...headers },
  });
}

function errorRedirect(origin, code) {
  const url = new URL("/", origin);
  url.searchParams.set("checkout_error", code);
  return redirect(url.toString());
}

function isFormRequest(req) {
  const type = req.headers.get("content-type") || "";
  return (
    type.includes("application/x-www-form-urlencoded") ||
    type.includes("multipart/form-data")
  );
}

async function readPayload(req) {
  if (isFormRequest(req)) {
    const form = await req.formData();
    return {
      size: form.get("size"),
      text: form.get("text"),
    };
  }
  return req.json();
}

export default async (req) => {
  const origin = Netlify.env.get("URL") || new URL(req.url).origin;

  if (req.method !== "POST") {
    return errorRedirect(origin, "method");
  }

  // Cheap checks first, so a junk post never costs a GitHub or Stripe call.
  let payload;
  try {
    payload = await readPayload(req);
  } catch {
    return errorRedirect(origin, "invalid");
  }

  const size = typeof payload?.size === "string" ? payload.size : "";
  const textResult = sanitiseCustomText(payload?.text);

  if (!ALLOWED_SIZES.has(size)) {
    return errorRedirect(origin, "size");
  }
  if (!textResult.ok) {
    return errorRedirect(origin, "text");
  }

  const capacity = await orderCapacityStatus();
  if (!capacity.ordersOpen) {
    return errorRedirect(origin, "paused");
  }

  const secretKey = Netlify.env.get("STRIPE_SECRET_KEY");
  if (!secretKey) {
    return errorRedirect(origin, "server");
  }
  const stripe = new Stripe(secretKey);

  // Release this buyer's earlier unpaid checkout first: it would count as a
  // held shirt against their own retry. A paid or expired one just errors.
  const previous = req.headers.get("cookie")?.match(SESSION_COOKIE_RE)?.[1];
  if (previous) await stripe.checkout.sessions.expire(previous).catch(() => {});

  // Orders are only counted once paid, so unpaid checkouts still open (they
  // expire after OPEN_SESSION_MINUTES) hold the last few shirts too. Fails
  // open like the count itself.
  // shortcut: sees at most 100 open sessions, enough while caps are small.
  if (capacity.remaining != null) {
    try {
      const open = await stripe.checkout.sessions.list({ status: "open", limit: 100 });
      if (open.data.length >= capacity.remaining) {
        return errorRedirect(origin, "held");
      }
    } catch (err) {
      console.error("Open session count failed; failing open:", err);
    }
  }

  const text = textResult.text;
  const metadata = { size, custom_text: text };

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Card only (includes Apple/Google Pay): delayed methods like BECS
      // complete checkout before the money arrives.
      payment_method_types: ["card"],
      // Stripe's minimum is 30 min after creation; +1 for clock skew.
      expires_at: Math.floor(Date.now() / 1000) + OPEN_SESSION_MINUTES * 60,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: UNIT_AMOUNT_CENTS,
            product_data: {
              name: "TalkingSh*rt Tee",
              description: `Size ${size} — "${text}"`,
            },
          },
        },
      ],
      metadata,
      payment_intent_data: { metadata, statement_descriptor_suffix: "TEE" },
      phone_number_collection: { enabled: true },
      shipping_address_collection: { allowed_countries: ["AU"] },
      shipping_options: [
        {
          shipping_rate_data: {
            type: "fixed_amount",
            fixed_amount: { amount: SHIPPING_AMOUNT_CENTS, currency: CURRENCY },
            display_name: "Standard shipping",
          },
        },
        {
          shipping_rate_data: {
            type: "fixed_amount",
            fixed_amount: { amount: 0, currency: CURRENCY },
            display_name: PICKUP_SHIPPING_LABEL,
          },
        },
      ],
      success_url: `${origin}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/`,
    });

    return redirect(session.url, {
      "set-cookie": `${SESSION_COOKIE}=${session.id}; Path=${config.path}; Max-Age=${OPEN_SESSION_MINUTES * 60}; HttpOnly; SameSite=Lax${origin.startsWith("https:") ? "; Secure" : ""}`,
    });
  } catch (err) {
    console.error("Stripe session create failed:", err);
    return errorRedirect(origin, "stripe");
  }
};

// The form posts to the custom path rather than /.netlify/functions/create-checkout:
// Netlify rate limits only apply to a function with a custom path. Netlify reads this
// config statically and silently ignores any value that isn't a literal, so `path`
// can't be a variable (a variable here left /api/create-checkout a 404).
export const config = {
  path: "/api/create-checkout",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
