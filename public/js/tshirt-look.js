// How the shirt looks, from the design tokens (docs/3d-shirt.md). The CLO file gives the shape, and
// the material's roughness and specular; the colour and the sheen come from the "tshirt" token set,
// so the shirt's colour is changed in the tokens, not in CLO. Browser only.
//
// shortcut: no fallback colour. A missing token throws, naming it, so a stale tokens.css shows up
// at once instead of as a wrong-looking shirt. Add the token to talkingshirt-tokens and re-pin
// public/css/tokens.css (README, Tokens).

import * as THREE from "three";

const TOKENS = {
  body: "--output-color-tshirt-body", // the cloth
  sheen: "--output-color-tshirt-sheen", // light catching the cloth's fuzz at grazing angles
};

// The knit normal maps. CLO's export carries no textures (Unified UV bakes one atlas over the whole
// shirt, so a real-size knit turns to mush), so the site tiles these 11 mm tiles in code instead. The
// repeat count isn't a guess: dressShirtScene measures the shirt's real metres-per-UV and tiles so one
// tile covers TILE_*_MM of cloth, which survives a re-export at a different UV scale.
const KNIT = {
  body: "/assets/models/textures/jersey-knit-normal-11mm.png", // jersey, for the Body material
  collar: "/assets/models/textures/rib-knit-normal-11mm.png", // rib, for the Collar material
};
const TILE_W_MM = 18, TILE_H_MM = 18; // tile size on the shirt (chosen on a real screen; coarser than real so it doesn't shimmer)
const NORMAL_SCALE = 1; // the map's true relief — more reads as noise on matte black

let texLoader;
const knitTiles = {};
const knitLoads = [];

function knitNormal(url) {
  if (knitTiles[url]) return knitTiles[url];
  texLoader ??= new THREE.TextureLoader();
  let settle;
  knitLoads.push(new Promise((r) => (settle = r)));
  const tex = texLoader.load(url, settle, undefined, settle); // settle the gate on load or error either way
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace; // a normal map is data, not colour
  tex.anisotropy = 1; // chosen on a real screen; higher just sharpened the shimmer
  return (knitTiles[url] = tex);
}

// Resolves once every knit tile dressShirt has requested has loaded (or failed). On-demand pages await
// this before the first render so the knit is there at the reveal; animated pages don't need it.
export function knitLoaded() {
  return Promise.all(knitLoads);
}

// Millimetres of cloth per UV unit on a mesh, from the median triangle edge (world length / UV length).
// Returns null if the mesh has no UVs. Used to size the knit tile to real-world units.
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function mmPerUV(mesh) {
  const g = mesh.geometry, pos = g.attributes.position, uv = g.attributes.uv;
  if (!uv) return null;
  mesh.updateWorldMatrix(true, false);
  const idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count, r = [];
  for (let i = 0; i + 2 < n; i += 3) {
    const i0 = idx ? idx[i] : i, i1 = idx ? idx[i + 1] : i + 1;
    _a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
    _b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
    const world = _a.distanceTo(_b) * 1000, uvLen = Math.hypot(uv.getX(i1) - uv.getX(i0), uv.getY(i1) - uv.getY(i0));
    if (uvLen > 1e-6 && world > 1) r.push(world / uvLen);
  }
  if (!r.length) return null;
  r.sort((x, y) => x - y);
  return r[r.length >> 1];
}

let probe;

// A token's colour as the browser resolves it. Tokens are var() chains, so let the browser resolve one
// on a probe element rather than parsing the CSS.
export function token(name) {
  if (!getComputedStyle(document.documentElement).getPropertyValue(name).trim()) {
    throw new Error(`Missing design token ${name}. Add it to talkingshirt-tokens and re-pin public/css/tokens.css (README, Tokens).`);
  }
  probe ??= document.body.appendChild(document.createElement("i"));
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
}

// Sets the colour, sheen and tiled knit normal of one of the shirt's materials. The GLB carries no maps,
// so assigning normalMap here adds detail rather than overwriting CLO's (rib for the collar, jersey else).
export function dressShirt(material) {
  material.color.set(token(TOKENS.body));
  Object.assign(material, { sheen: 0.5, sheenRoughness: 0.5 });
  material.sheenColor.set(token(TOKENS.sheen));
  material.normalMap = knitNormal(/collar/i.test(material.name) ? KNIT.collar : KNIT.body);
  material.normalScale.set(NORMAL_SCALE, NORMAL_SCALE);
  material.needsUpdate = true; // adding a map recompiles the material's shader
}

// Dresses every material in the loaded shirt. CLO exports the body and the collar rib as two
// materials, so dressing only the first mesh leaves the collar at its undressed default. Also sizes each
// material's knit tile to real-world units from the mesh it's measured on.
export function dressShirtScene(root) {
  root.updateMatrixWorld(true);
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material || [])) {
      if (seen.has(m)) continue;
      seen.add(m);
      dressShirt(m);
      const mm = mmPerUV(o);
      if (m.normalMap && mm) { m.normalMap.repeat.set(mm / TILE_W_MM, mm / TILE_H_MM); _knit.push({ m, mm }); }
    }
  });
}

// TEMP (live tuner on order.html): re-scale the knit tile (mm/tile), relief and sharpness on the fly, so
// the right values can be found on a real GPU. Remove this and bake the chosen values into the constants.
const _knit = [];
export function tuneKnit({ tileMM, normalScale, anisotropy }) {
  for (const { m, mm } of _knit) {
    if (tileMM) m.normalMap.repeat.set(mm / tileMM, mm / tileMM);
    if (normalScale != null) m.normalScale.set(normalScale, normalScale);
    if (anisotropy != null) { m.normalMap.anisotropy = anisotropy; m.normalMap.needsUpdate = true; }
    m.needsUpdate = true;
  }
}
