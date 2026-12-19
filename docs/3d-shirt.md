# 3D shirt (experiment, branch `experiment/motion-3d`)

The end goal is a 3D shirt that people type directly on. This is the proof of concept. [public/3d.html](../public/3d.html) is a sandbox page and `index.html` is untouched. Run `npm run dev` and open `/3d.html`: drag to orbit, pinch or scroll to zoom, and type in the field to put the text on the chest.

## Files

- `public/3d.html`: the sandbox. A three.js scene, the shirt, and the text as a decal on the chest. The field's text is drawn into a canvas texture, so typing redraws the canvas and nothing else. Colours are read from the `--output-color-*` tokens.
- `public/assets/models/shirt-sim-full.glb`: the shirt `3d.html` loads, unsimplified (401 KB). Two nodes: `shirt` (4,414 vertices, 8,449 triangles) and `trims` (3,171 vertices, 5,578 triangles), the collar rib and the hem and sleeve bands. The whole garment is about 0.79 m wide and tall, with the bottom of the hem band at y = 0, centred, front facing +Z. No UVs, so text has to be a projected decal. The pages override the colour from a token. Made in CLO3D (see "Where the model came from").
- `public/assets/models/shirt-rough.glb` and `shirt-sim-proxy.glb`: the earlier shirt cut from the Grab3D model (34,016 and 4,803 triangles, about 0.61 m wide). No page loads them now. They are kept to compare against.
- `scripts/model/`: the pipeline that turns a CLO export into these files (see "Regenerating from CLO"). Node only, using the `@gltf-transform/core` and `meshoptimizer` dev dependencies.
- `public/js/vendor/three/`: a pinned copy of three.js 0.187.0 (from npm; that release ships no minified build) plus the addons the sandbox uses: GLTFLoader (with BufferGeometryUtils and SkeletonUtils), OrbitControls, DecalGeometry and RoomEnvironment. Never edit these. To move to a new release: `npm pack three@<version>`, extract it, and copy the same files over, keeping the layout (`three.module.js` and `three.core.js` next to each other, addons under `addons/`). The import map in `3d.html` points at them.

## Cloth (a shirt that moves)

`/cloth.html` is the second sandbox. Drag sideways to spin the shirt (it only turns about its vertical axis, and keeps turning when thrown), double-tap to face front, pick a feel (Calm, Soft or Lively) and tick Breeze for a gust. The shirt lags behind the turn, ripples and settles, and the text rides on it.

- `public/js/cloth.js`: the solver, plain JS with no dependencies (XPBD cloth: stretch and bend constraints, small steps, no collisions). Every point is also tied to its place on the shirt by a soft attachment. `soft` runs from 0 (pinned) to 1 (loosest), so the shirt keeps its shape and only sways where it is loose. That replaces needing a body collider inside it. Tested in `scripts/cloth.test.js`.
- `public/assets/models/shirt-sim.glb` (228 KB): the same two nodes, simplified. `shirt` is simulated and drawn: 2,589 vertices and 4,799 triangles, about 0.77 m wide and 0.76 m tall (y from 0.025 to 0.78, so the bands sit just outside it). The seams are welded, so every stretch and bend constraint crosses them, and the neck, hem and two sleeve ends are the only open edges. Its `COLOR_0` is a grey shade multiplier (1 on the cloth, 0.78 on seam vertices) that gives a soft line along the shoulders, sides and armholes. `trims` (1,776 vertices, 2,788 triangles) is not simulated; see "Trims".
- `public/js/trims.js`: `createTrims(...)`, which rebuilds the trims from the simulated shirt each frame. Plain JS with no dependencies, like `cloth.js`. Tested in `scripts/trims.test.js`.
- `public/cloth.html`: loads `shirt-sim.glb`, finds the `shirt` and `trims` nodes by name, sets the softness map (collar and shoulders pinned, the chest nearly rigid, the hem and sleeve ends loose), and runs the solver in place on the geometry's own position array. The text decal reuses the shirt's position and normal attributes, with only its own index and UVs (a flat projection of the rest pose), so the print follows the cloth for free. This is why `DecalGeometry` isn't used here: it is built once for a static mesh.

The solver's cost is about 2 to 3 ms a frame on a desktop (8 substeps, 2,589 particles). `scripts/model/bench-cloth.mjs` measures it, and the full shirt (4,414 particles) costs about twice as much. The same solver took 26 ms a frame on the 34k-triangle Grab3D cut, which is why the simulation uses a light mesh. Phones are untested.

### Trims

The collar rib, the two hem bands and the two sleeve bands are a second mesh, the `trims` node. They are not simulated and not welded into the shirt. In CLO they are sewn 2 to 4 mm off the body's edge, with different vertex counts along the seam, so they can't share vertices with it. When they were welded in at the body's 20 mm particle distance (a rib is about one triangle row wide), shaded like the body and smoothed across, they vanished.

Instead they ride on the shirt:

- **Binding, offline** (`scripts/model/prep-shirt.mjs`): each trim vertex is tied to the nearest triangle of the simplified shirt, as the triangle's index, a barycentric position on it, and an offset in the triangle's own frame (`e1` along the edge ab, `e3` the face normal, `e2 = e3 x e1`). They are stored as the custom attributes `_BIND_TRI`, `_BIND_BARY` and `_BIND_OFF`. GLTFLoader lower-cases custom attribute names, so the page reads `_bind_tri` and so on.
- **Rebuilding, per frame** (`public/js/trims.js`): `update()` rebuilds each triangle's frame from the simulated positions and recomputes every trim vertex from its binding. At rest the result equals the exported positions exactly (0.0000 mm), and under a flick the trims follow the cloth. `cloth.html` then flags the trims' position buffer as changed and recomputes its normals.
- **Cost**: about 0.14 ms a frame on a desktop (`validate-trims.mjs`).

The trims use the same token colour as the body, in a separate material so they can diverge. In a render, the collar rib and the sleeve bands read as a band with their own edge. The hem band sits flush with the body and barely reads: only a faint line at the bottom edge. There are tiny gaps (white pinholes) along the inner back of the collar and a few along the hem, where the rib and band don't quite meet the body. The back hem band is also coarser than the front one: it was exported at a bigger particle distance in CLO (126 triangles against the front band's 1,988).

### Why it was jittery, and the feel presets

The first version twitched. Replaying a human-paced flick with uneven frame and pointer timing (Node, on the old Grab3D proxy), the worst single vertex jerked by 62 mm per frame squared at the hem and 115 at the sleeves. Making the cloth stiffer did not help. What did:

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

Other knobs: the defaults in `createCloth` (`attachSoft` sets how loose the loose parts are, `damping` how fast the swing dies, `gravity` is low on purpose) and the softness map in `cloth.html`. These numbers come from a replayed flick on a desktop, not from hands on a phone. The table was measured on the old Grab3D proxy. The CLO shirt is bigger and sways further under the same Soft feel (`bench-cloth.mjs`: 72 mm against 40 mm), so tune the presets again by feel, starting with `FEELS.soft.cloth.attachSoft`.

Limits: no collisions or self-collision; it simulates every frame even when settled (it should sleep once at rest, so rendering can go back to on-demand); no reduced-motion handling yet.

## Where the model came from

Modelled in CLO3D from our own pattern, drafted to the AS Colour Classic Tee 5026 size chart (size LRG: 56.5 cm body width, 77.5 cm length). It is our own work, so there is no third-party licence or attribution. The source is a CLO project (`.zprj`) on Quincey's machine, not in the repo.

### The earlier cut (Grab3D)

Before the CLO shirt, the sandboxes used a shirt cut from Grab3D's [Man in T-Shirt and Jeans](https://grab3d.com/models/characters/man-in-t-shirt/), light GLB. CC0, no attribution needed, but its LICENSE.txt discloses it as AI-assisted (Meshy base mesh, cleaned in Blender). Those files are `shirt-rough.glb` and `shirt-sim-proxy.glb`.

That file is one mesh with one material and one 1K atlas, so the shirt isn't a separate object. The cut classified every triangle by the atlas colour under it (heather grey is shirt, against skin, denim and shoes) and kept the largest connected piece. That was a rough cut and the throwaway script isn't in the repo. The borders were jagged (collar, hem, sleeve ends) and there were small holes, which showed as white specks. That is why the CLO shirt replaced it.

## Regenerating from CLO

In CLO:

1. Set the body pieces (front, back, sleeves) to a Particle Distance of 20 mm and the trims (collar rib, hem and sleeve bands) to 5 to 8 mm. Check every trim, including the back hem band.
2. Simulate, then Freeze.
3. File, Export, glTF 2.0, format GLB, with these options: Select All Patterns only (no avatar), Single Object, Thin, Unified UV, image size 1024, normal map off, scale m, axis X / Y-up / Z with no inverts, lights and animation off.

Then run:

```
node scripts/model/prep-shirt.mjs Classic.glb public/assets/models/shirt-sim.glb
node scripts/model/prep-shirt.mjs Classic.glb public/assets/models/shirt-sim-full.glb --full
node scripts/model/validate-trims.mjs public/js/cloth.js public/js/trims.js public/assets/models/shirt-sim.glb
node scripts/model/bench-cloth.mjs public/js/cloth.js public/assets/models/shirt-sim.glb
```

- `prep-shirt.mjs` does the whole job. It splits the pieces into shirt and trims by area (a piece under 0.03 m2 is a trim). It welds the shirt's seams and the trims' own end seams, simplifies the shirt with its seams and openings locked and the trims with their borders locked, and binds each trim vertex to the shirt. It puts both in metres with the bottom of the hem band at y = 0, centred, front facing +Z, and writes the shirt's `COLOR_0` seam shade.
- Flags: `--target` is the shirt's index count (3 times the triangles, default 14400, about 4,800 triangles), `--trim-keep` is the share of trim triangles kept (default 0.5; 1 keeps all), `--seam` is the shade on seam vertices (default 0.78; 1 turns the seam line off), and `--full` keeps every triangle of both.
- `validate-trims.mjs` checks the trims rebuild to the exported positions at rest, and times `trims.update()` through a flick. `bench-cloth.mjs` runs the shirt node alone through the solver.
- `prep-shirt.mjs` welds at a fixed 0.5 mm and prints its checks, including the shirt's open loops (it should be 4: neck, hem and two sleeve ends) and non-manifold edges (0). It warns about the missing `KHR_materials_specular` extension, which is harmless.
- It writes separate position and normal attributes, not glTF Transform's default interleaved layout. `cloth.html` simulates in place on the position attribute's own array, and an interleaved one would load as an `InterleavedBufferAttribute` with positions and normals mixed together (and no `setUsage`, so the page fails to load).
- The prepared GLB has no UVs: welding merges the vertices along UV seams. That is fine while the text is a projected decal. When the print moves to UVs, export a separate render mesh with CLO's UVs, unwelded, and keep the welded one for the physics.

## Tuning constants in `3d.html`

`PRINT_W` (0.20 m, in both pages) and `CHEST_FROM_TOP` (0.24) place the print box where the PNG's does: its 22% box is about 25% of the shirt's width (0.20 of 0.785 m; it was 0.155 on the old 0.61 m cut), and the chest row is about 24% of the shirt's height below the top. `CHEST_FROM_TOP` is a fraction, so it didn't change with the model. The shirt reads charcoal, not the PNG's black, because it uses the `--output-color-fg` token (`#424242`) under dim light.

## Not done yet

- The edit/preview zoom, the invisible native input with the text and caret drawn on the model, and tap-to-place caret (raycast the simulated positions, not the rest pose).
- Cloth: sleep when settled, reduced motion, and tilt-driven swing (iOS needs a permission prompt from a tap).
- Text on the UVs instead of a decal (needs the unwelded render mesh, see "Regenerating from CLO").
- Porting into `index.html`: PNG fallback, losing the WebGL context on iOS, render only when something changes, reduced motion.
- Bytes: the vendored three.js is about 420 KB gzipped (`three.module.js` plus `three.core.js`) before addons and the model. Minify or tree-shake before it goes anywhere near the real page.
- Real phones: only checked in headless Chromium, WebKit and Firefox, where frame rates mean nothing (software rendering).
