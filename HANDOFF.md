# Handoff — the 3D shirt

_Resume-here snapshot for the next session (you on another machine, or a fresh Claude). The living,
detailed plan is **`docs/3d-shirt-plan.md`** — read that too; CLAUDE.md gates all 3D-shirt work on it.
Last updated 2026-12-20._

## The goal

The ordering page's flat PNG tee becomes a **WebGL 3D shirt that is the hero of the page**. You type a
word; it's printed on the chest; the shirt zooms between a focused **edit** state and a framed **preview**
state. The shirt should look like a clean, slightly-thick matte black tee (CLO's "Thick" look) — **not** a
buckling cloth sim. Work is staged on `public/order.html`; the live PNG `index.html` is untouched until
promotion. Longer arc: KTX2 textures, then promote the 3D page over `index.html`.

## What's done (committed + on `origin/main`, through `3201b60`)

- **The shirt asset is `shirt-V7.glb`** — the CLO export at 18 mm particle distance: 5,384 solver points,
  4 open loops, 0 non-manifold, 316 KB. Clean, light, **under the 6k cloth cap**. All three pages load it.
  `shirt.glb` (the older 18 mm export) stays only as the export-contract reference the tests run against.
- **Thickness in code** (`public/js/shirt-shell.js` three-free maths + `public/js/shirt-thickness.js`
  three wrapper): welds, builds an inner layer pushed in 2 mm along the smooth normals, and a half-round
  rim closing the 4 open edges — matches CLO's "Thick" export so we keep shipping Thin. Used on all three
  pages; rebuilt each frame where the cloth moves. Verified against `shirt-V3.glb` (the CLO Thick reference).
- **Smoothing kills the folds** (`smoothShirt` in `shirt-shell.js`): Taubin (λ/μ, shrink-free) smoothing of
  the welded mesh, run after the merge on every page. Softens the CLO drape's baked folds.
- **No more armpit scrunch**: the buckle was the cloth settle sagging the loose sides under gravity. The
  settle is now very gentle (`CLOTH` gravity 0.3) and the soft map **pins the sides** (no side-looseness
  term), so it can't buckle.
- **Subtle cloth settle** on `order.html` (`order-shirt.js`): the same solver as `cloth.html`; settles on
  load then stops (settle-and-rest), rendering goes back on-demand. The print rides the cloth via a
  live-attribute decal.
- **Knit normal in code** (`public/js/tshirt-look.js`): per-material tiling normal (jersey/rib), repeat
  sized from the shirt's measured metres-per-UV. Baked: tile 18 mm, `NORMAL_SCALE` 1, anisotropy 1.
- **Cursor light** (desktop, `order-shirt.js`): a soft point light that follows the cursor; intensity 0.6,
  1 m standoff. Off on touch.
- **order.html interaction polish**: the invisible chest `<input>` can't be range-selected (collapses to a
  caret; Ctrl/Cmd+A blocked) and is out of the tab order (`tabindex="-1"`); count + clear sit 24 px off the
  word on mobile too; the footer is `position: fixed` (order.css only) so it slides up from below.
- **`?tune` panels**: `order.html?tune` (knit + physics + cursor light) and `cloth.html` (always on) have
  live sliders — temporary dev scaffolding, remove before promotion.
- Tests: `npm test` green (54), including `scripts/shirt-shell.test.js` (watertight shell, inner at
  thickness, Taubin doesn't deflate).

## What's next

1. **Real-phone pass** (headless can't judge any of this): cloth-settle feel + perf, the mobile footer
   slide direction (visual-viewport pinning, see `docs/mobile-keyboard-bugs.md`), knit scale, cursor light.
2. **Knit level**: on the now-smooth surface the knit's grid is the most visible texture. Kept at the
   user's request; drop `NORMAL_SCALE` (tshirt-look.js) toward 0.3–0 if it reads as noise.
3. **KTX2 / texture compression** (plan step) when real textures ship.
4. **Prune unused GLBs**: `shirt-V4.glb` (committed, unused) and the untracked `shirt-V3.glb` (8 MB
   reference, "don't ship"), `shirt-V5.glb` (20 open loops, abandoned), `shirt-V6.glb` (12k, superseded).
   Keep only `shirt.glb` + `shirt-V7.glb`.
5. **Remove the `?tune` tuners** and bake any final values.
6. **Promotion**: replace `index.html` with the 3D page, delete `tshirt.png` + the PNG rules, fold
   `order.css` into `landing.css`, update `docs/3d-shirt.md`. After a real-phone check.

## Decisions, and why

- **V7 (18 mm, 5,384 pts) is the shirt.** Earlier trials: V4 (70 k, too heavy for cloth), V6 (12 k, clean
  but over the cap), V5 (20 open loops — seams not welding, abandoned). V7 is clean **and** under the cap.
- **Thickness in code, not CLO's Thick export.** Thick closes the open loops and doubles the vertices,
  which breaks the cloth sim and bloats the file. So always export **Thin** and rebuild the Thick look.
- **Taubin, not plain Laplacian, for smoothing** — repeated Laplacian shrinks the mesh; Taubin is
  shrink-free (confirmed by a unit test and the literature).
- **The settle was the scrunch.** Diagnosed by rendering raw vs settled: gravity sagging the loose
  sides/sleeves made the armpit buckle. Fix = gentle gravity + pin the sides. Realism was dropped in favour
  of a clean mockup — the user had been fighting the buckling all day.
- **Knit kept despite the grid** — the user's call; it's a one-number dial if they change their mind.
- **Footer pinned in `order.css` only** — `index.html` must stay untouched (CLAUDE.md), and it shares
  `landing.css`, so the fix is scoped to the page that needs it.
- **`shirt.glb` stays as the contract reference** — the export test (`scripts/clo-shirt.test.js`) runs on
  it; the pages load V7.

## Files that matter

| File | Role |
|------|------|
| `docs/3d-shirt-plan.md` | **The living plan / single source of truth.** Read first. |
| `public/order.html` | The hero page: importmap, keyboard pin, intro + ready-gate, the hidden `<input>`, the `?tune` panel. |
| `public/js/order-shirt.js` | The shirt view: load V7, smooth, merge, dress, thicken, cloth settle-and-rest, live-attribute decal, cursor light, zoom buffer. `createShirtView(canvas,{onError})`. |
| `public/js/shirt-shell.js` | Three-free geometry maths: `smoothShirt()` (Taubin) + `buildShell()` (inner layer + rim). Unit-tested. |
| `public/js/shirt-thickness.js` | Three wrapper over `shirt-shell`: `thickenShirt(outerMesh,opts)` → `{ group, update }`. |
| `public/js/tshirt-look.js` | `token()`, `dressShirtScene()`, knit tiling (`tuneKnit`, `knitLoaded`), `NORMAL_SCALE`. |
| `public/js/cloth.js` | The XPBD cloth solver (`createCloth`). Plain JS, shared. |
| `public/js/clo-shirt.js` | `joinSeams`, `syncRender`, `openLoops`, `seamProblems`. Plain JS, shared. |
| `public/css/landing.css` | Shared chrome: zoom, the edit/preview transition, count/clear/pencil, header/footer drawers, About slide. |
| `public/css/order.css` | order.html-only: canvas intro, invisible-input selection fix, the fixed footer. |
| `public/cloth.html` / `public/3d.html` | Sandboxes: live cloth sim (with `?`-less always-on tuner) and a static orbit view. |
| `public/assets/models/shirt-V7.glb` | The live shirt. `shirt.glb` = contract reference; V3/V4/V5/V6 are superseded (prune). |
| `scripts/clo-shirt.test.js`, `scripts/shirt-shell.test.js` | The export contract + the shell/smoothing maths. |
| `.claude/CLAUDE.md` | Design-system rules + the canvas-interaction exception; gates 3D work on the plan doc. |

## Run & verify

- Dev: `npm run dev` → the printed `127.0.0.1:<port>`; open `/order.html` (or `?tune`), `/cloth.html`, `/3d.html`.
- Tests: `npm test`.
- Headless screenshots via the installed Playwright (chromium) — but **feel, phone perf, keyboard and the
  cloth settle must be checked on a real phone**; the container's software renderer can't judge them.
