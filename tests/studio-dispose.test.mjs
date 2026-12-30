import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../public/vendor/three/three.module.min.js";
import { disposeOwnedBranch } from "../public/studio-dispose.js";
test("retiring furniture disposes its label texture and material but keeps shared materials", () => {
  const root = new THREE.Group(),
    geometry = new THREE.BoxGeometry(),
    texture = new THREE.Texture(),
    labelMaterial = new THREE.MeshBasicMaterial({ map: texture }),
    shared = new THREE.MeshStandardMaterial();
  root.add(new THREE.Mesh(geometry, labelMaterial), new THREE.Mesh(geometry, shared));
  const resources = new Set([geometry, texture, labelMaterial]);
  const disposed = [];
  for (const [name, item] of [
    ["geometry", geometry],
    ["texture", texture],
    ["label", labelMaterial],
    ["shared", shared],
  ])
    item.addEventListener("dispose", () => disposed.push(name));
  disposeOwnedBranch(root, resources);
  assert.deepEqual(disposed.sort(), ["geometry", "label", "texture"]);
  assert.equal(resources.size, 0);
});
