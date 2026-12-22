# Handoff — the 3D shirt

_Resume-here snapshot. The living plan is **`docs/3d-shirt-plan.md`** (CLAUDE.md gates all 3D-shirt work on
it) and how the shirt works is **`docs/3d-shirt.md`**. Last updated 2026-12-21._

## The goal

The ordering page's hero is a **WebGL 3D shirt**: you type a word, it's printed on the chest, and the shirt
zooms between a focused **edit** state and a framed **preview** state. It should look like a clean,
slightly thick, matte black tee, **not** a buckling cloth sim. `index.html` is the live 3D page.

## What's done

Everything in the plan's "Done" list. The 2026-12-21 polish pass, in short:

- The shirt is drawn at the screen's real resolution on every frame (viewport-sized canvas + camera view
  offset), instead of one ≤2048 px picture stretched by the zoom.
- The knit's zigzag/camouflage patches are gone. The real cause was the smoothing sliding vertices
  sideways and distorting the UVs; it now moves them only along their normals. The knit's mip levels are
  also built by hand so it fades out instead of aliasing.
- In preview the shirt turns with a sideways drag (45° either way, swings back to front), and it is
  cloth: the hem lags the turn, swings and settles. Tuned to stay clean (no creases, no crumple when shaken).
- The look is Quincey's pick: soft-studio lights, sheen 0.2, 18 mm knit.
- The word is ink (knit shows through it), three.js is minified and loaded in the background, V7 is
  `shirt.glb`, the no-WebGL fallback is readable again.

## What's next

1. **Real-phone pass**: keyboard with the new canvas, zoom smoothness at 3x, how the knit and ink read, the turn,
   and above all the frame rate while turning (the cloth now steps every frame of a drag).
2. **Physics** (the endgame): the turn sways. Open: how much, and what else should move the cloth. See
   "The cloth's motion" in `docs/3d-shirt.md`.
3. Delete the stray untracked files (`shirt-V3.glb`, `shirt-V5.glb`, `_incoming/`).

## Decisions, and why

- **Viewport canvas, not a scaled square.** A square the size of the zoomed shirt can't be rendered at
  full resolution (3600+ px); drawing only the visible window can. CSS still owns the motion: the empty
  `.tshirt-frame` is animated, the canvas follows it.
- **Normal-only smoothing.** Plain Taubin doesn't shrink the mesh but still slides vertices across the
  surface, which wrecks any tiled texture. Measured, then fixed.
- **Hand-built mips for the knit.** A 1 mm stitch column is ~4 px on a 1080p desktop, right where GPU
  mipmaps alias. On such screens the knit is faint by design; it can't be both 1 mm and clearly drawn.
- **Minified three.js as a generated copy** (`vendor/three-min/`), because three 0.187.0 ships no minified
  build and `vendor/three/` must stay untouched. `npm test` guards against it going stale.
- **Thickness in code, export Thin**; **V7 (18 mm, 5,384 points)**; **gentle settle with pinned sides**;
  **6,000-point cap stays**: see the plan.

## Files that matter

| File | Role |
|------|------|
| `docs/3d-shirt-plan.md` | **The living plan.** Read first. |
| `docs/3d-shirt.md` | How the shirt works, the CLO export steps, the tuning constants. |
| `public/index.html` | The page: importmap, preloads, keyboard pin, intro + ready-gate, the hidden `<input>` driving the view. |
| `public/js/order-shirt.js` | The shirt view: `createShirtView(canvas, frame)` → `{ ready, setText, turnBy, faceFront }`. |
| `public/js/order-text.js` | Pure helpers: `caretX`, `viewOffset`, `turnGoal`, `springTo`. |
| `public/js/shirt-shell.js`, `shirt-thickness.js` | `smoothShirt` (normal-only Taubin), `buildShell` / `thickenShirt`. |
| `public/js/tshirt-look.js` | Tokens → colour and sheen; the tiled knit and `knitMips`. |
| `public/js/cloth.js`, `clo-shirt.js` | The XPBD solver; seam joining and export checks. |
| `public/css/landing.css` | All the page CSS: `.tshirt-frame` (zoom, rise), `.tshirt-canvas` (layer), chrome, drawers. |
| `vendor/three/`, `public/js/vendor/three-min/` | Untouched three.js (not deployed), and the minified copy the page loads (`npm run three:min`). |
| `public/assets/models/shirt.glb` | The shirt (the V7 export). |

## Run & verify

- `npm run dev` → open the printed `127.0.0.1:<port>/`.
- `npm test` (from a `C:\…` path on Windows, capital drive letter).
- Headless Playwright can check loading, alignment and still frames. **Feel, phone performance and the
  keyboard must be checked on a real phone.**
