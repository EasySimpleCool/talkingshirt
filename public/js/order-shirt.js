// The 3D shirt for the ordering page (docs/3d-shirt.md): a front-facing shirt with the typed word and a
// caret drawn on the chest. The real <input> stays the keyboard/caret source of truth and is invisible
// (landing.css); this only draws what the shirt shows. Loads the shirt GLB, smooths and thickens it,
// dresses it from the tokens and prints the word on the chest, framed so the print lands on the input.
// The shirt is cloth (cloth.js): it relaxes into its drape on load, and when it is turned its loose parts
// lag behind, swing and settle. Once it is at rest the loop stops and rendering is on demand again (a
// still shirt costs nothing between keystrokes).

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { token, dressShirtScene, knitLoaded } from "/js/tshirt-look.js";
import { createCloth } from "/js/cloth.js";
import { joinSeams, seamProblems, syncRender } from "/js/clo-shirt.js";
import { thickenShirt } from "/js/shirt-thickness.js";
import { smoothShirt } from "/js/shirt-shell.js";
import { caretX, fitScale, springTo, turnGoal, viewOffset } from "/js/order-text.js";

const CHEST_FROM_TOP = 0.24; // the chest row, as a fraction of the shirt's height (where the decal sits)
const PRINT_W = 0.20; // the print box on the model, metres
const PRINT_PX = 2048; // the print box's width on the text canvas
const PRINT_BLEED = 1.125; // the text canvas is this much bigger than the print box, so a word that fills the print still has clear pixels around it; without them its edge smears across the shirt
// Where the shirt sits in its square canvas, mirroring landing.css so the drawn word lands on the
// invisible input: the chest row 27% down, the print box 22% of the width.
const CHEST_FROM_TOP_SCREEN = 0.27;
const PRINT_FRACTION = 0.22;
// Max render-buffer area (device px). The canvas covers the viewport and draws only its own window of the
// shirt, so the buffer is normally the screen's real resolution; this only bites on very big screens,
// where the render is scaled down to fit. Tuning constant: raise for a crisper shirt on 4K+ monitors.
const PIXEL_BUDGET = 6e6;
const FOLLOW_STILL = 10; // frames the shirt's frame must hold still before the follow loop stops
// The cloth's feel (cloth.js). attachSoft is how loosely the hem is held, so how far it lags a turn, and
// damping is how fast the swing dies. Three things keep it clean instead of buckling. Gravity stays tiny:
// the sag at rest is about gravity x attachSoft (well under 1 mm here), so loosen one and lower the
// other. Bend is stiff, like heavy jersey: the hem swings as a sheet instead of wrinkling when the shirt
// twists (at the old 5e-3 a turn left creases that sometimes never came back out). And stray is a leash,
// in metres: however hard the shirt is shaken, no part of it trails further than that.
const CLOTH = { gravity: 0.04, damping: 8, attachSoft: 6e-3, bend: 1e-5, stray: 0.03 };
const SMOOTH_ITER = 5; // Taubin smoothing passes to soften the CLO drape (shirt-shell.js)
const SETTLE_EPS = 3e-4; // max per-frame vertex move (m) under which the shirt counts as at rest
const SETTLE_MAX_FRAMES = 300; // hard stop, so the loop always ends even if the cloth keeps jittering
const CURSOR_LIGHT = 0.6; // desktop: strength of a light that follows the cursor — soft/subtle, not a metallic hotspot (0 disables it)
const CURSOR_STANDOFF = 1.0; // metres in front of the chest; further back = a gentler, broader highlight
const INK_OPACITY = 0.94; // the print lets a little of the cloth through, like ink soaked into cotton
const BREATH_MS = 1000; // one breath of the "Tap" prompt: full ink, down to BREATH_LOW of it, and back
const BREATH_LOW = 0.35;
// The knit's relief under the ink, relative to the cloth's (0 = a smooth sticker). White ink shows relief
// far less than the black cloth's sheen does, so it takes more than 1 to read at all.
const INK_KNIT = 1.5;
// The turn is a spring (springTo), in per-second rates: tight while a drag leads it, so the shirt stays
// under the finger, and slower for the swing back to front, which starts from a standstill (a quick
// start there is the hardest kick the cloth gets).
const TURN_FOLLOW = 24, TURN_RETURN = 12;
const SWING = 0.15;
const THICKNESS = 0.002, RIM_SEGMENTS = 6; // CLO "Thick" in code: 2 mm inner layer + a rounded rim (matches CLO's Resolution)

// Draws the shirt in `canvas`, a viewport-sized layer behind the page's shirt box. `frame` is the element
// whose square box says where the whole shirt sits (CSS moves and scales it: the zoom);
// the canvas draws just its own window of that square at the screen's resolution, and redraws every frame
// the square moves. Returns { ready, setText, turnBy, faceFront }. `ready` rejects if WebGL isn't
// available or the model fails, so the page can fall back to the plain input.
export function createShirtView(canvas, frame) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    return { ready: Promise.reject(e), setText() {}, turnBy() {}, faceFront() {} };
  }
  renderer.toneMapping = THREE.NeutralToneMapping; // pixelRatio stays 1; syncView() folds DPR into the buffer size
  const scene = new THREE.Scene();
  // The room light is rendered once into GPU memory, which a lost context empties, so it's redone on restore.
  const light = () => { scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; };
  light();
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { light(); requestRender(); });
  // Soft studio (chosen from rendered presets): a broad key from the upper front-left, a weak fill from
  // the right so that side doesn't fall to a flat black, and a dim room so a black tee stays black.
  scene.environmentIntensity = 0.65;
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(-1.4, 1.6, 2);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(1.6, 0.4, 2);
  scene.add(key, fill);

  // Everything that is the shirt (cloth, thickness, print) goes in here. Normally it stays put and the
  // cloth itself turns (aim() below); with reduced motion the group turns instead, as one rigid piece.
  // The export is centred on x = 0, z = 0, so either way it turns in place under fixed lights and camera.
  const turn = new THREE.Group();
  scene.add(turn);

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

  // Point the camera at the canvas's window of the shirt square, and size the buffer to the canvas at
  // the screen's resolution (within PIXEL_BUDGET). Returns true if anything changed since the last call.
  let view = "";
  const syncView = () => {
    const f = frame.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    if (!f.width || !c.width || !c.height) return false;
    const scale = Math.min(devicePixelRatio, Math.sqrt(PIXEL_BUDGET / (c.width * c.height)));
    const w = Math.round(c.width * scale), h = Math.round(c.height * scale);
    const offset = viewOffset(f, c, CHEST_FROM_TOP_SCREEN);
    const next = [w, h, ...offset].join();
    if (next === view) return false;
    view = next;
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    camera.setViewOffset(...offset); // also rebuilds the projection
    return true;
  };

  // Turning: a drag moves the goal and a spring takes the shirt toward it each frame, never jumping
  // straight to it. Pointer events arrive unevenly, and a shirt that moved once per event twitched (the
  // old cloth sandbox's lesson). The turn moves the cloth's targets, not the cloth: the pinned collar and
  // the near-rigid chest go with them and the loose hem follows late. Reduced motion has no sway and no
  // swing: the shirt turns rigidly with the drag and snaps back.
  const snapTurn = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let yaw = 0, yawVel = 0, yawAcc = 0, yawGoal = 0, turnRate = TURN_FOLLOW;
  const stepTurn = (dt) => {
    const was = yawVel;
    [yaw, yawVel] = snapTurn ? [yawGoal, 0] : springTo(yaw, yawVel, yawGoal, turnRate, dt);
    yawAcc = (yawVel - was) / dt;
    if (Math.abs(yawGoal - yaw) < 1e-4 && Math.abs(yawVel) < 1e-3) { yaw = yawGoal; yawVel = 0; }
    if (snapTurn) turn.rotation.y = yaw;
    else { aim(); settle(); } // the cloth keeps moving after the turn stops, until it is at rest
  };
  const turning = () => yaw !== yawGoal || yawVel !== 0;

  // The frame time the motion steps by: smoothed, because a frame time that wobbles wobbles the cloth with
  // it, and clamped, so a stalled tab resumes gently instead of leaping.
  let lastTick = 0, frameTime = 1 / 60;
  const stepTime = (now) => {
    if (lastTick) frameTime += (Math.min(1 / 30, Math.max(1 / 120, (now - lastTick) / 1000)) - frameTime) * 0.1;
    lastTick = now;
    return frameTime;
  };

  // One loop draws everything, and only runs while there is something to draw: the shirt turning, the
  // cloth moving, its frame moving (follow), or a one-off change (requestRender: text, caret blink, breath,
  // cursor light). A still shirt costs nothing.
  let looping = false, settling = false, dirty = false, still = FOLLOW_STILL;
  const tick = (now) => {
    const dt = stepTime(now), moving = turning() || settling;
    if (turning()) stepTurn(dt); else yawAcc = 0;
    if (settling) stepCloth(dt);
    still = syncView() ? 0 : still + 1;
    if (moving || dirty || still === 0) { dirty = false; renderer.render(scene, camera); }
    if (turning() || settling || still < FOLLOW_STILL) requestAnimationFrame(tick);
    else { looping = false; lastTick = 0; }
  };
  const wake = () => { if (!looping) { looping = true; requestAnimationFrame(tick); } };
  // Turn the shirt as a sideways drag of `dxPx` asks (order-text.js limits it), or back to face front.
  const turnBy = (dxPx) => {
    yawGoal = turnGoal(yawGoal, dxPx, frame.getBoundingClientRect().width);
    turnRate = TURN_FOLLOW;
    wake();
  };
  const faceFront = () => { yawGoal = 0; turnRate = TURN_RETURN; wake(); };
  const requestRender = () => { dirty = true; wake(); };
  // Keep redrawing while the frame moves (a CSS zoom, the keyboard), then stop.
  const follow = () => { still = 0; wake(); };
  // A size change is known after layout, in the same frame it paints: draw now so the shirt never lags it.
  const resized = () => { if (syncView()) renderer.render(scene, camera); follow(); };

  // The text canvas, drawn onto the chest decal. 8em across the print box, like the page's chest text.
  const cv = Object.assign(document.createElement("canvas"), { width: PRINT_PX * PRINT_BLEED, height: PRINT_PX / 4 * PRINT_BLEED });
  const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ink = token("--output-color-bg");
  const dim = token("--output-color-bg-alt");

  let value = "", caretIndex = null, placeholder = "", caretOn = true, blink = 0, breath = 0;
  let print = null; // the word's material, once the model has loaded
  const font = (size) => { g.font = `700 ${size}px Inter, sans-serif`; };
  const draw = () => {
    g.clearRect(0, 0, cv.width, cv.height);
    g.textAlign = "left";
    g.textBaseline = "middle";
    const showPlaceholder = !value && placeholder;
    const text = showPlaceholder ? placeholder : value;
    const measure = (s) => g.measureText(s).width;
    // A word too wide for the print gets smaller to fit, and the caret with it.
    font(PRINT_PX / 8);
    const size = PRINT_PX / 8 * fitScale(measure(text), PRINT_PX);
    font(size);
    g.fillStyle = showPlaceholder ? dim : ink;
    g.fillText(text, caretX(measure, text, 0, cv.width), cv.height / 2);
    if (caretIndex != null && caretOn) {
      const x = showPlaceholder ? cv.width / 2 : caretX(measure, value, caretIndex, cv.width);
      g.fillStyle = ink;
      g.fillRect(Math.round(x), cv.height / 2 - size / 2, Math.max(2, Math.round(PRINT_PX / 400)), size);
    }
    tex.needsUpdate = true;
    requestRender();
  };

  // caretIndex === null means no caret (preview, blurred); a number shows and blinks it. `breathe` fades the
  // word slowly in and out (not with reduced motion): only its ink's opacity, at 30fps to go easy on phones.
  const setText = (v, ci = null, ph = "", breathe = false) => {
    value = v; caretIndex = ci; placeholder = ph;
    clearInterval(blink);
    caretOn = true;
    if (ci != null) blink = setInterval(() => { caretOn = !caretOn; draw(); }, 500);
    clearInterval(breath);
    if (print) print.opacity = INK_OPACITY;
    if (breathe && print && !snapTurn) {
      const start = performance.now();
      breath = setInterval(() => {
        const full = (1 + Math.cos((performance.now() - start) / BREATH_MS * 2 * Math.PI)) / 2; // 1 at the start
        print.opacity = INK_OPACITY * (BREATH_LOW + (1 - BREATH_LOW) * full);
        requestRender();
      }, 1000 / 30);
    }
    draw();
  };

  // Frame the whole shirt once, in a square: the print box is PRINT_FRACTION of its width and the chest
  // sits on its centre. Both are ratios, so this one framing holds at every zoom step; syncView() then
  // picks the canvas's window of that square (and slides the chest up to CHEST_FROM_TOP_SCREEN).
  let chestY = 0, chestZ = 0;
  const setupCamera = () => {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = PRINT_W / (PRINT_FRACTION * 2) / t;
    camera.position.set(0, chestY, chestZ + dist);
    camera.lookAt(0, chestY, chestZ);
  };

  // Where the cloth is held: the rest pose, turned about the vertical axis to face the way the shirt does.
  let cloth, rest, target, sim, geo, pos, thick, prevX, stillFrames = 0, settleFrames = 0;
  const aim = () => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let k = 0; k < rest.length; k += 3) {
      target[k] = c * rest[k] + s * rest[k + 2];
      target[k + 2] = c * rest[k + 2] - s * rest[k];
    }
  };

  // One cloth step: pulls the cloth toward its targets under gentle gravity and copies it onto the render
  // mesh (tick draws it). Settling ends once the shirt stops moving, so a shirt at rest costs nothing.
  const stepCloth = (dt) => {
    prevX.set(cloth.x);
    cloth.step(dt, target, -SWING * yawAcc);
    let maxd = 0;
    for (let i = 0; i < cloth.x.length; i++) { const d = Math.abs(cloth.x[i] - prevX[i]); if (d > maxd) maxd = d; }
    syncRender(cloth.x, sim.map, pos.array);
    pos.needsUpdate = true;
    thick.update(); // crack-free outer normals + rebuild the inner layer and rim from the moved surface
    stillFrames = maxd < SETTLE_EPS ? stillFrames + 1 : 0;
    if (stillFrames > 20 || ++settleFrames > SETTLE_MAX_FRAMES) settling = false; // at rest, or give up
  };
  const settle = () => {
    settling = true; stillFrames = 0; settleFrames = 0;
    wake();
  };

  const ready = (async () => {
    const gltf = await new GLTFLoader().loadAsync("/assets/models/shirt.glb");
    gltf.scene.updateMatrixWorld(true);

    // One render mesh from the pattern pieces, with the doubled seams joined into the mesh the solver
    // simulates. The grouped merge keeps body + collar as separate materials.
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
    target = Float32Array.from(rest);
    const renderRest = Float32Array.from(pos.array); // the render mesh at rest, for the print projection

    const shirt = new THREE.Mesh(geo, pieces.map((o) => o.material));
    dressShirtScene(shirt); // colour + sheen + knit, on every material (body + collar)
    shirt.frustumCulled = false; // its bounds change as it settles
    turn.add(shirt);

    // Thicken in code to CLO's "Thick" look (inner layer + rounded rim); the thin mesh above still drives
    // the solver and the print. Built on the dressed materials, so the rim's clones inherit the look.
    thick = thickenShirt(shirt, { thickness: THICKNESS, segments: RIM_SEGMENTS });
    turn.add(thick.group);

    // Softness: collar/shoulders pinned, the chest (where the print sits) near-rigid so the word doesn't
    // drift, hem/sleeves loose.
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
    // edges, so the ragged triangle border never shows.
    chestY = top - CHEST_FROM_TOP * H;
    const PRINT_H = PRINT_W / 4;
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
      uv[i * 2] = renderRest[i * 3] / (PRINT_W * PRINT_BLEED) + 0.5;
      uv[i * 2 + 1] = (renderRest[i * 3 + 1] - chestY) / (PRINT_H * PRINT_BLEED) + 0.5;
    }
    const decalGeo = new THREE.BufferGeometry();
    decalGeo.setAttribute("position", pos);
    decalGeo.setAttribute("normal", geo.attributes.normal);
    decalGeo.setAttribute("uv", geo.attributes.uv); // the cloth's own UVs, for the knit under the ink
    decalGeo.setAttribute("uv1", new THREE.BufferAttribute(uv, 2)); // the word's flat projection
    decalGeo.setIndex(decalIndex);
    tex.channel = 1;
    // Ink, not a sticker: the body's knit shows through it, and a little of the black cloth does too.
    const body = shirt.material.find((m) => !/collar/i.test(m.name)) ?? shirt.material[0];
    const decal = new THREE.Mesh(
      decalGeo,
      new THREE.MeshStandardMaterial({
        map: tex, transparent: true, opacity: INK_OPACITY, roughness: 0.8,
        normalMap: body.normalMap, normalScale: body.normalScale.clone().multiplyScalar(INK_KNIT),
        polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false,
      }),
    );
    print = decal.material;
    decal.frustumCulled = false;
    turn.add(decal);

    setupCamera();
    // Follow the shirt's frame wherever CSS takes it. Transitions cover the zoom, the intro's fade and the
    // header/footer drawers; the observer covers a jump with no transition (reduced motion, a resize).
    for (const type of ["transitionrun", "transitionstart"]) document.addEventListener(type, follow);
    for (const target of [window, visualViewport]) for (const type of ["resize", "scroll"]) target?.addEventListener(type, follow);
    const sizes = new ResizeObserver(resized);
    sizes.observe(frame);
    sizes.observe(canvas);
    cursorLight.position.set(0, chestY + 0.3, chestZ + CURSOR_STANDOFF); // front-top until the cursor moves it
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) addEventListener("pointermove", moveCursorLight);
    await knitLoaded(); // the knit normal maps, so the reveal paints with the texture already on
    requestRender();
    settle(); // relax into the drape; the intro covers it, and it stops once at rest
    await document.fonts.load("700 64px Inter").catch(() => {});
    draw();
  })();

  return { ready, setText, turnBy, faceFront };
}
