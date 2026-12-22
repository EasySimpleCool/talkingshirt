# 3D shirt plan (single source of truth)

_Every Claude session (Claude Code on Windows or Mac, cloud sessions, the claude.ai project) reads this before 3D-shirt work. If the plan changes, change it here in the same commit. How the shirt works is in [docs/3d-shirt.md](3d-shirt.md). Last updated 2026-12-21._

## Goal

A WebGL 3D shirt that is the star of the ordering page. The typed word is printed on the chest; the shirt zooms between an **edit** state and a **preview** state. It should read as a clean, slightly thick, matte black tee, not a buckling cloth sim. **`index.html` is the live 3D page** (since 2026-12-20).

## Done (committed, verified headless)

**Physics: the cloth sways behind the turn, 2026-12-21**

- The turn now rotates the solver's targets instead of the mesh, so the collar and chest (and the word) turn with the drag and the loose hem follows late, swings and settles. Kept clean on purpose: tiny gravity, stiff bend, a spring for the swing back, a 30 mm leash (`CLOTH`, `TURN_FOLLOW` / `TURN_RETURN` in `order-shirt.js`; `stray` in `cloth.js`; `springTo()` in `order-text.js`). Reduced motion keeps the rigid turn. What was measured and why: `docs/3d-shirt.md`, "The cloth's motion".

**Drag to turn, 2026-12-21**

- In preview, a sideways drag turns the shirt up to 45° either way (a 90° cone toward the viewer, so the back never shows); it swings back to front on release and when going into edit. Preview only. `turnGoal()` in `order-text.js` sets the goal; the page script owns the pointer gesture. (Built rigid: one `THREE.Group` rotating. The cloth took over the same day, above.) Details in `docs/3d-shirt.md`, "Turning".

**Polish pass, 2026-12-21**

- **Sharp render.** The canvas used to be the whole shirt square with a buffer capped at 2048 px, stretched by CSS (about 1.8x on desktop, 2x on phones; the zoom-in stretched a ~700 px frame 5x for 600 ms). Now the canvas is a viewport-sized layer in `.stage` and an empty `.tshirt-frame` keeps the square that CSS zooms and raises. `syncView()` (`order-shirt.js`) sets the camera's view offset from the two boxes (`viewOffset()` in `order-text.js`, unit-tested), so the canvas draws only its window of the shirt at device resolution (`PIXEL_BUDGET` 6e6 px). One rAF loop draws while the cloth settles or the frame moves, then stops. `refresh()` and `RENDER_CAP` are gone.
- **Knit patches fixed at the root.** `smoothShirt()` slid vertices sideways, reshaping triangles away from their UVs (per-triangle stretch went from 0.95–1.07 in the CLO export to 0.62–1.24), so the knit had a different scale and direction in every triangle. It now moves vertices only along their normals. Unit-tested (a flat sheet doesn't move).
- **Knit mip levels built by hand** (`knitMips()` in `tshirt-look.js`): blurred before downscaling, flat at 32 px and under, so the knit fades out where the screen can't draw it instead of aliasing. Even, fine knit in edit on high-DPI screens (~8 px/mm); faint on a 1080p desktop (~4 px/mm: a 1 mm stitch column is 4 px); none in preview. Tile 18 mm / `NORMAL_SCALE` 1 / anisotropy 1 unchanged.
- **Print as ink.** The chest decal carries the cloth's UVs (`uv`) next to the word's projection (`uv1`), takes the body's knit normal (`INK_KNIT` 1.5) and is slightly see-through (`INK_OPACITY` 0.94). Subtle: visible up close on high-DPI screens. Dropped after measuring: an edge bleed (under 1 px on screen) and a 4096 px text canvas (the print box tops out at 800 CSS px). This replaces the old "print the word into the fabric UV texture" step.
- **Speed.** The page loads a minified three.js (`public/js/vendor/three-min/`, built from the untouched top-level `vendor/three/` (not deployed) by `npm run three:min`; `npm test` checks it is current): page JS 2.36 MB → 0.89 MB before compression. `index.html` imports the shirt code dynamically with `modulepreload` + a GLB `preload`, so the intro typewriter starts at once instead of waiting for three.js.
- **One shirt file.** The V7 export is now `shirt.glb` (the file the page loads and the tests check). V4 and V6 removed from the repo.
- **Fallback fixed.** With no WebGL the plain input was white on the white page (since the PNG went); it now takes the page's text colour.
- **Look chosen** (Quincey, from rendered presets): soft-studio lights (key 1.3 upper front-left, fill 0.5 from the right, environment 0.65), `sheen` 0.2, knit tile stays 18 mm.
- Dead code removed: the `?tune` hooks (`tuneKnit`, `setOptions`, `resettle`, `setCursorLight`), `onError` (the page uses `ready` rejecting).

**Earlier (2026-12-20)**

- Promotion: `index.html` rebuilt as the 3D page; `tshirt.png`, `order.css` and the `order.html` / `cloth.html` / `3d.html` sandboxes removed.
- The shirt: V7 export (18 mm, 5,384 solver points, 4 open loops, under the 6k cap).
- Thickness in code (`shirt-shell.js` + `shirt-thickness.js`): 2 mm inner layer + rounded rim, matching CLO's Thick while shipping Thin.
- No armpit scrunch: Taubin smoothing + a very gentle settle (`CLOTH` gravity 0.3) with the sides pinned.
- Knit tiled in code per material (jersey body, rib collar), sized from the shirt's measured mm-per-UV.
- Cursor light (desktop): soft point light, intensity 0.6, 1 m standoff.
- Input polish: the invisible chest input can't be range-selected or tabbed to; count + clear sit 24 px off the word; footer pinned `position: fixed`; edit→preview snaps the count/clear out.

## The asset (Quincey, in CLO)

- Blank: AS Colour 5026 Classic, black only, S to 2XL. Colour comes from the design tokens, never CLO (CLO base colour stays white).
- Two fabrics: **Body** (V2_Cut_Sew_Knit_Jersey_1, 220 gsm) and **Collar** (V2_Cut_Sew_Knit_Rib_1). **The export has two materials, not one.**
- Knit normal maps: 256 px tiling tiles, `jersey-knit-normal-11mm.png` (Body) and `rib-knit-normal-11mm.png` (Collar), 11.4 × 11.1 mm each. Used in CLO for the look; **not exported** (Diffuse Map and Normal Map off). The site tiles these files in code (`public/assets/models/textures/`), because CLO's GLB export can't keep a repeating texture. Hem/sleeve band 3D Seamline Normal Map off (it caused a dent). Double-needle hems: Texture topstitch, 2 lines, 6 mm apart.
- Export: glTF 2.0 GLB, Single object, **Thin**, Unified UV, one Particle Distance on every piece (**18 mm**; 15 mm measured 7,694 points and fails), must pass `scripts/clo-shirt.test.js` (4 open loops, +Z, centred, ≤ 6,000 solver points).
- **Export Thin, not Thick**: Thick closes the open loops, doubles the vertices and breaks the cloth sim. The Thick look is rebuilt in code.
- **No real folded hem** on the website file: a clean fold needs ~5 mm particle distance. Renders copy only.
- **Keep it under the 6,000-point cap** (Quincey, 2026-12-20): the landing shirt may get cloth motion later.

## Next, in order

1. **Real-phone pass** (headless can't judge it): the keyboard opening and closing with the viewport-sized canvas, zoom smoothness and frame rate at 3x, how the knit and ink read, the mobile footer slide, and the turn (that a sideways swipe isn't swallowed by the browser, how the drag and the swing-back feel). **Frame rate while turning matters most now**: the cloth steps every frame of a drag (4–7 ms on a desktop, untested on phones). If a phone stutters, try `substeps: 4` in `CLOTH` first.
2. **Physics, the endgame: a responsive shirt.** The turn sways (above). Open: how much sway Quincey wants (`attachSoft` with `gravity`, `damping`, `stray`), and whether anything else should move the cloth (the intro rise, the zoom, a breeze).
3. **Delete the stray local files** (untracked, not in git): `public/assets/models/shirt-V3.glb` (8 MB CLO Thick reference), `shirt-V5.glb` (abandoned export), `_incoming/shirt-V3-thick.glb` (a duplicate of V3).
4. **KTX2** when real textures ship: UASTC for normal maps, ETC1S only for colour. Vendor `KTX2Loader` + transcoder from `three@0.187.0`.
5. **Bundle** if load time still matters: one tree-shaken file instead of 13 requests (0.89 MB today).

## Superseded ideas (don't revive without asking Quincey)

- "One material" export: superseded by Body + Collar fabrics.
- ETC1S for all textures: wrong for normal maps.
- 40–80k-triangle T2: dropped. The cap stays so the landing shirt can move later.
- One CSS-scaled square canvas re-rasterised when the zoom lands: replaced by the viewport canvas + view offset.
- Plain (all-direction) Taubin smoothing: it distorts the UVs. Normal-only.
- GPU-generated mipmaps for the knit: they alias into moiré.

## Run & verify

- `npm run dev` → the printed `127.0.0.1:<port>/`
- `npm test` (run it from a path with a capital drive letter on Windows, `C:\…`; vitest fails every suite from `c:\…`)
- Playwright headless screenshots: wait for `.stage.intro-done`, screenshot edit, type + blur, screenshot preview. Import chromium from the absolute `node_modules/playwright/index.mjs` path. To check the drawn word still lands on the input, compare the bright pixels' bounding box with the input's rect.
