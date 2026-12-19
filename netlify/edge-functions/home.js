// Serves `/` with order state (button label, N left, About-panel status post)
// injected server-side, so the first paint reflects reality without any JS.
// Runs at the CDN edge; falls back to origin HTML on any error so a broken
// status check never takes the landing page down.

// Same capacity logic the checkout guard runs, so the rendered page and
// create-checkout can never disagree about whether orders are open.
import {
  UNIT_AMOUNT_CENTS,
  orderCapacityStatus,
  shopDate,
} from "../functions/_shared/constants.js";

// create-checkout bounces failures back to /?checkout_error=<code>. The
// message replaces the chest placeholder, so it's short enough for the
// print box and visible as soon as the intro finishes.
const CHECKOUT_NOTICES = {
  paused: "Sold out",
  held: "Back soon",
};
const DEFAULT_CHECKOUT_NOTICE = "Try again";

// Reused for a minute so page views don't each spend a GitHub API call
// (5,000/hour per token, shared with the webhook). Checkout reads fresh.
const STATUS_TTL_MS = 60_000;
let cachedStatus;
let cachedAt = 0;
async function orderStatus() {
  if (!cachedStatus || Date.now() - cachedAt > STATUS_TTL_MS) {
    cachedStatus = await orderCapacityStatus();
    cachedAt = Date.now();
  }
  return cachedStatus;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderStatusPost(status) {
  if (status.ordersOpen) return "";
  const { iso, label } = shopDate();
  return `
    <div class="post" data-stack id="ordersPausedPost">
      <div class="post-head" data-row data-justify="between">
        <span class="post-label type-small">Paused</span>
        <time class="post-date type-small" datetime="${iso}">${label}</time>
      </div>
      <p class="post-body type-medium">
        Orders are paused for the moment — we'll be back on the tools soon.
      </p>
      <div class="post-divider" aria-hidden="true"></div>
    </div>
  `;
}

function renderStockLeft(status) {
  if (typeof status.remaining !== "number" || status.remaining <= 0) return "";
  return `<span class="stock-left type-small">${escapeHtml(status.remaining)} Left</span>`;
}

// Label built from the charged price; the static text in index.html is only
// the no-edge fallback (local dev).
function rewriteOrderButton(html, status) {
  const label = status.ordersOpen ? `Order | $${UNIT_AMOUNT_CENTS / 100}` : "Orders paused";
  const disabled = status.ordersOpen ? "" : " disabled aria-disabled=\"true\"";
  return html.replace(
    /<button([^>]*class="button[^"]*"[^>]*)>[^<]*<\/button>/,
    `<button$1${disabled}>${label}</button>`,
  );
}

function addCheckoutNotice(html, code) {
  if (!code) return html;
  const notice = CHECKOUT_NOTICES[code] ?? DEFAULT_CHECKOUT_NOTICE;
  return html.replace(
    '<div class="stage"',
    `<div class="stage" data-notice="${escapeHtml(notice)}"`,
  );
}

export default async (request, context) => {
  const originResponse = await context.next();
  const contentType = originResponse.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return originResponse;

  let status;
  try {
    status = await orderStatus();
  } catch (err) {
    console.error("orderStatus failed; serving origin:", err);
    return originResponse;
  }

  let html = await originResponse.text();
  html = html
    .replace("<!--ORDER_STATE_POST-->", renderStatusPost(status))
    .replace("<!--STOCK_LEFT-->", renderStockLeft(status));
  html = rewriteOrderButton(html, status);
  html = addCheckoutNotice(html, new URL(request.url).searchParams.get("checkout_error"));

  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
};

export const config = { path: "/" };
