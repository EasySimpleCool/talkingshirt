# TalkingSh*rt

Custom tees. Static site published from `public/` on Netlify.

## Local dev

```bash
npm run dev
```

Open http://127.0.0.1:8888/ (port increments if 8888 is busy).

- `/` — landing page (typewriter intro, checkout)
- `/success.html` — order confirmation

To see the weekly limit without real orders, add pretend ones to the address: `/?paid=7&limit=10` (3 left), `/?paid=10&limit=10` (sold out), `/?paused=1`. It only works on this dev server, and Order itself does nothing there.

Tests: `npm test`. The Netlify build runs `npm run build:site`, which only checks the icon sprite is up to date.

The component gallery (Storybook), the Figma design audit and Code Connect are parked for now: see [`docs/future-enhancements.md`](docs/future-enhancements.md).

## Structure

```
public/
  css/main.css           # Component CSS bundle
  css/landing.css        # Landing-only styles (index.html)
  css/components/        # Hand-written component CSS
  assets/images/         # SVG, PNG (icon SVGs are built into the pages: npm run icons)
scripts/                 # Dev server; icon sprite builder (docs/icons.md)
netlify/functions/       # Stripe checkout, confirmation-page render
netlify/edge-functions/  # Home page: injects the order button's price, how many shirts are left and the closed or failed-checkout notice into index.html
netlify/tests/           # Tests for the two above. Netlify bundles every file in those folders, so no tests there (a test in edge-functions fails the deploy)
docs/                    # Internal docs and dev-only assets (not deployed)
```

The landing page has one inline script, in `public/index.html`: the typewriter intro, the edit/preview modes, the character count, pinning the page above the phone keyboard, and a guard against a double tap on Order. Everything else is plain HTML and CSS: the About panel is a hidden-checkbox toggle, size selection is a native `<select>`, and Stripe checkout is a plain `<form method="POST">` to `/api/create-checkout`, which the function answers with a 303 redirect.

## Tokens

Design tokens are a copy of the external `talkingshirt-tokens` repo, pinned to commit `4d18852`, in `public/css/tokens.css`. Every page loads it before `main.css`, so a CDN outage can't unstyle the shop. Don't edit the file by hand; to move to a new token commit, rebuild it:

```bash
SHA=<commit>
B=https://cdn.jsdelivr.net/gh/EasySimpleCool/talkingshirt-tokens@$SHA/dist
(echo "/* Copy of talkingshirt-tokens@$SHA (dist/input, modify, output, comps, in the order its index.css imports them). To update: README, Tokens. Don't edit here. */"; echo
 for f in input modify output comps; do curl -fsS $B/$f.css; echo; done) > public/css/tokens.css
```

## Environment

Copy `.env.example` to `.env` for local Netlify functions:

- `STRIPE_SECRET_KEY` — checkout session creation, and counting this week's paid orders
- `STRIPE_ORDERS_KEY` — `/vinyl-sheet` only, in `.env` on your computer and never in Netlify: a live key limited to PaymentIntents: Write, for marking orders made, fulfilled or skipped
- `MAX_ORDERS_PER_WEEK` — optional: how many shirts can be sold from Monday 00:00. Unset means no limit; `0` means sold out. Paid orders are counted from Stripe (a refunded one still counts), and if Stripe can't be reached orders stay open.
- `ORDERS_DISABLED` — optional: `true` pauses all orders
- `ORDER_TIMEZONE` — optional, default `Australia/Melbourne`: the time zone of the date on the confirmation page and of the weekly limit's Monday. An invalid name falls back to the default and logs an error.

Set the same variables in the Netlify dashboard for production, available to both Functions and Edge Functions. A changed value only applies after a new deploy (Deploys → Trigger deploy).
