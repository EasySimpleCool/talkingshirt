# 3D shirt

`index.html` renders the shirt in WebGL: it loads, the typed word is drawn on the chest, and it zooms between edit and preview. Run `npm run dev` and open `/`. This page says how it works; the living build log and what's next are in [docs/3d-shirt-plan.md](3d-shirt-plan.md).

## The principle

The GLB that CLO exports is the shipped asset. Nothing converts, simplifies, repairs or recolours the file: if an export is wrong, fix it in CLO and export again. The page uses the file for the shape and for the material's roughness and specular. At load, in code, it joins the seams, smooths the drape's folds, adds thickness and tiles the knit (below). The shirt's colour and sheen come from the design tokens, so colour is changed in the tokens, not in CLO.

## Files

- `public/assets/models/shirt.glb`: the shirt, exactly as exported from CLO (316 KB, 18 mm particle distance, 5,384 solver points, two materials: Body and Collar, no textures). Each seam is stored twice, once per pattern piece.
- `public/assets/models/textures/`: the jersey and rib knit normal tiles (256 px).
- `public/js/order-shirt.js`: the shirt view, `createShirtView(canvas, frame)` → `{ ready, setText }`. Loads, smooths, joins, dresses, thickens, settles the cloth, prints the word, follows the page's zoom.
- `public/js/order-text.js`: pure helpers (caret position, the camera's view offset), tested in `scripts/order-shirt.test.js`.
- `public/js/clo-shirt.js`: `joinSeams` (the solver's mesh and the render-to-solver map), `syncRender`, `seamProblems` (what is wrong with an export, in words). Plain JS. Tested in `scripts/clo-shirt.test.js`.
- `public/js/cloth.js`: the XPBD cloth solver. Plain JS. Tested in `scripts/cloth.test.js`.
- `public/js/shirt-shell.js`: three-free geometry maths: `smoothShirt` and `buildShell` (thickness). Tested in `scripts/shirt-shell.test.js`. `public/js/shirt-thickness.js` wraps the shell in three meshes.
- `public/js/tshirt-look.js`: colour and sheen from the tokens, and the tiled knit with its hand-built mip levels.
- `public/js/vendor/three/`: a pinned, untouched copy of three.js 0.187.0 from npm, plus the addons used (GLTFLoader with BufferGeometryUtils and SkeletonUtils, RoomEnvironment). **Never edit these.**
- `public/js/vendor/three-min/`: the minified copy the page actually loads (2.3 MB → 0.84 MB), built from the folder above by `npm run three:min` (`scripts/three-min.mjs`, esbuild). `npm test` fails if it is out of date. To move to a new three release: `npm pack three@<version>`, copy the same files into `vendor/three/` keeping the layout, run `npm run three:min`, commit both.
- `scripts/model/`: `shirt-pieces.mjs` (reads a CLO GLB in Node for the tests) and `bench-cloth.mjs` (times the solver on an export).

## How the page draws the shirt

**Loading.** `index.html` imports `order-shirt.js` dynamically, so the intro typewriter starts at once and only the shirt's reveal waits for the code and model (`shirtReady`). `<link rel="modulepreload">` and a `preload` for the GLB start the downloads while the HTML parses. If the code, WebGL or the model fails, the stage gets `.no-webgl` and the plain input stays visible (in the page's text colour), so the word can still be typed and ordered.

**Building** (`createShirtView`, in order):

1. Merge the pattern pieces into one render mesh (`mergeGeometries`, grouped so Body and Collar stay separate materials).
2. `smoothShirt`: Taubin smoothing softens the CLO drape's folds. Vertices move **only along their normals**. Sliding them sideways reshapes the triangles away from their UVs, and the knit then has a different scale and direction in every triangle (patches, wavy stitch lines).
3. `joinSeams`: vertices at the same position become one, giving the mesh the solver simulates. `seamProblems` checks it: exactly 4 open edge loops (neck, hem, two sleeve ends).
4. `dressShirtScene`: colour, sheen and the knit normal map on every material (below).
5. `thickenShirt`: an inner layer 2 mm in along the normals and a rounded rim closing the four open edges, so we export Thin from CLO and still get the Thick look.
6. The cloth: a very gentle settle on load (`CLOTH`), sides pinned so the armpits can't buckle. It stops once at rest.
7. The print: a patch of chest triangles sharing the render mesh's positions and normals, so the word rides the cloth. It has two UV sets: the cloth's own (`uv`, for the knit normal under the ink) and a flat projection of the word (`uv1`). The word and caret are drawn into a 2048×512 canvas texture.

**Framing and resolution.** The camera frames the whole shirt once, in a square, with the print box 22% of its width and the chest on its centre. On the page an empty `.tshirt-frame` is that square: CSS zooms it (the container's `width`/`top`) and raises it on the intro. The `<canvas>` is a separate layer the size of the viewport (`100% × 100lvh`, clipped by the stage). Every render, `syncView()` reads both boxes and sets the camera's view offset so the canvas draws just its own window of the square, at the screen's resolution (capped by `PIXEL_BUDGET`). One `requestAnimationFrame` loop runs only while there is something to draw: the cloth settling, the frame moving (transition events and a `ResizeObserver` start it; it stops after 10 still frames), or a one-off change (a keystroke, the caret blink, the cursor light). A still shirt costs nothing.

**The word on the shirt.** The real `<input class="chest-text">` stays the keyboard/caret source of truth but goes invisible once the intro ends (`landing.css`), and the word plus a blinking caret are drawn on the chest. During the intro the DOM input is still the visible text; at `intro-done` the shirt takes over (`live` + `syncShirt()` in the page's script).

## The knit

CLO's export carries no textures, so `tshirt-look.js` tiles the two normal maps in code. `dressShirtScene` measures the shirt's real millimetres per UV and sizes the tile to `TILE_*_MM` (18 mm), so it survives a re-export at a different UV scale.

A tile has about 18 stitch columns, so on the shirt a column is 1 mm: about 4 px on a 1080p desktop in edit, 8 px on a high-DPI screen, under 1 px in preview. `knitMips()` builds the texture's smaller copies (mip levels) by hand: each is blurred before downscaling and the levels of 32 px and under are flat. So the knit is crisp where the screen can draw it, fades out where it can't, and never aliases into moiré. Don't replace this with GPU-generated mipmaps.

## The shirt's colour (tokens)

`tshirt-look.js` sets the material's colour and a soft sheen from the `tshirt` token set:

| Token | Used for | Resolves to |
|---|---|---|
| `--output-color-tshirt-body` | the cloth | `--modify-displaymode-color-black`, then `--input-color-black-0`: pure black, `#000000` |
| `--output-color-tshirt-sheen` | light catching the cloth's fuzz | `--modify-displaymode-color-bg`: white in light mode |

They are in `talkingshirt-tokens` and pinned in `public/css/tokens.css`. There is no fallback: if a token is missing, the page says which one and stops. Never edit `tokens.css` by hand; add tokens in the tokens repo and re-pin it (README, Tokens).

Black needs some sheen. On its own, a pure black material renders as a flat silhouette: with no colour for the light to scatter, only the sheen shows the folds, the collar rib and the seams. The strength is `sheen: 0.2, sheenRoughness: 0.5` in `dressShirt` (Quincey's pick, 2026-12-21: a deep black; 0.5 shows more shape but reads charcoal). The lights are a soft studio set in `order-shirt.js`: a key from the upper front-left (1.3), a weak fill from the right (0.5) and a dim room (`environmentIntensity` 0.65). The print's ink is the `--output-color-bg` token.

## Where the model came from

Modelled in CLO3D from our own pattern, drafted to the AS Colour Classic Tee 5026 size chart (size LRG). It is our own work, so there is no third-party licence or attribution. The source is a CLO project (`.zprj`) on Quincey's machine, not in the repo.

## Exporting from CLO

**Before exporting**

1. Give every pattern piece the same Particle Distance, rib and bands included: **18 mm**. A finer trim can't be joined to the body, because its seam has more particles than the body's edge.
2. Sewn edges must be the same length, so both sides of a seam have the same number of particles.
3. The fabric colour in CLO doesn't matter: the page sets the colour from a token. The fabric's roughness and specular do come through.
4. Simulate until settled, then **Freeze**, and save the `.zprj`.

**File ▶ Export ▶ glTF 2.0 (GLB)** (not the GLTF entry, which writes a `.gltf` plus a separate `.bin`):

| Setting | Value |
|---|---|
| Select All Patterns | on (avatars off) |
| Single Object | on |
| Thin | on (never Thick: it closes the open edges and doubles the vertices; the page adds thickness itself) |
| Unified UV Coordinates | on |
| Garment / Avatar | Garment on, Avatar off |
| Diffuse Map, Normal Map | off (the page tiles the knit itself) |
| Metallic-Roughness Map, Include Camera, Light | off |
| Scale | m, 100% |
| Axis Conversion | X / Y (Up) / Z, nothing inverted |

**Accepting an export**

1. Copy it to `public/assets/models/shirt.glb` (keep the name).
2. `npm test`. `scripts/clo-shirt.test.js` checks the file against the contract: exactly 4 open loops and no bad edges after joining the seams, height between 0.6 and 1.0 m, centred, at most 6,000 solver vertices, front facing +Z. **If it fails, fix it in CLO and export again.** Nothing in the repo repairs an export.
3. Open `/` and look: the print sits on the chest, the shirt settles, the knit is even.

## Tuning constants

In `order-shirt.js`: `PRINT_W` (0.20 m) and `CHEST_FROM_TOP` (0.24) place the print on the model; `CHEST_FROM_TOP_SCREEN` (0.27) and `PRINT_FRACTION` (0.22) mirror `--chest-top` and `--chest-width` in `landing.css` so the drawn word lands on the invisible input; `CLOTH`, `SMOOTH_ITER`, `THICKNESS`, `CURSOR_LIGHT`, `INK_OPACITY`, `INK_KNIT`, `PIXEL_BUDGET`. In `tshirt-look.js`: `TILE_*_MM`, `NORMAL_SCALE`, `KNIT_MIP_BLUR`, `KNIT_MIP_LEVELS`.

## Checking it

Headless Playwright (chromium, webkit, firefox) can check that it loads, that the drawn word lands on the input, and what a still frame looks like. Frame rates there mean nothing (software rendering). The keyboard, the zoom's smoothness and how the knit reads need a real phone.
