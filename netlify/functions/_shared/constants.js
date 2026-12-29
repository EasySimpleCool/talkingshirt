export const MIN_TEXT_LENGTH = 2; // keep in sync with the pattern on .chest-text in index.html
export const MAX_TEXT_LENGTH = 15; // keep in sync with maxlength on .chest-text in index.html
// English letters, the common accented ones (é, ñ, ü), numbers, spaces and ’ ? ! @ # $ % ^ & * ( ) . , + = _ ` ~ : ; " / \ | < > [ ] { } -
// Keep in sync with DISALLOWED in public/index.html and the order check in .claude/skills/vinyl-sheet/sheet.js.
export const ALLOWED_TEXT = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 ’?!@#$%^&*().,+=_`~:;"\/\\|<>[\]{}-]+$/;
export const ALLOWED_SIZES = new Set(["Small", "Medium", "Large", "XLarge", "XXLarge"]);
export const UNIT_AMOUNT_CENTS = 2300;
export const SHIPPING_AMOUNT_CENTS = 1000;
export const CURRENCY = "aud";

// Only a suburb is shown at checkout, never a precise address — the exact
// meetup spot is arranged privately by text after the order comes in.
export const PICKUP_SUBURB = "South Yarra";
export const PICKUP_SHIPPING_LABEL = `Local pickup — ${PICKUP_SUBURB} (I'll message you to arrange the exact spot)`;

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
