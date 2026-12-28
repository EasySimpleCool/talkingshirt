// Serves `/` with the order button's price (from the charged amount), how many shirts
// are left, and a notice when the shop is closed or a checkout failed, injected
// server-side so the first paint is right without any JS.
// Runs at the CDN edge.
import { UNIT_AMOUNT_CENTS } from "../functions/_shared/constants.js";
import { orderStatus } from "../functions/_shared/orders.js";

// create-checkout bounces failures back to /?checkout_error=<code>. The
// message replaces the chest placeholder, so it's short enough for the
// print box and visible as soon as the intro finishes.
const DEFAULT_NOTICE = "Try again";
const NOTICES = new Map([
  ["paused", "Paused"],
  ["sold_out", "Sold out"],
  ["held", "Back soon"], // the last shirts are in other buyers' open checkouts
]);

// Reused for a minute so page views don't each wait on Stripe. Checkout reads fresh.
const STATUS_TTL_MS = 60_000;
let cachedStatus;
let cachedAt = 0;
async function recentOrderStatus() {
  if (!cachedStatus || Date.now() - cachedAt > STATUS_TTL_MS) {
    cachedStatus = await orderStatus();
    cachedAt = Date.now();
  }
  return cachedStatus;
}

// Label built from the charged price; the static text in index.html is only
// the no-edge fallback (local dev).
function rewriteOrderButton(html, closed) {
  const label = closed ? NOTICES.get(closed) : `Order | $${UNIT_AMOUNT_CENTS / 100}`;
  return html.replace(
    /<button([^>]*class="button[^"]*"[^>]*)>[^<]*<\/button>/,
    // A function, not a string: in a replacement string "$1" in a price like $15 means the first group.
    (_, attrs) => `<button${attrs}${closed ? " disabled" : ""}>${label}</button>`,
  );
}

function addStockLeft(html, { closed, remaining }) {
  const left = closed || remaining === null ? "" : `<span class="stock-left type-small">${remaining} Left</span>`;
  return html.replace("<!--STOCK_LEFT-->", left);
}

function addNotice(html, code) {
  if (!code) return html;
  return html.replace('<div class="stage"', `<div class="stage" data-notice="${NOTICES.get(code) ?? DEFAULT_NOTICE}"`);
}

export default async (request, context) => {
  const originResponse = await context.next();
  const contentType = originResponse.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return originResponse;

  const status = await recentOrderStatus();
  let html = rewriteOrderButton(await originResponse.text(), status.closed);
  html = addStockLeft(html, status);
  html = addNotice(html, status.closed ?? new URL(request.url).searchParams.get("checkout_error"));

  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
};

export const config = { path: "/" };
