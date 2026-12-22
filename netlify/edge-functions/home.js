// Serves `/` with the order button's price (from the charged amount) and a failed
// checkout's notice injected server-side, so the first paint is right without any JS.
// Runs at the CDN edge.
import { UNIT_AMOUNT_CENTS } from "../functions/_shared/constants.js";

// create-checkout bounces failures back to /?checkout_error=<code>. The
// message replaces the chest placeholder, so it's short enough for the
// print box and visible as soon as the intro finishes.
const CHECKOUT_NOTICE = "Try again";

// Label built from the charged price; the static text in index.html is only
// the no-edge fallback (local dev).
function rewriteOrderButton(html) {
  return html.replace(
    /<button([^>]*class="button[^"]*"[^>]*)>[^<]*<\/button>/,
    // A function, not a string: in a replacement string "$1" in a price like $15 means the first group.
    (_, attrs) => `<button${attrs}>Order | $${UNIT_AMOUNT_CENTS / 100}</button>`,
  );
}

function addCheckoutNotice(html, code) {
  if (!code) return html;
  return html.replace('<div class="stage"', `<div class="stage" data-notice="${CHECKOUT_NOTICE}"`);
}

export default async (request, context) => {
  const originResponse = await context.next();
  const contentType = originResponse.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return originResponse;

  let html = rewriteOrderButton(await originResponse.text());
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
