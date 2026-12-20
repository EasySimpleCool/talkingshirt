// The 3D shirt for the ordering page (docs/3d-shirt.md): a front-facing shirt with the typed word and a
// caret drawn on the chest. The real <input> stays the keyboard/caret source of truth and is invisible
// (order.css); this only draws what the shirt shows. Like 3d.html's shirt (load shirt.glb, dress from
// tokens, print on the chest) minus OrbitControls, framed so the print lands where the flat PNG's chest
// guide did. A very subtle cloth settle runs on load (the same solver as cloth.html) so the shirt drapes
// into place instead of sitting frozen; once it settles the loop stops and rendering is on demand again
// (a still shirt costs nothing between keystrokes).

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { token, dressShirtScene, knitLoaded } from "/js/tshirt-look.js";
import { createCloth } from "/js/cloth.js";
import { joinSeams, seamProblems, syncRender } from "/js/clo-shirt.js";
import { thickenShirt } from "/js/shirt-thickness.js";
import { smoothShirt } from "/js/shirt-shell.js";
import { caretX } from "/js/order-text.js";

const CHEST_FROM_TOP = 0.24; // the chest row, as a fraction of the shirt's height (where the decal sits)
const PRINT_W = 0.20; // the print box on the model, metres
// Where the shirt sits in its square canvas, mirroring landing.css so the drawn word lands on the
// invisible input: the chest row 27% down, the print box 22% of the width.
const CHEST_FROM_TOP_SCREEN = 0.27;
const PRINT_FRACTION = 0.22;
// Max render-buffer side (device px). The canvas is a square that CSS scales through the zoom (like the
// PNG); the buffer is re-rasterised only when the zoom settles, so this caps the zoomed-in close-up's
// sharpness and the one-off cost. Tuning constant — raise for a crisper close-up on big screens.
const RENDER_CAP = 2048;
// Very subtle cloth: barely any gravity, heavily damped, so the shirt relaxes into a soft drape and then
// stops. Tunable live via order.html's ?tune panel (physics group); bake the chosen values here.
const CLOTH = { gravity: 0.3, damping: 20, attachSoft: 8e-4, bend: 5e-3 }; // very gentle: near-zero gravity + tight attach so the sides can't buckle
const SMOOTH_ITER = 5; // Taubin smoothing passes to soften the CLO drape (shirt-shell.js)
const SETTLE_EPS = 3e-4; // max per-frame vertex move (m) under which the shirt counts as at rest
const SETTLE_MAX_FRAMES = 300; // hard stop, so the loop always ends even if the cloth keeps jittering
const CURSOR_LIGHT = 0.6; // desktop: strength of a light that follows the cursor — soft/subtle, not a metallic hotspot (0 disables it)
const CURSOR_STANDOFF = 1.0; // metres in front of the chest; further back = a gentler, broader highlight
const THICKNESS = 0.002, RIM_SEGMENTS = 6; // CLO "Thick" in code: 2 mm inner layer + a rounded rim (matches CLO's Resolution)

// Builds the shirt in `canvas` (a square the CSS zoom scales, like the PNG it replaces). Returns
// { ready, setText, requestRender, refresh } — call refresh() when the zoom settles to re-rasterise at
// the new size. `onError` is called if WebGL isn't available or the model fails, so the page can fall
// back to the PNG.
export function createShirtView(canvas, { onError } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    onError?.(e);
    return { ready: Promise.reject(e), setText() {}, requestRender() {}, refresh() {}, setOptions() {}, resettle() {}, setCursorLight() {} };
  }
  renderer.toneMapping = THREE.NeutralToneMapping; // pixelRatio stays 1; refresh() folds DPR into the buffer size
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => requestRender());

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5; // dim, so a black tee stays black
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-1, 1.5, 2);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(25, 1, 0.05, 20);

  // Desktop only: a point light that follows the cursor, so moving the mouse rakes highlights across the
  // knit. Positioned just in front of the chest; only re-renders on move (cheap, like the text redraws).
  const cursorLight = new THREE.PointLight(0xffffff, CURSOR_LIGHT, 0, 1); // decay 1: a soft wash, not a tight specular hotspot
  scene.add(cursorLight);
  const moveCursorLight = (e) => {
    const nx = (e.clientX / innerWidth) * 2 - 1, ny = (e.clientY / innerHeight) * 2 - 1;
    cursorLight.position.set(nx * 0.6, chestY - ny * 0.6, chestZ + CURSOR_STANDOFF);
    requestRender();
  };

  // Render once per frame, only when something changed (text, caret blink, a settled zoom). While the
  // settle loop is running it owns rendering, so this is a no-op then.
  let running = false;
  let raf = 0;
  const requestRender = () => {
    if (running) return;
    raf ||= requestAnimationFrame(() => { raf = 0; renderer.render(scene, camera); });
  };

  // The text canvas, drawn onto the chest decal. 8em across the print box, like the page's chest text.
  const cv = Object.assign(document.createElement("canvas"), { width: 2048, height: 512 });
  const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ink = token("--output-color-bg");
  const dim = token("--output-color-bg-alt");

  let value = "", caretIndex = null, placeholder = "", caretOn = true, blink = 0;
  const font = () => { g.font = `700 ${cv.width / 8}px Inter, sans-serif`; };
  const draw = () => {
    g.clearRect(0, 0, cv.width, cv.height);
    font();
    g.textAlign = "left";
    g.textBaseline = "middle";
    const showPlaceholder = !value && placeholder;
    const text = showPlaceholder ? placeholder : value;
    const startX = (cv.width - g.measureText(text).width) / 2;
    g.fillStyle = showPlaceholder ? dim : ink;
    g.fillText(text, startX, cv.height / 2, cv.width);
    if (caretIndex != null && caretOn) {
      const x = showPlaceholder ? cv.width / 2 : caretX((s) => g.measureText(s).width, value, caretIndex, cv.width);
      const h = cv.width / 8;
      g.fillStyle = ink;
      g.fillRect(Math.round(x), cv.height / 2 - h / 2, Math.max(2, Math.round(cv.width / 400)), h);
    }
    tex.needsUpdate = true;
    requestRender();
  };

  // caretIndex === null means no caret (preview, blurred); a number shows and blinks it.
  const setText = (v, ci = null, ph = "") => {
    value = v; caretIndex = ci; placeholder = ph;
    clearInterval(blink);
    caretOn = true;
    if (ci != null) blink = setInterval(() => { caretOn = !caretOn; draw(); }, 500);
    draw();
  };

  // Frame the shirt once: the print box is PRINT_FRACTION of the (square) view and the chest row sits
  // CHEST_FROM_TOP_SCREEN down. Both are ratios, independent of pixel size, so this one framing holds at
  // every zoom step — the canvas is a square that CSS scales through the zoom exactly as it scaled the PNG.
  let chestY = 0, chestZ = 0;
  const setupCamera = () => {
    camera.aspect = 1; // the canvas is square (order.css)
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = PRINT_W / (PRINT_FRACTION * 2) / t;
    camera.position.set(0, chestY, chestZ + dist);
    camera.lookAt(0, chestY, chestZ);
    camera.setViewOffset(1, 1, 0, 0.5 - CHEST_FROM_TOP_SCREEN, 1, 1); // slide the chest up to 0.27
    camera.updateProjectionMatrix();
  };

  // Match the buffer's resolution to the canvas's current on-screen size (capped, DPR folded in), then
  // render. Called at load, when the zoom settles (order.html) and on resize — never during the zoom,
  // where CSS scales the last frame. Only the resolution follows the size; the framing above is fixed.
  let bufferPx = 0;
  const refresh = () => {
    const side = Math.min(Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)), RENDER_CAP);
    if (!side) return;
    if (side !== bufferPx) { bufferPx = side; renderer.setSize(side, side, false); }
    requestRender();
  };

  // The settle loop: steps the cloth toward its rest drape under gentle gravity, copies it onto the render
  // mesh and renders. It stops itself once the shirt stops moving, handing back to on-demand rendering so a
  // settled shirt costs nothing. resettle() restarts it (the ?tune panel uses it to show a changed setting).
  let cloth, rest, sim, geo, pos, thick, prevX, stillFrames = 0, settleFrames = 0, lastT = 0;
  const loop = (now) => {
    if (!running) return;
    const dt = Math.min(1 / 30, Math.max(1 / 120, (now - lastT) / 1000));
    lastT = now;
    prevX.set(cloth.x);
    cloth.step(dt, rest, 0); // target is the rest pose (no turning here), wind off
    let maxd = 0;
    for (let i = 0; i < cloth.x.length; i++) { const d = Math.abs(cloth.x[i] - prevX[i]); if (d > maxd) maxd = d; }
    syncRender(cloth.x, sim.map, pos.array);
    pos.needsUpdate = true;
    thick.update(); // crack-free outer normals + rebuild the inner layer and rim from the moved surface
    renderer.render(scene, camera);
    stillFrames = maxd < SETTLE_EPS ? stillFrames + 1 : 0;
    if (stillFrames > 20 || ++settleFrames > SETTLE_MAX_FRAMES) { running = false; return; } // rest, or give up
    requestAnimationFrame(loop);
  };
  const settle = () => {
    if (running || !cloth) return;
    running = true; stillFrames = 0; settleFrames = 0; lastT = performance.now();
    requestAnimationFrame(loop);
  };

  const ready = (async () => {
    const gltf = await new GLTFLoader().loadAsync("/assets/models/shirt-V7.glb"); // V7: clean 4-loop 18mm export, 5,384 solver points (under the 6k cloth cap)
    gltf.scene.updateMatrixWorld(true);

    // One render mesh from the pattern pieces, with the doubled seams joined into the mesh the solver
    // simulates (same pipeline as cloth.html). The grouped merge keeps body + collar as separate materials.
    const pieces = [];
    gltf.scene.traverse((o) => { if (o.isMesh) pieces.push(o); });
    geo = mergeGeometries(pieces.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld)), true);
    pos = geo.attributes.position;
    smoothShirt(pos.array, geo.index.array, { iterations: SMOOTH_ITER }); // soften the CLO drape's folds before the sim/print read it
    pos.setUsage(THREE.DynamicDrawUsage);
    sim = joinSeams(pos.array, geo.index.array);
    const problems = seamProblems(sim.index);
    if (problems.length) throw new Error(problems.join(" "));
    rest = sim.rest;
    const renderRest = Float32Array.from(pos.array); // the render mesh at rest, for the print projection

    const shirt = new THREE.Mesh(geo, pieces.map((o) => o.material));
    dressShirtScene(shirt); // colour + sheen + knit, on every material (body + collar)
    shirt.frustumCulled = false; // its bounds change as it settles
    scene.add(shirt);

    // Thicken in code to CLO's "Thick" look (inner layer + rounded rim); the thin mesh above still drives
    // the solver and the print. Built on the dressed materials, so the rim's clones inherit the look.
    thick = thickenShirt(shirt, { thickness: THICKNESS, segments: RIM_SEGMENTS });
    scene.add(thick.group);

    // Softness: collar/shoulders pinned, the chest (where the print sits) near-rigid so the word doesn't
    // drift, hem/sleeves loose. Same weighting as cloth.html.
    let top = -Infinity, bottom = Infinity, halfW = 0;
    const count = rest.length / 3;
    for (let i = 0; i < count; i++) {
      top = Math.max(top, rest[i * 3 + 1]); bottom = Math.min(bottom, rest[i * 3 + 1]);
      halfW = Math.max(halfW, Math.abs(rest[i * 3]));
    }
    const H = top - bottom;
    const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    // Loosen only toward the hem; the sides stay pinned (no side term) so the armpit/side can't buckle.
    const soft = Float32Array.from({ length: count }, (_, i) => {
      const t = (top - rest[i * 3 + 1]) / H;
      return t < 0.06 ? 0 : Math.max(0.04, smooth(0.3, 1, t));
    });
    cloth = createCloth(rest, sim.index, soft, CLOTH);
    prevX = Float32Array.from(cloth.x);

    // The print: a chest-triangle patch that reuses the (moving) render mesh's position + normal, so the
    // word rides the cloth. UVs are a flat projection of the rest pose; the text canvas is clear at its
    // edges, so the ragged triangle border never shows. (Same approach as cloth.html.)
    chestY = top - CHEST_FROM_TOP * H;
    const PRINT_H = PRINT_W * cv.height / cv.width;
    const MARGIN = 0.04;
    const decalIndex = [];
    for (let t = 0; t < geo.index.count; t += 3) {
      const ids = [0, 1, 2].map((k) => geo.index.array[t + k]);
      const c = [0, 1, 2].map((a) => (renderRest[ids[0] * 3 + a] + renderRest[ids[1] * 3 + a] + renderRest[ids[2] * 3 + a]) / 3);
      if (c[2] > 0.05 && Math.abs(c[0]) < PRINT_W / 2 + MARGIN && Math.abs(c[1] - chestY) < PRINT_H / 2 + MARGIN) {
        decalIndex.push(...ids);
        chestZ = Math.max(chestZ, c[2]);
      }
    }
    const renderCount = renderRest.length / 3; // render mesh (unwelded) vertex count, not the sim's
    const uv = new Float32Array(renderCount * 2);
    for (let i = 0; i < renderCount; i++) {
      uv[i * 2] = renderRest[i * 3] / PRINT_W + 0.5;
      uv[i * 2 + 1] = (renderRest[i * 3 + 1] - chestY) / PRINT_H + 0.5;
    }
    const decalGeo = new THREE.BufferGeometry();
    decalGeo.setAttribute("position", pos);
    decalGeo.setAttribute("normal", geo.attributes.normal);
    decalGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    decalGeo.setIndex(decalIndex);
    const decal = new THREE.Mesh(
      decalGeo,
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false }),
    );
    decal.frustumCulled = false;
    scene.add(decal);

    setupCamera();
    addEventListener("resize", refresh);
    cursorLight.position.set(0, chestY + 0.3, chestZ + CURSOR_STANDOFF); // front-top until the cursor moves it
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) addEventListener("pointermove", moveCursorLight);
    await knitLoaded(); // the knit normal maps, so the reveal paints with the texture already on
    refresh();
    settle(); // relax into the drape; the intro covers it, and it stops once at rest
    await document.fonts.load("700 64px Inter").catch(() => {});
    draw();
  })().catch((e) => { onError?.(e); throw e; });

  return {
    ready, setText, requestRender, refresh,
    setOptions: (o) => cloth?.setOptions(o),
    resettle: () => settle(),
    setCursorLight: (i) => { cursorLight.intensity = i; requestRender(); },
  };
}
