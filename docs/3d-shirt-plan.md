# 3D shirt plan (single source of truth)

_Every Claude session (Claude Code on Windows or Mac, cloud sessions, the claude.ai project) reads this before 3D-shirt work. If the plan changes, change it here in the same commit. Last updated 2026-12-20._

## Goal

The ordering page's flat PNG shirt becomes a WebGL 3D shirt that is the star of the page. The typed word is printed on the chest; the shirt zooms between an **edit** state and a **preview** state, inheriting the PNG's transition and position. **Done (2026-12-20): `index.html` IS the live 3D page** — the PNG, `order.css`, and the `order.html` / `cloth.html` / `3d.html` sandboxes have all been removed; `order.css` folded into `landing.css`.

## Done (committed, verified)

- Polish pass 1, sharp render + clean knit (2026-12-21). Three causes of the fuzz and the zigzag/"camouflage"
  patches, all fixed:
  - **Render at the screen's resolution.** The canvas used to be the whole shirt square (364vw on phones,
    ~3600px on desktop) with a buffer capped at 2048px and stretched by CSS (about 1.8x on desktop, 2x on
    phones, and a ~700px frame stretched 5x for the 600ms zoom-in). Now the canvas is a viewport-sized layer
    in `.stage` (`100% x 100lvh`, so the keyboard never rebuilds its buffer) and an empty `.tshirt-frame`
    keeps the old square (the zoom, the intro rise). `syncView()` in `order-shirt.js` reads both rects and
    sets `camera.setViewOffset` (`viewOffset()` in `order-text.js`, unit-tested), so the canvas draws only
    its window of the shirt at device resolution (`PIXEL_BUDGET` 6e6 px). One rAF loop draws while the cloth
    settles or the frame moves (`follow()`: transition events + a ResizeObserver) and stops when still, so
    the zoom is sharp on every frame. `refresh()` and `RENDER_CAP` are gone.
  - **Smoothing no longer slides vertices sideways.** `smoothShirt()` moved vertices toward their
    neighbours in all directions, which reshaped triangles away from their UVs (measured: per-triangle
    stretch went from 0.95–1.07 in the CLO export to 0.62–1.24). The knit then had a different scale and
    direction in every triangle. Now each vertex moves only along its normal; stretch stays at the export's
    (0.87–1.07 at p5–p95), the folds still smooth out. Unit-tested (a flat sheet doesn't move).
  - **Knit mip levels built by hand** (`knitMips()` in `tshirt-look.js`): each level is Gaussian-blurred
    (wrapping) before downscaling and levels of 32px and under are flat, so the knit fades out where the
    screen can't draw it instead of aliasing. Result: an even, fine knit in edit on high-DPI screens
    (~8 px/mm), a faint one on a 1080p desktop (~4 px/mm, where a 1 mm stitch column is only 4px), none in
    preview. Tile 18 mm / `NORMAL_SCALE` 1 / anisotropy 1 unchanged.
  - Also: the no-WebGL fallback input was white on the white page since the PNG was removed; it now takes
    the page's text colour.
- Polish pass 2, print as ink (2026-12-21): the chest decal now carries the cloth's own UVs (`uv`) next to
  the word's flat projection (`uv1`, `tex.channel = 1`), so its material takes the body's knit normal map
  (`INK_KNIT` 1.5x the cloth's relief; white ink shows relief far less than black sheen) and is slightly
  see-through (`INK_OPACITY` 0.94). Subtle by nature: visible on high-DPI screens up close, not at 1080p.
  Dropped from the plan after measuring: the edge bleed (under 1 px on screen, only softens the text) and
  the 4096 px text canvas (the print box tops out at 800 CSS px, so 2048 px already covers it). This
  replaces the old "print the word into the fabric UV texture" step.
- (Superseded by the entry above) Zoom animates: camera framed once, fixed DPR-capped square buffer scaled by CSS, `refresh()` re-rasterises when the zoom settles (`public/js/order-shirt.js`).
- Ready-gate, no %-loader: shirt reveal waits on `await view.ready` (`public/order.html`).
- PNG removed from the 3D page; WebGL failure keeps the DOM `<input>` usable.
- Chrome only in preview + focused edit mode, in shared `landing.css`.
- Both materials dressed: `dressShirtScene()` colours every material in the loaded shirt (body + collar), on `order.html` / `3d.html` / `cloth.html`. On `cloth.html` the pieces merge with `useGroups` so the collar survives as its own material (verified headless on `3d.html` + `order.html`).
- Subtle cloth settle on `order.html`: the static shirt now runs the same solver as `cloth.html`
  (merge → `joinSeams` → `soft` weights → `createCloth`) and settles into a relaxed drape on load, then
  the loop stops (`SETTLE_EPS` / `SETTLE_MAX_FRAMES`) and rendering is on-demand again. The print rides
  the cloth via a live-attribute decal (the old `DecalGeometry` is gone). Baked settings in `CLOTH`
  (gravity 2.5, damping 20, attachSoft 1e-3, bend 5e-3, chosen on the tuner); still tunable live via
  `order.html?tune`. Feel + phone perf still want a real-device check. (Drape/life, not wrinkle removal.)
- Fix the folds/scrunch (2026-12-20): the armpit/side buckle was the cloth settle (gravity sagging the
  loose sides) on top of the CLO drape's folds. Fix: `smoothShirt()` in `shirt-shell.js` — Taubin (λ/μ,
  shrink-free) smoothing of the welded mesh, run after merge on all three pages, softens the baked folds.
  The settle is now very gentle (`CLOTH` gravity 0.3, attachSoft 8e-4) and the soft map pins the sides (no
  side-looseness term) so the armpit can't buckle. Knit kept as-is (its grid now the most visible texture;
  lower `NORMAL_SCALE` if unwanted). Unit-tested (`scripts/shirt-shell.test.js`: count preserved, no deflate).
- V7 shirt + order.html polish (2026-12-20): pages load `shirt-V7.glb` (clean 4-loop 18 mm export, 5,384
  solver points — **under the 6k cap**: fixed geometry, light, passes the export contract). Supersedes the
  V4 (70k) and V6 (12k) trial exports. Cursor light softened (intensity 0.6, standoff
  1 m, decay 1) so it's a gentle wash not a metallic hotspot. The invisible chest `<input>` can no longer
  reveal itself — transparent `::selection` + `user-select: none` at `intro-done` (`order.css`). Edit→preview
  snaps the count/clear out instantly (no lingering) while the pencil still fades in after the zoom. The
  About slide moves the footer in lockstep with the stage: the preview drawer moved to the `translate`
  property (base, with the header), freeing `transform` for the About slide at slow (with the stage).
- order.html input + chrome polish (2026-12-20): the chest input can't be range-selected (a `select`
  handler collapses any range to a caret; Ctrl/Cmd+A blocked) so the drawn caret never breaks, and it's
  out of the tab order (`tabindex="-1"`). Count + clear sit 24px off the word on mobile too, not the stage
  edges (the `--chest-text-height` ResizeObserver now runs on both; the desktop-only `@media` block is
  gone). Footer pinned `position: fixed` bottom in `order.css` (mirrors the fixed header) so it slides
  straight up from below instead of riding up the flex column as the keyboard closes — **mobile slide needs
  a real-phone check** (visual-viewport pinning, per docs/mobile-keyboard-bugs.md); `index.html` footer
  untouched.
- Knit tiled in code: `dressShirt()` assigns a tiling normal map per material — jersey on the body, rib
  on the collar (`public/assets/models/textures/`), `RepeatWrapping`. `dressShirtScene()` measures the
  shirt's real metres-per-UV and sizes the tile to `TILE_*_MM`, so it survives a re-export at a different
  UV scale. Baked (chosen on a real screen): tile **18 mm**, `NORMAL_SCALE = 1`, anisotropy **1** — coarser
  + gentler than real so the knit doesn't shimmer on matte black. On-demand pages `await knitLoaded()`.
- Thickness in code (CLO "Thick" look while shipping Thin): `public/js/shirt-thickness.js` (three wrapper)
  over `public/js/shirt-shell.js` (three-free maths, unit-tested in `scripts/shirt-shell.test.js`). Welds,
  builds an inner layer pushed in `thickness` (2 mm) along the smooth normals (flipped winding), and a
  half-round rim (`segments` 6) closing the four open loops. Used on `3d.html`, `order.html` (rebuilt each
  settle frame) and `cloth.html` (rebuilt each frame from the moving thin mesh); the solver + print stay on
  the thin mesh. Verified: closed watertight mesh, and code-thick on a given export matches CLO's Thick of
  the same export (headless front/chest/hem compare vs `shirt-V3.glb`).

## The asset (Quincey, in CLO)

Decided in the CLO thread on 2026-12-20. The step-by-step is the "CLO tee checklist" page.

- Blank: AS Colour 5026 Classic, black only, S to 2XL. Colour comes from the design tokens, never CLO (CLO base colour stays white).
- Two fabrics: **Body** (V2_Cut_Sew_Knit_Jersey_1, 220 gsm) and **Collar** (V2_Cut_Sew_Knit_Rib_1). **The export has two materials, not one.**
- Knit normal maps: 256 px tiling tiles, `jersey-knit-normal-11mm.png` (Body) and `rib-knit-normal-11mm.png` (Collar), 11.4 × 11.1 mm each. Used in CLO for the look; **not exported** (Diffuse Map and Normal Map off in the export). Decided: the site tiles these files in code, because CLO's GLB export can't keep a repeating texture. The files are in the repo at `public/assets/models/textures/`. Hem/sleeve band 3D Seamline Normal Map off (it caused a dent). Double-needle hems: Texture topstitch, 2 lines, 6 mm apart.
- Export unchanged: glTF 2.0 GLB, Single object, **Thin**, Unified UV, one Particle Distance on every piece (18 mm; 15 mm measured 7,694 points and fails), must pass `scripts/clo-shirt.test.js` (4 open loops, +Z, centred, ≤ 6,000 solver points).
- **Export Thin, not Thick**: Thick closes the open loops, doubles the vertices and breaks the cloth sim.
  The Thick *look* is rebuilt in code (`shirt-thickness.js`), so always export Thin.
- **No real folded hem** on the website file: a clean fold needs ~5 mm particle distance. Renders copy only.
- **Keep it under the 6,000-point cap.** `shirt-V4.glb` (the latest Thin export, with the wrinkle/hem fixes)
  is 69,740 solver points — ~12× the cap — so it can't drive the cloth sim or ship as-is. The shipped
  `shirt.glb` must be a light Thin export (the current one is 5,384 points but from the older, wrinklier
  geometry). **To get the V4 look shipped: re-export it from CLO at a coarse particle distance (~18 mm),
  like the current `shirt.glb`, so it lands under 6,000 points.** Then it drops straight in — the code
  thickness + knit + settle all read `shirt.glb` and adapt. `shirt-V3.glb` (Thick) is a reference only; don't ship it.

## Current export (2026-12-20)

`public/assets/models/shirt.glb` in the working copy is the **18 mm** export: 5,384 solver points, 10,641 triangles, 2 materials (Body, Collar), no images, 316 KB. Passes all 5 export tests. Not yet committed.

Benchmark (`scripts/model/bench-cloth.mjs`, container CPU): 4.3 ms/frame, but still 27 mm off rest after 5 s (the old 25 mm shirt: 2.3 ms, 1.7 mm). The 15 mm export settled the same way, so it's the new arms-down shape against the cloth pins, not the point count. A code tuning job.

## Next (Claude, in code), in order

1. **KTX2**: compress textures with gltf-transform. **UASTC for normal maps**, ETC1S only for colour. Vendor `KTX2Loader` + transcoder (and Meshopt/Draco if used) under `public/js/vendor/three/addons/` from `three@0.187.0`. (The knit tiles ship as PNG today; this compresses them.)
2. **Fix the cloth settling** with the new shape (see Current export), then check the bench again.
3. **Rounded rim** on the 4 open edges (hem, sleeve ends, neckline) so single-layer edges don't look razor-thin.
4. **Print the word into the fabric UV texture** (decal stays as fallback).
5. **Minify + lazy-load three.js** (~250 KB off every load).
6. **Extend the export test** for textures/materials. **Keep the 6,000-point cap** (Quincey, 2026-12-20): the landing page is the only real page and its shirt may get cloth motion later.
7. **Promotion — DONE (2026-12-20)**: `index.html` rebuilt as the 3D page (keeps its OG/Twitter meta,
   indexable, no `?tune` tuner), `tshirt.png` + PNG rules deleted, `order.css` folded into `landing.css`,
   the three sandbox pages removed, `scripts/dev.mjs` links trimmed. three.js still unminified (next). On-WebGL-fail
   the plain input is the fallback (no PNG). **Still wants a real-phone check** of the live page.

## Superseded ideas (don't revive without asking Quincey)

- "One material" export: superseded by Body + Collar fabrics.
- ETC1S for all textures: wrong for normal maps.
- 40–80k-triangle T2: dropped. The cap stays so the landing shirt can move later; detail comes from the 18 mm mesh plus the tiled knit.

## Run & verify

- `npm run dev` → the printed `127.0.0.1:<port>/` (index is the 3D page)
- `npm test`
- Playwright headless screenshots: wait for `.stage.intro-done`, screenshot edit, type + blur, screenshot preview. Import chromium from the absolute `node_modules/playwright/index.mjs` path.
