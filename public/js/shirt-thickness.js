// Gives the thin shirt the look of CLO's "Thick" export, in code (docs/3d-shirt-plan.md), so we keep
// shipping Thin (small, 4 open edges, works with the cloth solver). The geometry maths live in the
// three-free shirt-shell.js; this wraps them in three meshes. The solver and the print stay on the thin
// mesh; this only adds render geometry. On the moving (cloth) page, call update() each frame.

import * as THREE from "three";
import { buildShell } from "./shirt-shell.js";

// `outer` is the thin render mesh: an indexed BufferGeometry (POSITION, UV, groups per material) with a
// material array (Body, Collar). Returns { group, update }:
//   group  — the inner layer + the rim, to add to the scene next to `outer`.
//   update — rebuilds the inner + rim and the outer's crack-free normals from `outer`'s current positions.
//            Call once for a still shirt, or every frame while the cloth moves.
export function thickenShirt(outer, { thickness = 0.002, segments = 6 } = {}) {
  const geo = outer.geometry;
  const outPos = geo.attributes.position.array;
  const mats = Array.isArray(outer.material) ? outer.material : [outer.material];
  const shell = buildShell(outPos, geo.index.array, geo.groups, { thickness, segments });

  // Crack-free normals on the outer mesh itself (replace whatever it had).
  geo.setAttribute("normal", new THREE.BufferAttribute(shell.outerNormal, 3));

  // Inner layer: the surface pushed in, wound the other way, same materials and UVs as the outer.
  const inner = new THREE.BufferGeometry();
  inner.setAttribute("position", new THREE.BufferAttribute(shell.innerPosition, 3));
  inner.setAttribute("normal", new THREE.BufferAttribute(shell.innerNormal, 3));
  inner.setAttribute("uv", geo.attributes.uv); // share the outer UVs so the knit tiles the same inside
  inner.setIndex(new THREE.BufferAttribute(shell.innerIndex, 1));
  for (const g of shell.innerGroups) inner.addGroup(g.start, g.count, g.materialIndex);
  const innerMesh = new THREE.Mesh(inner, outer.material);
  innerMesh.frustumCulled = false;

  // Rim: double-sided clones of the materials (a thin strip's winding is fiddly), names kept so the knit
  // still routes by material in dressShirtScene.
  const rimMats = mats.map((m) => { const c = m.clone(); c.name = m.name; c.side = THREE.DoubleSide; return c; });
  const rim = new THREE.BufferGeometry();
  rim.setAttribute("position", new THREE.BufferAttribute(shell.rimPosition, 3));
  rim.setAttribute("normal", new THREE.BufferAttribute(shell.rimNormal, 3));
  rim.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(shell.rimPosition.length / 3 * 2), 2));
  rim.setIndex(new THREE.BufferAttribute(shell.rimIndex, 1));
  for (const g of shell.rimGroups) rim.addGroup(g.start, g.count, g.materialIndex);
  const rimMesh = new THREE.Mesh(rim, rimMats.length === 1 ? rimMats[0] : rimMats);
  rimMesh.frustumCulled = false;

  const update = () => {
    shell.update(outPos);
    geo.attributes.normal.needsUpdate = true;
    inner.attributes.position.needsUpdate = true;
    inner.attributes.normal.needsUpdate = true;
    rim.attributes.position.needsUpdate = true;
    rim.attributes.normal.needsUpdate = true;
  };

  const group = new THREE.Group();
  group.add(innerMesh, rimMesh);
  return { group, update, rimMaterials: rimMats };
}
