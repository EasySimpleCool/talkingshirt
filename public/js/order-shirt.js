// The 3D shirt for the ordering page (docs/3d-shirt.md): a still, front-facing shirt with the typed
// word and a caret drawn on the chest. The real <input> stays the keyboard/caret source of truth and is
// invisible (order.css); this only draws what the shirt shows. No rotation and no cloth this round, so it
// is 3d.html's shirt (load shirt.glb, dress from tokens, project a chest decal) minus OrbitControls, framed
// so the print lands where the flat PNG's chest guide did, and rendered on demand (a still shirt costs
// nothing between keystrokes).

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { token, dressShirt } from "/js/tshirt-look.js";
import { caretX } from "/js/order-text.js";

const CHEST_FROM_TOP = 0.24; // the chest row, as a fraction of the shirt's height (where the decal sits)
const PRINT_W = 0.20; // the print box on the model, metres
// Where the shirt sits in its square canvas, mirroring landing.css so the drawn word lands on the
// invisible input: the chest row 27% down, the print box 22% of the width.
const CHEST_FROM_TOP_SCREEN = 0.27;
const PRINT_FRACTION = 0.22;

// Builds the shirt in `canvas`, sized to `wrapper` (the square that animates with the zoom). Returns
// { ready, setText, requestRender }. `onError` is called if WebGL isn't available or the model fails,
// so the page can fall back to the PNG.
export function createShirtView(canvas, wrapper, { onError } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    onError?.(e);
    return { ready: Promise.reject(e), setText() {}, requestRender() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => requestRender());

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5; // dim, so a black tee stays black
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-1, 1.5, 2);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(25, 1, 0.05, 20);

  // Render once per frame, only when something changed (text, caret blink, a zoom step).
  let raf = 0;
  const requestRender = () => {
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

  // Frame the shirt in the square canvas: print box = PRINT_FRACTION of the width, chest row
  // CHEST_FROM_TOP_SCREEN down. Recomputed on every resize so the zoom (the wrapper animating its size)
  // scales the shirt exactly as it scaled the PNG.
  let chestY = 0, chestZ = 0, framed = "";
  const frame = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || `${w}x${h}` === framed) return;
    framed = `${w}x${h}`;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = PRINT_W / (PRINT_FRACTION * 2) / (t * aspect);
    camera.position.set(0, chestY, chestZ + dist);
    camera.lookAt(0, chestY, chestZ);
    camera.setViewOffset(w, h, 0, (0.5 - CHEST_FROM_TOP_SCREEN) * h, w, h); // slide the chest up to 0.27
    camera.updateProjectionMatrix();
    requestRender();
  };

  const ready = (async () => {
    const gltf = await new GLTFLoader().loadAsync("/assets/models/shirt.glb");
    dressShirt(gltf.scene.getObjectByProperty("isMesh", true).material); // colour + sheen from the tokens
    scene.add(gltf.scene);
    scene.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(gltf.scene);
    chestY = box.max.y - CHEST_FROM_TOP * (box.max.y - box.min.y);
    const hit = new THREE.Raycaster(new THREE.Vector3(0, chestY, 1), new THREE.Vector3(0, 0, -1)).intersectObject(gltf.scene, true)[0];
    chestZ = hit.point.z;
    scene.add(new THREE.Mesh(
      new DecalGeometry(hit.object, hit.point, new THREE.Euler(), new THREE.Vector3(PRINT_W, PRINT_W * cv.height / cv.width, 0.1)),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false }),
    ));

    new ResizeObserver(frame).observe(wrapper); // the wrapper animates its size through the zoom
    addEventListener("resize", frame);
    frame();
    await document.fonts.load("700 64px Inter").catch(() => {});
    draw();
  })().catch((e) => { onError?.(e); throw e; });

  return { ready, setText, requestRender };
}
