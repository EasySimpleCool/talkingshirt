# To do later

Written 2026-12-19. Things that can wait. Parked features (order limits, design tooling) are in `future-enhancements.md`; the 3D work is in `3d-shirt.md`.

## Needs you (a few minutes each)

- [ ] Place a test Order on the live site and confirm it reaches Stripe and the orders log. The `/api/create-checkout` route has only just gone live.
- [ ] Delete the stale Netlify env vars: `ORDERS_DISABLED`, `MAX_ORDERS_TOTAL`, `MAX_ORDERS_PER_WINDOW`, `ORDER_WINDOW_DAYS`. They do nothing now.
- [ ] Open `/order.html` on your 3 phones — the real ordering page with the 3D shirt. Watch for: the keyboard open/close, and above all whether the selection handles + magnifier loupe land on the drawn word (the hidden input is the source of truth). Also `/cloth.html` for the sway/frame rate if you want.
- [ ] Delete `_incoming/` (untracked). The `rm` is blocked in my sandbox, so run it yourself: `rm -rf _incoming`.

## Site cleanup (judgement calls)

- [x] Old branches: 5 merged local and 7 merged remote deleted. Three unmerged remote branches kept (they hold unique commits): `claude/auto-focus-input-animation-f79uuv`, `claude/remove-emoji-input-xa201l`, `claude/tshirt-positioning-c4z5ew` — delete if you don't want that work.
- [ ] Make `/` fully static. The home edge function now only sets the price on the button and a failed checkout's notice. The label could live in `index.html` and the notice be read in the page, which removes the edge function and `deno.lock`.
- [ ] Shrink `public/assets/images/tshirt.png` (547 KB, loaded on every visit) and `docs/tshirt-align.png` (546 KB, only named in a comment in `index.html`).
- [ ] Decide whether the GitHub orders log is worth keeping. It holds customers' phone numbers, and Stripe already records each order.
- [ ] Confirm the checkout rate limit actually enforces (20 requests a minute per IP). It has only been checked to exist.

## 3D shirt

The ordering page with the 3D shirt is built at `/order.html` (type on the shirt, hidden input is the source of truth). Next:

- [ ] **Prove `/order.html` on the phones** (see "Needs you"), fine-tune the chest framing against the live PNG page, then **promote it to `index.html`**. Promotion adds: keep the PNG as the instant first paint + lazy-load three.js, handle WebGL context loss on iOS, and minify/tree-shake three.js (~420 KB gz).
- [ ] Tap-to-place caret on the shirt (raycast the chest to a character).
- [ ] Optional: a higher-roughness CLO re-export for a more cotton look; text on the UVs instead of a decal.
- [ ] Check the WebKit text-weight difference on a real iPhone (the print looked thinner in headless WebKit).
- [ ] Cloth sandbox only (not the ordering page): retune the feel presets by hand, sleep-when-settled, reduced motion, tilt-driven swing.
