# Handoff — the 3D shirt as the hero

_Written for whoever resumes this (you on another machine, or a fresh Claude session). Last updated 2026-12-20._

## The goal

Turn the ordering page's flat PNG t-shirt into a **WebGL 3D shirt that is the star of
the page**. The typed word is printed onto the shirt's chest and the shirt zooms between a
hyper-focused **edit** state and a framed **preview** state. The 3D shirt inherits the exact
transition, timing and positioning the PNG had — it drops into the spot the image occupied.

Longer arc: author the shirt at **T2 fidelity** (~40–80k tris + a tiling fabric normal/
roughness map, KTX2-compressed), print the text **into the fabric UV texture** so it rides
the cloth and catches the normal-map light, and eventually **promote** the 3D page over the
live PNG `index.html`.

Work is **staged on `order.html`** (shirt) while the live PNG `index.html` keeps serving;
the **chrome animation** is the one piece built on the live page, because it's shirt-agnostic
(shared `landing.css`).

## What's done (committed, verified)

Verified visually with Playwright headless screenshots (headless Chromium renders WebGL via
SwiftShader) and `npm test` (green).

- **Zoom now animates.** The edit↔preview zoom was dead because the camera was re-framed and
  a huge WebGL buffer reallocated on every `ResizeObserver` tick during the zoom. Now the
  camera is framed **once** and the scene renders into a **fixed, DPR-capped square buffer**
  that CSS scales through the zoom — exactly as the PNG was scaled. `refresh()` re-rasterises
  only when the zoom settles. (`public/js/order-shirt.js`)
- **Ready-gate, no %-loader.** The intro typewriter (~2 s) starts immediately, but the shirt
  reveal / `intro-done` is gated on `await view.ready` so the intro never hands over to an
  unrendered canvas. On fast links the shirt is ready by the reveal beat; on slow links the
  intro soft-holds rather than popping onto a blank shirt. (`public/order.html`)
- **PNG deleted from the 3D page.** `order.html`/`order.css` are canvas-only. WebGL-fail keeps
  the DOM `<input>` visible so the store still works on the ~1% without WebGL.
- **Chrome only in preview + focused edit mode.** Header parks off-top and slides in on
  `.stage.is-zoomed-out` (preview); edit mode shows only shirt + count + clear and reclaims the
  header's vertical space. Built in shared `landing.css`, so the live `index.html` gets it too.
  success.html untouched.

## What's next

Build order (biggest unknowns first). Items 1–3 are best done **with the T2 asset in hand**.

1. **User authors the T2 `shirt.glb`** in CLO and drops it at
   `public/assets/models/shirt.glb` (see _Division of labour_). Everything else waits on this
   to be worth finishing.
2. **T2 loader pipeline** (`order-shirt.js`): add `KTX2Loader` (+ transcoder) and
   `MeshoptDecoder`/`DRACOLoader` to the `GLTFLoader`; vendor the decoders under
   `public/js/vendor/three/addons/`. `dressShirt` must **preserve** the model's normal/
   roughness maps (don't overwrite `.map`/`.normalMap`). Needs the three decoders vendored —
   `npm pack three@0.187.0` to extract them (three is vendored, not an npm dep).
3. **Print the text into the fabric UV texture** (replaces the `DecalGeometry` overlay). Reuse
   the existing word/caret canvas `draw()`; target the shirt material's albedo `map` at the
   chest UV rect. The decal already puts the word on the mesh in both states, so this is a
   fidelity upgrade whose payoff only shows on the T2 cloth — the decal is the fallback if the
   current model's UVs don't isolate cleanly.
4. **three.js minify + lazy-load.** Currently vendored **unminified** (`three.core.js` +
   `three.module.js`, loaded via a static importmap in `order.html`). Minified ≈ 170 KB vs
   ~422 KB gz — ~250 KB off every load, and it's what keeps the load inside the ~2 s intro.
5. **Extend the export contract** (`scripts/clo-shirt.test.js`) for the texture/compression
   expectations.
6. **Promotion:** replace `index.html` with the 3D page, delete `tshirt.png` + the leftover
   PNG rules/markup, fold `order.css` into `landing.css`. Final step, after a real-phone check.
7. **Stale doc:** `docs/3d-shirt.md` still describes the PNG fallback in its "ordering page"
   section — update before promotion.

## Decisions, and why

- **No visible %-loader; a ready-gate instead.** A `THREE.LoadingManager` tells us when the
  shirt is ready, but we don't surface a percentage. The ~2 s intro covers the load on wifi/4G,
  and the ready-gate (`await view.ready` before `intro-deleting`) prevents any flash of an empty
  canvas on slow links. A fixed _slower_ typewriter was rejected — it can't cover slow-4G
  (~12 s) without hurting everyone.
- **Print into the fabric UV texture, not a decal.** The UV print rides folds and catches the
  normal-map light in every framing; a projected decal can't. Developed against the current
  model's UVs, re-confirmed on the T2 export. Decal stays as the fallback.
- **Shirt staged on `order.html`; chrome built on `index.html`.** The shirt isn't ready to be
  the live page, but the chrome animation touches no shirt interaction, so it lands on the live
  page now (shared `landing.css`) and `order.html` inherits it.
- **three.js is vendored, not an npm dependency.** It lives unminified under
  `public/js/vendor/three/` (v0.187.0) and loads via importmap. Decoders for T2 must be
  vendored the same way.
- **Fixed, capped, CSS-scaled render buffer.** A still shirt costs nothing between keystrokes,
  and scaling one framed buffer through the zoom (instead of re-rendering per tick) is what
  makes the zoom animate at all. `RENDER_CAP` (2048) bounds the zoomed-in sharpness and cost.
- **Colour comes from the design token, not CLO.** `dressShirt()` applies
  `--output-color-tshirt-body` + sheen; the export is one material so this stays simple.

## Division of labour

- **You (CLO / asset):** author + export the T2 `shirt.glb` — geometry bump, tiling fabric
  **normal** (+ roughness) map, textures as **KTX2 (ETC1S)**, **one material**, passing the
  export contract (`scripts/clo-shirt.test.js`: 4 open loops, +Z, centred). Claude can't
  produce the asset.
- **Claude (code):** the loader pipeline, UV-print, minify/lazy-load, tests, promotion — all
  developed against the current model so it works the moment the T2 GLB is dropped in.

## Files that matter

| File | Role |
|------|------|
| `public/order.html` | The staged 3D page. Importmap for three, keyboard-pin script, intro sequence + ready-gate, the hidden `<input>` that stays the keyboard/caret source of truth. |
| `public/js/order-shirt.js` | **The shirt.** `createShirtView(canvas, { onError })` → `{ ready, setText, requestRender, refresh }`. Loads the GLB, dresses it, frames the camera once, draws the word/caret to a canvas texture, decals it onto the chest. The zoom fix + ready `Promise` live here. |
| `public/css/order.css` | Canvas-only styling + the intro fade/rise + the `.no-webgl` fallback (input stays usable). PNG rules removed. |
| `public/css/landing.css` | **Shared by index.html + order.html.** The chrome-in-preview animation (header slides from top, edit reclaims header height) lives here. |
| `public/js/tshirt-look.js` | `token()` + `dressShirt(material)` — colour + sheen from the design tokens. Must learn to preserve normal/roughness maps for T2. |
| `public/js/order-text.js` | `caretX()` — caret position in the centred word (unit-tested). |
| `public/assets/models/shirt.glb` | The model. Currently T0 (~171 KB, no textures). Replace with the T2 export. |
| `public/js/vendor/three/` | Vendored three.js v0.187.0 (unminified) + addons (GLTFLoader, DecalGeometry, RoomEnvironment). T2 decoders go under `addons/`. |
| `scripts/clo-shirt.test.js` | The CLO export contract (4 open loops, +Z, centred, one material). Extend for textures. |
| `scripts/order-shirt.test.js` | Unit tests for `caretX`. |
| `docs/3d-shirt.md` | Design notes. **Stale** on the ordering-page fallback — fix before promotion. |
| `.claude/CLAUDE.md` | Design-system rules (three-tier tokens, layout primitives) + the documented canvas-interaction exception. |

## Run & verify

- Dev server: `npm run dev` → http://127.0.0.1:8899/ (open `/order.html`).
- Tests: `npm test`.
- Visual check: Playwright headless screenshots — load the page, wait for `.stage.intro-done`,
  screenshot **edit**, then type a word + blur to drive **preview** and screenshot that.
  (Import `chromium` from the absolute `node_modules/playwright/index.mjs` path in an ESM
  script — `NODE_PATH` won't resolve it.)
