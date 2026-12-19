# To do later

Written 2026-12-19. Things that can wait. Parked features (order limits, design tooling) are in `future-enhancements.md`; the 3D work is in `3d-shirt.md`.

## Needs you (a few minutes each)

- [ ] Place a test Order on the live site and confirm it reaches Stripe and the orders log. The `/api/create-checkout` route has only just gone live.
- [ ] Delete the stale Netlify env vars: `ORDERS_DISABLED`, `MAX_ORDERS_TOTAL`, `MAX_ORDERS_PER_WINDOW`, `ORDER_WINDOW_DAYS`. They do nothing now.
- [ ] Open `/cloth.html` on your phone: the sway presets, the trims, the frame rate.
- [ ] Delete `_incoming/` (untracked).

## Site cleanup (judgement calls)

- [ ] Delete old branches: 5 local (`claude/site-build-no-js-ncerow`, `experiment/streamlined-preview-flow`, `fix/preview-polish`, `refactor/component-library`, `zoom`) and about 10 on the remote. Check each is merged first. Keep `parked/*`.
- [ ] Make `/` fully static. The home edge function now only sets the price on the button and a failed checkout's notice. The label could live in `index.html` and the notice be read in the page, which removes the edge function and `deno.lock`.
- [ ] Shrink `public/assets/images/tshirt.png` (547 KB, loaded on every visit) and `docs/tshirt-align.png` (546 KB, only named in a comment in `index.html`).
- [ ] Decide whether the GitHub orders log is worth keeping. It holds customers' phone numbers, and Stripe already records each order.
- [ ] Confirm the checkout rate limit actually enforces (20 requests a minute per IP). It has only been checked to exist.

## 3D shirt

- [ ] In CLO, set the fabric colour to a near-black (`#1c1c1c` to `#2e2e2e`) and try a higher roughness, then re-export (File, Export, glTF 2.0 (GLB)). The pages use the file's own material, and pure black renders as a flat silhouette. See "Exporting from CLO" in `3d-shirt.md`.
- [ ] Retune the Calm, Soft and Lively presets for the bigger shirt, by feel on your phones.
- [ ] Let the shirt sleep when it has settled, so rendering can go back to on-demand.
- [ ] Add reduced-motion handling.
- [ ] Check the WebKit text-weight difference on a real iPhone (the print looked thinner in headless WebKit).
- [ ] Move the print from a decal onto the front-panel UVs.
- [ ] Type directly on the shirt: an invisible native input, a drawn caret, and tap to place the caret.
- [ ] Port into `index.html`: PNG fallback, losing the WebGL context on iOS, reduced motion, and the three.js size (about 420 KB gzipped before the model; minify or tree-shake).
- [ ] Optional: tilt-driven swing (iOS needs a permission prompt from a tap).
