import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../public/vendor/three/three.module.min.js";
import { createStudioPass, createRigBatches, LIVE } from "../public/studio-render.js";
import { disposeOwnedBranch } from "../public/studio-dispose.js";
import { createStudioLife, syncStudioLife, stepStudioLife } from "../public/studio-life.js";
import { buildStudioState } from "../public/studio-state.js";

test("stationary views reuse color and depth until camera, drawing size or furniture changes", () => {
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-8, 8, 6, -6),
    resources = new Set();
  const calls = [];
  let target = null;
  const renderer = {
    domElement: { width: 500, height: 300 },
    capabilities: { maxSamples: 4 },
    setRenderTarget(next) {
      target = next;
    },
    render(s, c) {
      const surface = s.children[0];
      if (target) {
        assert.equal(surface.visible, false);
        assert.equal(surface.material.uniforms.depth.value, target.depthTexture);
        assert.equal(target.width, this.domElement.width);
        assert.equal(c.layers.mask, 1);
        calls.push("cache");
      } else {
        assert.ok(c.layers.isEnabled(LIVE));
        calls.push(surface.visible ? "reuse" : "full");
      }
    },
  };
  const pass = createStudioPass(renderer, scene, camera, resources);
  pass.render();
  pass.render();
  pass.render();
  assert.deepEqual(calls.splice(0), ["full", "cache", "reuse", "reuse"]);
  camera.position.x = 5;
  pass.render();
  pass.render();
  renderer.domElement.width = 780;
  pass.render();
  pass.render();
  pass.invalidate();
  pass.render();
  assert.deepEqual(calls, ["full", "cache", "reuse", "full", "cache", "reuse", "cache", "reuse"]);
  for (const resource of resources) resource.dispose();
});

test("moving rigs share one buffer per primitive, grow safely and retire without ghost instances", () => {
  const scene = new THREE.Scene(),
    resources = new Set(),
    material = new THREE.MeshStandardMaterial();
  const rigs = createRigBatches(scene, material, resources);
  const records = Array.from({ length: 16 }, (_, i) => {
    const root = new THREE.Group();
    root.position.x = i;
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 1), material);
    root.add(limb);
    root.updateMatrixWorld();
    return { limb, root, parts: rigs.register(root) };
  });
  rigs.append(records[0].parts);
  rigs.flush();
  const old = scene.children[0];
  let disposed = false;
  old.addEventListener("dispose", () => (disposed = true));
  for (const actor of records) rigs.append(actor.parts);
  rigs.flush();
  assert.equal(scene.children.length, 1);
  const mesh = scene.children[0];
  assert.equal(mesh.count, 16);
  assert.ok(disposed && !resources.has(old));
  const actor = records.at(-1);
  actor.limb.position.z = 4;
  actor.root.updateMatrixWorld();
  rigs.append(actor.parts);
  rigs.flush();
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(0, m);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(m).toArray(), [15, 0, 4]);
  assert.equal(mesh.count, 1);
  rigs.flush();
  assert.equal(mesh.count, 0);
  disposeOwnedBranch(mesh, resources);
  assert.equal(resources.size, 0);
});

test("16 Codex agents share a collision grid and reach separate seats after simultaneous activity changes", () => {
  const life = createStudioLife();
  const update = (phase, count) => {
    const { stations, agents } = buildStudioState({
      agents: Array.from({ length: count }, (_, i) => ({
        id: "session-" + i,
        runtime: "codex",
        assigned_zone: "lab",
        presence: "active",
        activity: i < 2 ? phase : "coding",
      })),
    });
    syncStudioLife(life, agents, stations, { departures: [] });
  };
  update("coding", 16);
  stepStudioLife(life, 0, { reducedMotion: true });
  const grid = life.grid;
  update("testing", 16);
  assert.equal(life.grid, grid);
  for (let i = 0; i < 1200; i++) stepStudioLife(life, 0.05);
  const actors = [...life.actors.values()];
  assert.equal(actors.filter((a) => a.room === "testing").length, 2);
  assert.equal(new Set(actors.map((a) => a.workstation.id)).size, 16);
  assert.ok(actors.every((a) => a.phase === "working" && !a.blocked));
  update("coding", 1);
  assert.notEqual(life.grid, grid);
  assert.equal(life.actors.size, 1);
});
