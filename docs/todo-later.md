# To do later

Written 2026-12-19. Things that can wait. Parked features (design tooling, the all-time order cap) are in `future-enhancements.md`; the 3D work is in `3d-shirt.md`.

## Needs you (a few minutes each)

- [ ] Delete the stale Netlify env vars: `ORDERS_DISABLED`, `MAX_ORDERS_TOTAL`, `MAX_ORDERS_PER_WINDOW`, `ORDER_WINDOW_DAYS`. They do nothing now.
- [ ] Open the live `/` on your 3 phones (the 3D shirt). Watch for: the keyboard opening and closing, the zoom's smoothness, how the knit and the print read, and whether the caret lands on the drawn word (the hidden input is the source of truth).
- [ ] Delete the stray shirt files (untracked, so `rm` is blocked for Claude): `rm -rf _incoming public/assets/models/shirt-V3.glb public/assets/models/shirt-V5.glb`.

## Site cleanup (judgement calls)

- [x] Old branches: 5 merged local and 7 merged remote deleted. Three unmerged remote branches kept (they hold unique commits): `claude/auto-focus-input-animation-f79uuv`, `claude/remove-emoji-input-xa201l`, `claude/tshirt-positioning-c4z5ew` — delete if you don't want that work.
- [ ] Make `/` fully static. The home edge function now only sets the price on the button and a failed checkout's notice. The label could live in `index.html` and the notice be read in the page, which removes the edge function and `deno.lock`.
- [ ] Delete or shrink `docs/tshirt-align.png` (546 KB, a leftover from the PNG shirt; nothing uses it).
- [x] The GitHub orders log is removed (2026-12-22): Stripe already records each order, and its token had expired unnoticed. What it was for, a Figma gang sheet, is now the `/vinyl-sheet` skill. The Stripe webhook is deleted. Left for you: revoke the old GitHub token, and archive the `talkingshirt-orders` repo.
- [ ] Keyboard access: nothing on `/` is a Tab stop, so the shop needs a mouse or touch. To bring it back, remove `tabindex="-1"` from the controls in `index.html`, but keep the About switch out of reach while editing.
- [ ] Confirm the checkout rate limit actually enforces (20 requests a minute per IP). It has only been checked to exist.

## 3D shirt

Live on `index.html`. What's next is in `3d-shirt-plan.md` ("Next, in order"). Smaller ideas that can wait:

- [ ] Tap-to-place caret on the shirt (raycast the chest to a character).
- [ ] Optional: a higher-roughness CLO re-export for a more cotton look.
- [ ] Check the WebKit text-weight difference on a real iPhone (the print looked thinner in headless WebKit).
- [ ] Handle a lost WebGL context on iOS beyond the current redraw-on-restore.
