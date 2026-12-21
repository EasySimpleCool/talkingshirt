# Future enhancements

## Design tooling (parked 2026-12-19)

The shop is in active development and moving fast, so the design tooling is out of the repo and out of the build until it's worth the upkeep. Nothing was lost: it all lives on the git branch **`parked/design-tooling`** (commit `e5ee7b4`, the state of `main` just before it was parked).

| Parked | What it was | Where it lives now |
|---|---|---|
| **Storybook** | A component gallery published at `/storybook/`, with stories and gallery-only copies of the production markup. Built on every deploy. | `.storybook/`, `stories/` |
| **Design audit** | A Python scanner that compares the Figma library with the code (colours, names, icons) and writes a drift report. `npm run design-audit`. | `design-audit/` |
| **Code Connect** | Figma Dev Mode snippets that map Figma components to code. `npm run code-connect:publish`. | `code-connect/`, `figma.config.json`, `tsconfig.json` |
| **Their docs** | How the Figma files, the component spec and Code Connect fit together. | `docs/code-connect.md`, `components.md`, `figma-component-spec.md`, `figma-files.md` |

Once they're deleted from `main` they exist only on that branch. The branch is local, but the same files are in `main`'s history at `e5ee7b4`, so on any machine `git checkout e5ee7b4 -- <paths>` works too.

### What changed on `main` to take it out

- `package.json`: removed the scripts `storybook`, `build-storybook`, `code-connect:publish` and `design-audit`; `build:site` now only runs `npm run icons -- --check`. Removed the dev dependencies listed below. `playwright` and `vitest` stay (the tests need vitest, and `playwright` is for browser checks).
- `vitest.config.js`: dropped the `storybook` test project, which ran the stories in a browser.
- `scripts/icons.mjs`: the icon sprite is no longer written into `.storybook/preview-body.html`.
- `netlify.toml`: removed the `/rebuild.html` to `/storybook/` redirect. The deploy no longer builds or publishes `/storybook/`, so old links to it now 404.
- `README.md` and `docs/icons.md`: removed the Storybook sections and references.
- Left alone on purpose: the `.gitignore` lines for Storybook and design-audit output, and `deno.lock` (it still lists the old dev dependencies and regenerates itself).

### Bringing it back

1. Pull the files from the branch:

   ```bash
   git checkout parked/design-tooling -- design-audit .storybook stories code-connect figma.config.json tsconfig.json docs/code-connect.md docs/components.md docs/figma-component-spec.md docs/figma-files.md
   ```

2. Put the scripts and dev dependencies back into `package.json`, then `npm install`. They are exactly these:

   ```json
   "scripts": {
     "storybook": "storybook dev -p 6006",
     "build-storybook": "storybook build -o storybook-static",
     "build:site": "npm run icons -- --check && STORYBOOK_BASE=/storybook/ npm run build-storybook && rm -rf public/storybook && cp -r storybook-static public/storybook",
     "code-connect:publish": "figma connect publish",
     "design-audit": "node design-audit/run.mjs"
   },
   "devDependencies": {
     "@figma/code-connect": "^1.3.12",
     "@chromatic-com/storybook": "^5.2.1",
     "@storybook/addon-a11y": "^10.4.1",
     "@storybook/addon-docs": "^10.4.1",
     "@storybook/addon-vitest": "^10.4.1",
     "@storybook/html-vite": "^10.4.1",
     "@vitest/browser-playwright": "^4.1.7",
     "@vitest/coverage-v8": "^4.1.7",
     "storybook": "^10.4.1"
   }
   ```

3. Restore the `storybook` test project: `git show parked/design-tooling:vitest.config.js`.
4. Add `".storybook/preview-body.html"` back to `TARGETS` in `scripts/icons.mjs`, then run `npm run icons`.
5. Restore the `/rebuild.html` redirect in `netlify.toml` if you want it: `git show parked/design-tooling:netlify.toml`.

### Before it's useful again

- **Tokens:** `.storybook/preview-head.html` on the branch still loads the tokens from the CDN. Point it at `/css/tokens.css`, which is what the site uses now.
- **Gallery copies have drifted:** `stories/templates/*.html` are hand copies of the production markup. They predate the edit/preview flow, the icon sprite (`ball`, `close`, `pencil`) and the checkout changes, so re-sync them with `public/index.html` first.
- **Design audit** needs Python and `design-audit/requirements.txt`, plus a `design-audit/.env` (copy `design-audit/.env.example`: `FIGMA_TOKEN` and the file keys). It compares `public/assets/images/*.svg` with the Figma Icon page, so run it once and reconcile before trusting the report.
- **Code Connect** publishing needs `FIGMA_ACCESS_TOKEN` for the work organisation. Its snippets pin their own token commit (`6989e79`), separate from the site's `4d18852`.

### Worth bringing back when

A second person starts touching the UI, or the Figma library and the code start drifting again. Until then the site itself is the source of truth.

## Order limits and the pause switch (parked 2026-12-19)

Nothing needs to limit orders yet, and no cap or pause was set in production when this was parked (the live page showed an open button, no "N Left" and no paused post). It is out of `main`. Nothing was lost: it all lives on the git branch **`parked/order-limits`** (commit `fdedc49`, the state of `main` just before it was parked).

| Parked | What it was |
|---|---|
| **Kill switch** | `ORDERS_DISABLED=true` in Netlify paused every order with no deploy. The home page showed a disabled "Orders paused" button and a Paused post in the About panel, and checkout answered `paused`. |
| **Caps** | `MAX_ORDERS_TOTAL` and `MAX_ORDERS_PER_WEEK` (the week reset Monday 00:00 in `ORDER_TIMEZONE`). Each count came from the GitHub orders log. The page showed "N Left", and at zero it closed the same way the kill switch did. A refused checkout came back with the notice "Sold out". |
| **Held shirts** | Orders only count once paid, so checkout also listed the open Stripe sessions (at most 100) and refused with `held` ("Back soon") when they would take the last shirts. A `ts_checkout` cookie let a buyer's own earlier open session be expired first, so a retry wasn't blocked by it. |
| **Status on the page** | The home edge function asked GitHub for the count (cached for a minute) and rewrote `index.html` (placeholders `<!--ORDER_STATE_POST-->` and `<!--STOCK_LEFT-->`, the `.stock-left` style). |

### What changed on `main` to take it out

- `netlify/functions/_shared/constants.js`: removed `ordersDisabled`, the two cap readers, `weekStartEpoch` and its time zone helpers, `countOrders` and `orderCapacityStatus`. Kept the orders-log helpers (the webhook uses them), `orderTimezone` and `shopDate` (the confirmation page's date) and `isPickup`.
- `netlify/functions/create-checkout.js`: removed the capacity check, the held-shirts count and the cookie. It still validates, rate limits, and opens the session.
- `netlify/edge-functions/home.js`: now only sets the order button's price and a failed checkout's notice ("Try again"). The "Sold out" and "Back soon" notices went with the caps.
- `public/index.html` and `public/css/landing.css`: removed the two placeholders and `.stock-left`.
- Tests, `README.md` and `.env.example`: removed the cap tests and the `ORDERS_DISABLED`, `MAX_ORDERS_TOTAL` and `MAX_ORDERS_PER_WEEK` variables. `ORDER_TIMEZONE` stays, for the confirmation page's date.
- Netlify's dashboard is not in the repo: `ORDERS_DISABLED` and `MAX_ORDERS_TOTAL`, and the older `MAX_ORDERS_PER_WINDOW` and `ORDER_WINDOW_DAYS`, may still be set there. They do nothing now. Delete them when convenient.

### Bringing it back

The files above will keep changing on `main`, so don't check them out wholesale. Instead:

1. If nothing else has touched them, `git revert` the commit that parked it (find it with `git log --grep "Park the order limits"`).
2. Otherwise compare, and re-apply by hand: `git diff parked/order-limits main -- netlify public/index.html public/css/landing.css README.md .env.example`.
3. Set the variables in Netlify (`MAX_ORDERS_TOTAL`, `MAX_ORDERS_PER_WEEK`, and `ORDERS_DISABLED` for the switch). Unset means no cap.

### Before it's useful again

- The caps read the GitHub orders log, which is removed (see Gang sheet, below). Count paid Checkout Sessions from Stripe instead; the kill switch never needed the log.
- The held-shirts check only sees 100 open Stripe sessions, enough while caps are small.
- The edge function would add a count call per minute (cached).

### Worth bringing back when

A run of shirts is limited by what can be printed in a week, or you want to close orders without a deploy. The kill switch alone is small (`ordersDisabled` in `constants.js` plus a check in `create-checkout.js`) and can come back without the caps.

## Gang sheet from Stripe orders (idea, parked 2026-12-22)

The goal: paid orders turn into a vinyl-cut gang sheet in Figma without retyping anything. Nothing is built yet.

The GitHub orders log was the first step towards this and is now removed: a Stripe webhook appended each paid order to `orders/orders.jsonl` in the private repo `talkingshirt-orders`. It only duplicated Stripe, and on the first real paid order its GitHub token had expired unnoticed, so the order went unrecorded. Stripe is the record now: the text and size are on every payment's metadata.

### The plan

1. **Read** paid orders straight from Stripe: Checkout Sessions with `payment_status: "paid"` and a `metadata.custom_text`, and no `metadata.printed`. A session without `custom_text` isn't one of ours (a Payment Link, a dashboard test).
2. **Build** the sheet in Figma: each word in the shirt's font at print size, packed to the sheet width, mirrored for heat-transfer vinyl, each labelled with its ref and size. The ref is the session ID's last 6 characters, upper-cased. Figma's REST API can't create layers, so this runs through the Figma connector (plugin API), or a Figma plugin for no-Claude automation.
3. **Mark** them printed: set `metadata.printed` (the date) on each session, so the next sheet skips them.

Run it per print batch, on demand or on a weekly schedule.

### Decide before building

- Sheet width and maximum length (Cricut mat or plotter roll).
- The real print width, and whether it changes with shirt size (the 3D shirt draws a 20 cm print box).
- Mirrored HTV? Weeding borders, and the spacing between words.
- An existing Figma template, or a new one.

### Kept from the orders log

- **Webhook API versions:** Stripe renders events in the webhook's own API version, not the code's. This account's default is `2019-03-14`, where a Checkout Session has `shipping_rate` and no `shipping_cost` (which `isPickup` reads). Any new webhook should use the installed SDK's version (`node_modules/stripe/cjs/apiVersion.js`).
- **Expiring tokens:** fine-grained GitHub tokens expire with no warning. Anything that depends on one needs its expiry date written down.
- **Pickup or delivery:** `isPickup` in `constants.js` (the free shipping line).
- **The removed code:** the webhook (signature check on the raw body, safe against Stripe's retries) is in history: `git show c3858fe:netlify/functions/stripe-webhook.js`.
- **Outside the repo:** the Stripe webhook `we_1UpEA1…` is disabled (delete it in the dashboard), and `STRIPE_WEBHOOK_SECRET`, `GH_ORDERS_REPO` and `GH_TOKEN` are deleted from Netlify.

## Unused 3D shirt files (parked 2026-12-19)

`public/assets/models/shirt-rough.glb` (700 KB) and `shirt-sim-proxy.glb` (60 KB) were the earlier shirt cut from the Grab3D model, kept next to the CLO shirt to compare against. No page loaded them, so they are out of `main` and still in its history: `git checkout fdedc49 -- public/assets/models/shirt-rough.glb public/assets/models/shirt-sim-proxy.glb`. Worth bringing back only to compare the CLO shirt against the old cut.
