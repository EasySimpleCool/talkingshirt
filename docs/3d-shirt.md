# 3D shirt (experiment, branch `experiment/motion-3d`)

The end goal is a 3D shirt that people type directly on. **It is now live: `index.html` renders the WebGL 3D shirt** (the flat PNG and the `3d.html` / `cloth.html` / `order.html` sandboxes have been removed). Run `npm run dev` and open `/`: the shirt loads, the typed word is drawn on the chest, and it zooms between edit and preview. The living build log is [docs/3d-shirt-plan.md](3d-shirt-plan.md).

## The principle

The GLB that CLO exports is the shipped asset. Nothing converts, simplifies, repairs or recolours it. If an export is wrong, fix it in CLO and export again. The pages use the file for the shape and for the material's roughness and specular. The shirt's colour and sheen come from the design tokens (see "The shirt's colour"), so colour is changed in the tokens, not in CLO. Nothing moves it: the shirt is used where CLO put it (hung on the avatar, about 0.8 m up), and the pages work from its bounds. The only thing they do is, for the simulation, join the seams (see "How the pages use the export").

## Files

- `public/assets/models/shirt.glb`: the shirt, exactly as exported from CLO (171 KB). 9 meshes, one per pattern piece (front, back, two sleeves, collar rib, two hem bands, two sleeve bands), 3,045 vertices and 5,555 triangles, 0.823 m wide and 0.775 m tall, front facing +Z, in metres, centred on the avatar and hung about 0.78 m up, as CLO exports it. Each seam is stored twice, once per piece. One material, no textures (its colour is ignored: the page sets the colour from a token).
- `public/js/clo-shirt.js`: the load-time part: `joinSeams` (the solver's mesh and the render-to-solver map), `syncRender` (copies the simulated positions into the render mesh), and `seamProblems` (what is wrong with an export, in words). Plain JS with no dependencies, like `cloth.js`. Tested in `scripts/clo-shirt.test.js`.
- `public/js/tshirt-look.js`: sets the shirt's colour and sheen from the `tshirt` tokens (`dressShirt`), and reads a token's colour (`token`). Browser only.
- `scripts/clo-shirt.test.js`: includes the export contract, run on the shipped `shirt.glb` by `npm test`.
- `scripts/model/`: `shirt-pieces.mjs` (reads a CLO GLB in Node for the test and the benchmark) and `bench-cloth.mjs` (times the solver on an export). They use the `@gltf-transform/core` dev dependency.
- `public/3d.html`: the sandbox for looking at the shirt. A three.js scene, the shirt, and the text as a decal on the chest. The field's text is drawn into a canvas texture, so typing redraws the canvas and nothing else.
- `public/cloth.html`: the shirt that moves (below).
- `public/order.html` + `public/css/order.css` + `public/js/order-shirt.js`: the ordering page with the 3D shirt (below). `public/js/order-text.js` holds the one pure helper (caret position), tested in `scripts/order-shirt.test.js`.
- `public/js/vendor/three/`: a pinned copy of three.js 0.187.0 (from npm; that release ships no minified build) plus the addons the sandbox uses: GLTFLoader (with BufferGeometryUtils and SkeletonUtils), OrbitControls, DecalGeometry and RoomEnvironment. Never edit these. To move to a new release: `npm pack three@<version>`, extract it, and copy the same files over, keeping the layout (`three.module.js` and `three.core.js` next to each other, addons under `addons/`). The import map in `3d.html` points at them.

## How the pages use the export

- **`3d.html`** (static) loads `shirt.glb`, dresses its material from the tokens, and frames it from its bounds. The decal is projected onto the piece the ray hits (the front panel).
- **`cloth.html`** (moving) loads the same file and:
  1. merges the 9 meshes into one render mesh (`mergeGeometries`), keeping CLO's normals and UVs;
  2. joins the doubled seams into a solver mesh (`joinSeams`): vertices at the same position, to 0.1 mm, become one, so every stretch and bend constraint crosses the seams. CLO puts both sides of a seam at exactly the same coordinates when the sewn pieces share a particle distance (checked: all 405 seam vertices of the current export coincide);
  3. checks the result (`seamProblems`): exactly 4 open edge loops (neck, hem, two sleeve ends) and no edge shared by three triangles. If not, the page shows what to fix in CLO and does not run;
  4. each frame, steps the cloth and copies the positions back to the render mesh (`syncRender`), then recomputes the render mesh's normals.

Because the render mesh keeps each piece's own vertices, each piece is shaded on its own: the collar rib, the bands and the seams show as soft lines, like a real garment, without any extra data. Smoothing across the seams would need the normals computed on the joined mesh and copied across; it isn't done.

## The ordering page (`order.html`)

`/order.html` is the live ordering page (`index.html`) with the flat `tshirt.png` replaced by the 3D shirt — a sandbox until it is proven on real phones, then it becomes `index.html`. It is a clone of `index.html`: the same intro typewriter, edit/preview zoom, count/clear/pencil, About panel, size and order form, and keyboard pinning, all unchanged. Three things differ:

- **The shirt.** A WebGL `<canvas>` takes the PNG's place inside `.tshirt-container`, so the existing CSS zoom (the container animating its `width`/`top`) resizes it exactly as it resized the PNG. `public/js/order-shirt.js` (`createShirtView`) loads `shirt.glb`, dresses it from the tokens, frames it **once** so the chest print lands where the PNG's chest guide did (`--chest-top` 0.27, 22% width) — the framing is a set of ratios, so it holds at every size. The canvas is a fixed square that the existing CSS zoom scales exactly as it scaled the PNG; nothing re-renders during the zoom. It renders on demand (a still shirt costs nothing between keystrokes) and re-rasterises at the new size only when the zoom settles (`view.refresh()`, capped at `RENDER_CAP` device px). No rotation and no cloth this round.
- **The word on the shirt.** The real `<input class="chest-text">` stays the keyboard/caret/selection source of truth but goes invisible once the intro ends (order.css), and the word + a blinking caret are drawn on the chest decal's canvas. The input sits at the chest with the same font, so the native selection handles and loupe land where the drawn word is. **That alignment is the unproven mobile risk — test it on the phones.**
- **The handoff.** During the intro the DOM input is still the visible text (identical to the live page); at `intro-done` it goes transparent and the shirt takes over (`live` flag + `syncShirt()` in the page's module).

Fallback: if WebGL can't start, the page adds `.no-webgl`, which shows the PNG and keeps the input visible — the live page's behaviour. (When promoting to `index.html`, also keep the PNG as the instant first paint and lazy-load three.js; order.html loads it directly.)

## The shirt's colour (tokens)

`public/js/tshirt-look.js` sets the material's colour and a soft sheen from the `tshirt` token set, in both pages. The file still supplies the shape and the material's roughness and specular. The tokens, in the output tier and named like the existing sets (`--output-color-default-fg`, `--output-color-system-error-accent`):

| Token | Used for | Resolves to |
|---|---|---|
| `--output-color-tshirt-body` | the cloth | `--modify-displaymode-color-black`, then `--input-color-black-0`: pure black, `#000000` |
| `--output-color-tshirt-sheen` | light catching the cloth's fuzz | `--modify-displaymode-color-bg`: white in light mode |

They are in `talkingshirt-tokens` and pinned in `public/css/tokens.css` (commit `4d18852`). There is no fallback: if a token is missing, the page says which one and stops. Never edit `tokens.css` by hand; add tokens in the tokens repo and re-pin it (README, Tokens).
Black needs the sheen. On its own, a pure black material renders as a flat silhouette: with no colour for the light to scatter, only the sheen shows the folds, the collar rib and the seams. The strength is `sheen: 0.5, sheenRoughness: 0.5` in `dressShirt`; `sheen: 1, sheenRoughness: 0.35` is more satin. A brighter environment or a rim light turns the shirt grey, so don't. The print's ink is still the `--output-color-bg` token.

## Cloth (a shirt that moves)

`/cloth.html`: drag sideways to spin the shirt (it only turns about its vertical axis, and keeps turning when thrown), double-tap to face front, pick a feel (Calm, Soft or Lively) and tick Breeze for a gust. The shirt lags behind the turn, ripples and settles, and the text rides on it.

- `public/js/cloth.js`: the solver, plain JS with no dependencies (XPBD cloth: stretch and bend constraints, small steps, no collisions). Every point is also tied to its place on the shirt by a soft attachment. `soft` runs from 0 (pinned) to 1 (loosest), so the shirt keeps its shape and only sways where it is loose. That replaces needing a body collider inside it. Tested in `scripts/cloth.test.js`.
- `cloth.html` sets the softness map (collar and shoulders pinned, the chest nearly rigid, the hem and sleeve ends loose) from the solver mesh. The text decal reuses the render mesh's position and normal attributes, with only its own index and UVs (a flat projection of the rest pose), so the print follows the cloth for free. This is why `DecalGeometry` isn't used here: it is built once for a static mesh.

The solver has 2,823 particles (the 3,045 render vertices, joined). `scripts/model/bench-cloth.mjs` measures it: about 15 to 25% more than the earlier 2,589-particle shirt, which cost 2 to 3 ms a frame on a desktop. The same solver took 26 ms a frame on a 34k-triangle mesh, so the particle count is what sets the budget. Phones are untested.

### Why it was jittery, and the feel presets

The first version twitched. Replaying a human-paced flick with uneven frame and pointer timing (Node, on an earlier, smaller shirt), the worst single vertex jerked by 62 mm per frame squared at the hem and 115 at the sleeves. Making the cloth stiffer did not help. What did:

- The drag no longer moves the shirt once per pointer event. The finger sets a goal and the shirt eases toward it (`ease`, per second). This is the biggest lever: easing at 10 instead of 25 cut the jerk about 2.5 times, because a loosely held vertex inherits any sudden change in the turn.
- The solver glides its pinned and attached targets through the frame's substeps instead of jumping them once, and damps motion relative to the target's own velocity.
- Frame time is smoothed before it reaches the physics.

The Calm / Soft / Lively toggle on the page (`FEELS` in `cloth.html`) sets `ease`, drag `sens`, the throw `cap`, the breeze strength and the solver's options live (`setOptions`). The same flick, farthest-vertex swing and worst jerk (hem / sleeve):

| Feel | Swing (mm) | Jerk |
|---|---|---|
| First version | 71 / 96 | 62 / 115 |
| Lively (the old numbers, with the fixes) | 45 / 57 | 17 / 33 |
| Soft (default) | 20 / 25 | 4.7 / 9.7 |
| Calm | 8 / 10 | 2.9 / 5.3 |

Other knobs: the defaults in `createCloth` (`attachSoft` sets how loose the loose parts are, `damping` how fast the swing dies, `gravity` is low on purpose) and the softness map in `cloth.html`. These numbers come from a replayed flick on an earlier, smaller shirt on a desktop, not from hands on a phone. The current shirt is bigger, so tune the presets again by feel, starting with `FEELS.soft.cloth.attachSoft`.

Limits: no collisions or self-collision; it simulates every frame even when settled (it should sleep once at rest, so rendering can go back to on-demand); no reduced-motion handling yet.

## Where the model came from

Modelled in CLO3D from our own pattern, drafted to the AS Colour Classic Tee 5026 size chart (size LRG; the garment is 77.5 cm long). It is our own work, so there is no third-party licence or attribution. The source is a CLO project (`.zprj`) on Quincey's machine, not in the repo. An earlier cut from Grab3D's CC0 model, and its files, are parked (see `docs/future-enhancements.md`).

## Exporting from CLO

**Before exporting**

1. Give every pattern piece the same Particle Distance, rib and bands included: **20 mm** (the Classic Tee comes to about 2,800 joined vertices). A finer trim can't be joined to the body, because its seam has more particles than the body's edge.
2. Sewn edges must be the same length, so both sides of a seam have the same number of particles.
3. The fabric colour in CLO doesn't matter: the page sets the colour from a token. The fabric's roughness and specular do come through (the current 0.5 and 0.15; a rougher fabric looks more like cotton).
4. Simulate until settled, then **Freeze**, and save the `.zprj`.

**File ▶ Export ▶ glTF 2.0 (GLB)** (not the GLTF entry, which writes a `.gltf` plus a separate `.bin`; not "Fabric"):

| Setting | Value |
|---|---|
| Select All Patterns | on (avatars off) |
| Single Object | on |
| Thin | on |
| Unified UV Coordinates | on (keeps the UVs for printing on the shirt later) |
| Garment / Avatar | Garment on, Avatar off |
| Image Size | 1024 |
| Diffuse Map | on |
| Normal Map | on if the fabric has one |
| Metallic-Roughness Map, Include Camera, Light | off |
| Scale | m, 100% |
| Axis Conversion | X / Y (Up) / Z, nothing inverted |

This CLO version has no Weld/Unweld option, so there is nothing to choose.

**Accepting an export**

1. Copy it to `public/assets/models/shirt.glb` (keep the name).
2. `npm test`. `scripts/clo-shirt.test.js` checks the file against the contract: exactly 4 open loops and no bad edges after joining the seams, height between 0.6 and 1.0 m, centred on the avatar (the pages turn the shirt about x = 0; don't move the garment sideways in CLO), at most 6,000 solver vertices, front facing +Z. **If it fails, fix it in CLO and export again.** Nothing in the repo repairs an export.
3. `node scripts/model/bench-cloth.mjs public/js/cloth.js public/assets/models/shirt.glb` for the cost per frame.
4. Open `/cloth.html` and `/3d.html` and look: the print sits on the chest, the shirt settles.

## Tuning constants

`PRINT_W` (0.20 m, in both pages) and `CHEST_FROM_TOP` (0.24) place the print box where the PNG's does: its 22% box is about a quarter of the shirt's width, and the chest row is about 24% of the shirt's height below the top. The print's ink colour is the `--output-color-bg` token, and the shirt's colour is `--output-color-tshirt-body`.

## Not done yet

- Prove `order.html` on the phones (the loupe/selection-handle alignment on the hidden input, the keyboard, the feel), then promote it to `index.html`. Fine-tune the chest framing against the live PNG page while there.
- Promotion wiring: keep the PNG as the instant first paint and lazy-load three.js (order.html loads it directly today), losing the WebGL context on iOS. The vendored three.js is about 420 KB gzipped (`three.module.js` plus `three.core.js`) before addons and the model; minify or tree-shake before the real page.
- Tap-to-place caret on the shirt (raycast the chest to a character), rotation / cloth motion on the ordering page, text on the UVs instead of a decal (CLO's UVs are in the file; the fabric has no texture yet).
- Cloth sandbox: sleep when settled, reduced motion, tilt-driven swing (iOS needs a permission prompt from a tap).
- Real phones: only checked in headless Chromium, WebKit and Firefox, where frame rates mean nothing (software rendering).
