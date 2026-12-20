# 3D shirt plan (single source of truth)

_Every Claude session (Claude Code on Windows or Mac, cloud sessions, the claude.ai project) reads this before 3D-shirt work. If the plan changes, change it here in the same commit. Last updated 2026-12-20._

## Goal

The ordering page's flat PNG shirt becomes a WebGL 3D shirt that is the star of the page. The typed word is printed on the chest; the shirt zooms between an **edit** state and a **preview** state, inheriting the PNG's transition and position. The landing page is the **only** page: work is staged on `public/order.html` and promoted to `index.html`; the live `index.html` keeps the PNG until then. `/cloth.html` and `/3d.html` are test pages.

## Done (committed, verified)

- Zoom animates: camera framed once, fixed DPR-capped square buffer scaled by CSS, `refresh()` re-rasterises when the zoom settles (`public/js/order-shirt.js`).
- Ready-gate, no %-loader: shirt reveal waits on `await view.ready` (`public/order.html`).
- PNG removed from the 3D page; WebGL failure keeps the DOM `<input>` usable.
- Chrome only in preview + focused edit mode, in shared `landing.css`.
- Both materials dressed: `dressShirtScene()` colours every material in the loaded shirt (body + collar), on `order.html` / `3d.html` / `cloth.html`. On `cloth.html` the pieces merge with `useGroups` so the collar survives as its own material (verified headless on `3d.html` + `order.html`).

## The asset (Quincey, in CLO)

Decided in the CLO thread on 2026-12-20. The step-by-step is the "CLO tee checklist" page.

- Blank: AS Colour 5026 Classic, black only, S to 2XL. Colour comes from the design tokens, never CLO (CLO base colour stays white).
- Two fabrics: **Body** (V2_Cut_Sew_Knit_Jersey_1, 220 gsm) and **Collar** (V2_Cut_Sew_Knit_Rib_1). **The export has two materials, not one.**
- Knit normal maps: 256 px tiling tiles, `jersey-knit-normal-11mm.png` (Body) and `rib-knit-normal-11mm.png` (Collar), 11.4 × 11.1 mm each. Used in CLO for the look; **not exported** (Diffuse Map and Normal Map off in the export). Decided: the site tiles these files in code, because CLO's GLB export can't keep a repeating texture. The files are in the claude.ai project files (`clo-checklist/`) until the code step adds them to the repo. Hem/sleeve band 3D Seamline Normal Map off (it caused a dent). Double-needle hems: Texture topstitch, 2 lines, 6 mm apart.
- Export unchanged: glTF 2.0 GLB, Single object, **Thin**, Unified UV, one Particle Distance on every piece (18 mm; 15 mm measured 7,694 points and fails), must pass `scripts/clo-shirt.test.js` (4 open loops, +Z, centred, ≤ 6,000 solver points).
- **Not Thick**: it closes the open loops, roughly doubles the vertices and breaks the cloth sim.
- **No real folded hem** on the website file: a clean fold needs ~5 mm particle distance. Renders copy only.

## Current export (2026-12-20)

`public/assets/models/shirt.glb` in the working copy is the **18 mm** export: 5,384 solver points, 10,641 triangles, 2 materials (Body, Collar), no images, 316 KB. Passes all 5 export tests. Not yet committed.

Benchmark (`scripts/model/bench-cloth.mjs`, container CPU): 4.3 ms/frame, but still 27 mm off rest after 5 s (the old 25 mm shirt: 2.3 ms, 1.7 mm). The 15 mm export settled the same way, so it's the new arms-down shape against the cloth pins, not the point count. A code tuning job.

## Next (Claude, in code), in order

1. **Tile the knit in code**: with Unified UV, CLO bakes maps into one 2048 atlas over the whole shirt (~1 px/mm), so real-size knit turns to mush. Ship the 11 mm tiles and repeat them on the material with real-world UV scale instead. (Preserve normal/roughness maps when dressing; `dressShirt` must not overwrite `.map` / `.normalMap`.)
2. **KTX2**: compress textures with gltf-transform. **UASTC for normal maps**, ETC1S only for colour. Vendor `KTX2Loader` + transcoder (and Meshopt/Draco if used) under `public/js/vendor/three/addons/` from `three@0.187.0`.
3. **Fix the cloth settling** with the new shape (see Current export), then check the bench again.
4. **Rounded rim** on the 4 open edges (hem, sleeve ends, neckline) so single-layer edges don't look razor-thin.
5. **Print the word into the fabric UV texture** (decal stays as fallback).
6. **Minify + lazy-load three.js** (~250 KB off every load).
7. **Extend the export test** for textures/materials. **Keep the 6,000-point cap** (Quincey, 2026-12-20): the landing page is the only real page and its shirt may get cloth motion later. `/cloth.html` and `/3d.html` are test pages.
8. **Promotion**: replace `index.html`, delete `tshirt.png` and leftover PNG rules, fold `order.css` into `landing.css`, update `docs/3d-shirt.md` (stale PNG-fallback section). After a real-phone check.

## Superseded ideas (don't revive without asking Quincey)

- "One material" export: superseded by Body + Collar fabrics.
- ETC1S for all textures: wrong for normal maps.
- 40–80k-triangle T2: dropped. The cap stays so the landing shirt can move later; detail comes from the 18 mm mesh plus the tiled knit.

## Run & verify

- `npm run dev` → http://127.0.0.1:8899/order.html
- `npm test`
- Playwright headless screenshots: wait for `.stage.intro-done`, screenshot edit, type + blur, screenshot preview. Import chromium from the absolute `node_modules/playwright/index.mjs` path.
