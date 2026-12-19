# 3D shirt (experiment, branch `experiment/motion-3d`)

The end goal is a 3D shirt that people type directly on. This is the proof of concept. [public/3d.html](../public/3d.html) is a sandbox page and `index.html` is untouched. Run `npm run dev` and open `/3d.html`: drag to orbit, pinch or scroll to zoom, and type in the field to put the text on the chest.

## Files

- `public/3d.html`: the sandbox. A three.js scene, the shirt, and the text as a decal on the chest. The field's text is drawn into a canvas texture, so typing redraws the canvas and nothing else. Colours are read from the `--output-color-*` tokens.
- `public/assets/models/shirt-rough.glb`: the shirt, 34,016 triangles and 20,614 vertices, about 0.61 m wide and tall, origin at the hem's centre, front facing +Z. One flat black material (the page overrides its colour from a token) and no UVs, so text has to be a projected decal.
- `public/js/vendor/three/`: a pinned copy of three.js 0.187.0 (from npm; that release ships no minified build) plus the addons the sandbox uses: GLTFLoader (with BufferGeometryUtils and SkeletonUtils), OrbitControls, DecalGeometry and RoomEnvironment. Never edit these. To move to a new release: `npm pack three@<version>`, extract it, and copy the same files over, keeping the layout (`three.module.js` and `three.core.js` next to each other, addons under `addons/`). The import map in `3d.html` points at them.

## Cloth (a shirt that moves)

`/cloth.html` is the second sandbox. Drag sideways to spin the shirt (it only turns about its vertical axis, and keeps turning when thrown), double-tap to face front, pick a feel (Calm, Soft or Lively) and tick Breeze for a gust. The shirt lags behind the turn, ripples and settles, and the text rides on it.

- `public/js/cloth.js`: the solver, plain JS with no dependencies (XPBD cloth: stretch and bend constraints, small steps, no collisions). Every point is also tied to its place on the shirt by a soft attachment. `soft` runs from 0 (pinned) to 1 (loosest), so the shirt keeps its shape and only sways where it is loose. That replaces needing a body collider inside it. Tested in `scripts/cloth.test.js`.
- `public/assets/models/shirt-sim.glb`: the light mesh that is simulated and drawn, 4,803 triangles and 2,494 vertices (59 KB). It's the cut shirt run through vertex clustering (0.018 m cells), so it is coarse and lumpy. The Blender retopo replaces it.
- `public/cloth.html`: loads the proxy, sets the softness map (collar and shoulders pinned, the chest nearly rigid, the hem and sleeve ends loose), and runs the solver in place on the geometry's own position array. The text decal reuses the shirt's position and normal attributes, with only its own index and UVs (a flat projection of the rest pose), so the print follows the cloth for free. This is why `DecalGeometry` isn't used here: it is built once for a static mesh.

The solver's cost is about 2.5 to 3.3 ms a frame on a desktop (8 substeps, 2,494 particles). The same solver took 26 ms a frame on the 34k-triangle cut, which is why the proxy exists. Phones are untested.

### Why it was jittery, and the feel presets

The first version twitched. Replaying a human-paced flick with uneven frame and pointer timing (Node, same proxy), the worst single vertex jerked by 62 mm per frame squared at the hem and 115 at the sleeves. Making the cloth stiffer did not help. What did:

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

Other knobs: the defaults in `createCloth` (`attachSoft` sets how loose the loose parts are, `damping` how fast the swing dies, `gravity` is low on purpose) and the softness map in `cloth.html`. These numbers come from a replayed flick on a desktop, not from hands on a phone.

Limits: no collisions or self-collision; the proxy's ragged edges and holes are visible; it simulates every frame even when settled (it should sleep once at rest, so rendering can go back to on-demand); no reduced-motion handling yet.

## Where the model came from

Cut from Grab3D's [Man in T-Shirt and Jeans](https://grab3d.com/models/characters/man-in-t-shirt/), light GLB. CC0, no attribution needed, but its LICENSE.txt discloses it as AI-assisted (Meshy base mesh, cleaned in Blender).

That file is one mesh with one material and one 1K atlas, so the shirt isn't a separate object. The cut classified every triangle by the atlas colour under it (heather grey is shirt, against skin, denim and shoes) and kept the largest connected piece. That is a rough cut and the throwaway script isn't in the repo. The borders are jagged (collar, hem, sleeve ends) and there are small holes, which show as white specks. Cleaning that up in Blender is the next step for the model: tidy the borders, decimate to about 15 to 20k triangles, bake normal and AO maps from the 372k full-quality version, and unwrap a clean chest area so text can move from a decal to the UVs.

## Tuning constants in `3d.html`

`PRINT_W` (0.155 m) and `CHEST_FROM_TOP` (0.24) place the print box where the PNG's does: its 22% box is about 25% of the shirt's width, and the chest row is about 24% of the shirt's height below the top. The shirt reads charcoal, not the PNG's black, because it uses the `--output-color-fg` token (`#424242`) under dim light.

## Not done yet

- The edit/preview zoom, the invisible native input with the text and caret drawn on the model, and tap-to-place caret (raycast the simulated positions, not the rest pose).
- Cloth: sleep when settled, reduced motion, tilt-driven swing (iOS needs a permission prompt from a tap), and the Blender retopo to replace the clustered proxy.
- Porting into `index.html`: PNG fallback, losing the WebGL context on iOS, render only when something changes, reduced motion.
- Bytes: the vendored three.js is about 420 KB gzipped (`three.module.js` plus `three.core.js`) before addons and the model. Minify or tree-shake before it goes anywhere near the real page.
- Real phones: only checked in headless Chromium, WebKit and Firefox, where frame rates mean nothing (software rendering).
