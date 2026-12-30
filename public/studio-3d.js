import { createStudioPass, createRigBatches, LIVE, matchStudioExposure } from "./studio-render.js";
import { skyline } from "./studio-art.js";
import * as THREE from "./vendor/three/three.module.min.js";
import { buildStudioState } from "./studio-state.js";
import { disposeOwnedBranch } from "./studio-dispose.js";
import {
  deskPresentation,
  deskScreenKey,
  officePresence,
  restGesture,
  drawDeskScreen,
  drawOfficeBoard,
} from "./studio-atmosphere.js";
import { workGesture, solveArm } from "./studio-motion.js";
import { buildHeadquarters } from "./studio-headquarters.js";
import { buildOffice } from "./studio-building.js";
import { CAMERA_AREAS, OFFICE_DOOR, AGENT_RIG, ROOM_STATIONS } from "./studio-layout.js";
import {
  createStudioLife,
  syncStudioLife,
  stepStudioLife,
  loungeSeat,
  ENTRANCE,
  chairTravel,
  describeJourney,
  stepRoomDoor,
} from "./studio-life.js";

// All geometry is local and procedural. No external models, textures or telemetry.
export function createStudio({ host, onSelect, onAgentSelect, onFailure, motionPreference }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.domElement.setAttribute(
    "aria-label",
    "Interactive 3D Night Studio. Drag to orbit; select a person or desk to inspect live activity.",
  );
  renderer.domElement.setAttribute("role", "img");
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.1, 260);
  const materials = new Map();
  const resources = new Set();
  const material = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!materials.has(key)) {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...extra });
      mat.onBeforeCompile = matchStudioExposure;
      materials.set(key, mat);
    }
    return materials.get(key);
  };
  function mesh(geometry, color, parent = scene, extra = {}) {
    resources.add(geometry);
    const object = new THREE.Mesh(geometry, material(color, extra));
    if (extra.transparent) object.layers.set(LIVE);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(w, h, d, x, y, z, color, parent = scene, extra) {
    const object = mesh(new THREE.BoxGeometry(w, h, d), color, parent, extra);
    object.position.set(x, y, z);
    return object;
  }
  function cylinder(rt, rb, h, x, y, z, color, parent = scene) {
    const object = mesh(new THREE.CylinderGeometry(rt, rb, h, 20), color, parent);
    object.position.set(x, y, z);
    return object;
  }
  function sphere(r, x, y, z, color, parent = scene) {
    const object = mesh(new THREE.SphereGeometry(r, 16, 12), color, parent);
    object.position.set(x, y, z);
    return object;
  }
  function label(text, w, h, x, y, z, parent = scene, color = "#e8dbc4", bg = "#293830") {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 768, 160);
    ctx.fillStyle = color;
    ctx.font = "500 68px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 384, 80, 720);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    resources.add(texture);
    const mat = new THREE.MeshBasicMaterial({ map: texture });
    resources.add(mat);
    const geo = new THREE.PlaneGeometry(w, h);
    resources.add(geo);
    const object = new THREE.Mesh(geo, mat);
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  function screenSurface(object, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d"),
      texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    resources.add(texture);
    resources.add(mat);
    object.material = mat;
    let previous = null;
    return {
      paint(key, draw) {
        if (previous === key) return;
        previous = key;
        draw(ctx);
        texture.needsUpdate = true;
      },
    };
  }
  function plant(x, z, size = 1, parent = scene, y = 0) {
    cylinder(0.22 * size, 0.17 * size, 0.38 * size, x, y + 0.19 * size, z, "#b78b69", parent);
    cylinder(0.18 * size, 0.18 * size, 0.025, x, y + 0.39 * size, z, "#312b20", parent);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const leaf = sphere(
        0.22 * size,
        x + Math.sin(a) * 0.18 * size,
        y + (0.55 + (i % 3) * 0.15) * size,
        z + Math.cos(a) * 0.18 * size,
        i % 2 ? "#5f7950" : "#879b67",
        parent,
      );
      leaf.scale.set(0.55, 1.8, 0.75);
      leaf.rotation.z = Math.sin(a) * 0.65;
    }
  }

  scene.add(new THREE.HemisphereLight("#c0bdff", "#826778", 1.75));
  const sun = new THREE.DirectionalLight("#ffe0b0", 2.6);
  sun.position.set(1, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42 });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.0001;
  scene.add(sun);
  const moon = new THREE.DirectionalLight("#9cbddc", 1.5);
  moon.position.set(-2, 4, -6);
  scene.add(moon);

  const windows = [];
  const construction = {
    screenSurface,
    box,
    cylinder,
    plant,
    label,
    sphere,
    windows,
    group() {
      const object = new THREE.Group();
      scene.add(object);
      return object;
    },
    glass(w, h, d, x, y, z, parent) {
      return box(w, h, d, x, y, z, "#b6d5c7", parent, {
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
    },
  };
  const architecture = buildOffice(construction);
  const roof = buildHeadquarters(construction);
  for (const [i, pane] of windows.entries()) {
    screenSurface(pane, 1200, 360).paint("night", (ctx) => {
      if (i % 2) {
        ctx.translate(1200, 0);
        ctx.scale(-1, 1);
      }
      skyline(ctx, i === 2);
    });
  }
  let doorOpening = 0;
  const officeBoard = screenSurface(architecture.board, 768, 240);
  // A real local clock gives the otherwise quiet room a sense of time.
  const clockFace = cylinder(0.58, 0.58, 0.08, 1, 2.45, -7.68, "#e4d8ba");
  clockFace.rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const mark = box(
      0.028,
      0.08,
      0.012,
      1 + Math.sin(a) * 0.48,
      2.45 + Math.cos(a) * 0.48,
      -7.615,
      "#52614c",
    );
    mark.rotation.z = -a;
  }
  const clockHands = [0.28, 0.4].map((length) => {
    const hand = new THREE.Group();
    hand.position.set(1, 2.45, -7.59);
    scene.add(hand);
    box(0.035, length, 0.018, 0, length / 2, 0, "#485944", hand);
    return hand;
  });
  label("LOCAL TIME", 1.15, 0.2, 1, 1.67, -7.7);

  const rigs = createRigBatches(scene, material("#ffffff"), resources);
  const background = createStudioPass(renderer, scene, camera, resources);
  const stationMeshes = new Map();
  const pickables = [];
  function station(item, overflow = false) {
    const group = new THREE.Group();
    group.position.set(item.x, 0.11, item.z);
    scene.add(group);
    const accent = item.color;
    const inputSeat = item.room === "inputRoom";
    // A stitched mat and desk light anchor each station to the floor.
    if (!item.room) {
      box(3.28, 0.018, 2.8, 0, 0.012, 0.49, "#353049", group);
      box(3.19, 0.015, 2.72, 0, 0.029, 0.49, "#534964", group);
      for (const z of [-0.76, 1.74]) box(3, 0.008, 0.024, 0, 0.043, z, accent, group);
      for (const x of [-1.5, 1.5]) box(0.024, 0.008, 2.5, x, 0.043, 0.49, accent, group);
      // Low acoustic screen and slim status stripe, within the desk footprint.
      box(2.21, 0.52, 0.085, 0, 1.22, -0.62, "#42495e", group);
      box(2.23, 0.04, 0.095, 0, 1.49, -0.62, accent, group);
      box(2.18, 0.085, 0.06, 0, 0.86, 0.545, accent, group);
      plant(-0.91, -0.32, 0.49, group, 1);
      for (let i = 0; i < 3; i++)
        box(0.4, 0.049, 0.34, 0.72, 1.015 + 0.05 * i, 0.31, ["#ed8d63", "#7e8ede", "#f9d594"][i], group);
    }
    const top = box(2.22, 0.14, 1.13, 0, 0.91, 0, inputSeat ? "#d2bd96" : "#b78156", group);
    top.userData.station = item.zone || item.id;
    pickables.push(top);
    box(2.12, 0.06, 1.06, 0, 0.82, 0, "#5a4937", group);
    for (const x of [-0.91, 0.91])
      for (const z of [-0.38, 0.38]) box(0.09, 0.8, 0.09, x, 0.4, z, "#394039", group);
    box(0.87, 0.025, 0.34, 0, 1.005, 0.39, "#43524d", group);
    for (let i = 0; i < (inputSeat ? 0 : 9); i++)
      box(0.055, 0.008, 0.2, -0.34 + i * 0.083, 1.023, 0.39, "#8b9690", group);
    box(0.11, 0.065, 0.18, 0.66, 1.02, 0.3, "#c1c5b1", group);
    box(0.38, 0.05, 0.27, 0, 1.02, -0.27, "#323b37", group);
    box(0.055, 0.3, 0.055, 0, 1.15, -0.29, "#414941", group);
    box(inputSeat ? 0.85 : 1.25, 0.73, 0.09, 0, 1.55, -0.3, "#252e2a", group);
    box(0.19, 0.135, 0.012, 0, 1.59, -0.349, accent, group);
    box(0.105, 0.028, 0.014, 0, 1.59, -0.356, "#262038", group);
    for (const x of [-0.4, -0.35, -0.3, 0.3, 0.35, 0.4])
      box(0.02, 0.16, 0.014, x, 1.4, -0.348, "#151d2c", group);
    const screen = box(inputSeat ? 0.73 : 1.13, 0.61, 0.015, 0, 1.55, -0.246, "#607e79", group, {
      emissive: accent,
      emissiveIntensity: 0.06,
    });
    screen.userData.station = item.zone || item.id;
    pickables.push(screen);
    const display = screenSurface(screen, 512, 288);
    // Ceramic mug, task lamp, and a small paper notebook.
    cylinder(0.095, 0.083, 0.17, -0.79, 1.07, 0.28, "#ded0b4", group);
    cylinder(0.074, 0.074, 0.009, -0.79, 1.159, 0.28, "#5e4230", group);
    const handle = mesh(new THREE.TorusGeometry(0.063, 0.02, 8, 14), "#ded0b4", group);
    handle.position.set(-0.9, 1.08, 0.28);
    cylinder(0.15, 0.15, 0.04, 0.87, 1.015, -0.35, "#555e49", group);
    cylinder(0.021, 0.021, 0.49, 0.87, 1.25, -0.35, "#929072", group);
    const shade = cylinder(0.12, 0.22, 0.18, 0.82, 1.51, -0.35, "#d2b47d", group);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: "#ffdf96",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    resources.add(glowMaterial);
    const glowGeometry = new THREE.CircleGeometry(0.72, 24);
    resources.add(glowGeometry);
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    glow.visible = false;
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0.35, 0.986, -0.1);
    glow.scale.y = 0.68;
    group.add(glow);
    box(0.32, 0.026, 0.4, -0.8, 1.0, -0.24, "#b8ba9d", group);
    const chair = new THREE.Group();
    group.add(chair);
    for (const x of [-0.34, 0.34]) {
      box(0.08, 0.06, 0.38, x, 0.94, 1.04, accent, chair);
      box(0.05, 0.37, 0.05, x, 0.74, 1.04, "#3d433a", chair);
    }
    // All chair parts move together during the seating sequence.
    cylinder(0.34, 0.34, 0.12, 0, 0.54, 0.91, accent, chair);
    box(0.67, 0.49, 0.13, 0, 0.81, 1.17, accent, chair);
    cylinder(0.045, 0.045, 0.43, 0, 0.28, 0.91, "#3d433a", chair);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const leg = box(0.04, 0.055, 0.65, 0, 0.09, 0.91, "#3d433a", chair);
      leg.rotation.y = a;
    }
    const plate = label(
      (item.title || "Workstation").replace(" Desk", "").replace(" Table", "").replace(" Rack", ""),
      1.57,
      0.32,
      0,
      0.7,
      0.59,
      group,
      "#e6decc",
      "#18243a",
    );
    plate.userData.station = item.zone || item.id;
    pickables.push(plate);
    const ring = mesh(new THREE.RingGeometry(0.43, 0.47, 40), accent, group, {
      emissive: accent,
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
    });
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.045, 1.03);
    ring.visible = false;
    if (item.id === "backend") {
      box(0.48, 0.66, 0.62, 0.82, 0.35, -0.1, "#37423b", group);
      for (let i = 0; i < 4; i++) {
        box(0.36, 0.085, 0.025, 0.82, 0.17 + i * 0.14, 0.22, "#555c4d", group);
        box(0.035, 0.028, 0.03, 0.95, 0.17 + i * 0.14, 0.24, "#b8c693", group);
      }
    }
    for (const livePart of [ring, screen, glow, shade]) livePart.layers.set(LIVE);
    const parts = rigs.register(chair);
    if (overflow) batchFurniture(group);
    stationMeshes.set(item.id, { group, screen, ring, shade, display, glow, chair, parts });
    background.invalidate();
  }
  [...buildStudioState().stations, ...ROOM_STATIONS].forEach((item) => station(item));

  // Batch fixed box geometry per room. Chairs, doors, screen textures and lights stay independent.
  const dynamic = new Set([
    roof,
    architecture.left,
    architecture.right,
    ...architecture.roomDoors.map((d) => d.panel),
    ...clockHands,
    ...architecture.mugs.map((m) => m.mesh),
    ...architecture.loungeMugs.map((m) => m.mesh),
    ...architecture.pendants,
    ...[...stationMeshes.values()].flatMap((s) => [s.chair, s.shade]),
  ]);
  for (const root of dynamic) if (root !== roof) root.traverse((o) => o.layers.set(LIVE));
  architecture.board.layers.set(LIVE);
  scene.traverse((o) => {
    if (o.isLight) o.layers.enable(LIVE);
  });
  // Overflow desks arrive after scene creation. Keep each batch under its
  // desk so a retiring session releases the instance buffer and its geometry.
  function batchFurniture(root) {
    const batches = new Map();
    root.updateWorldMatrix(true, true);
    const local = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const transform = new THREE.Matrix4();
    root.traverse((obj) => {
      if (
        !obj.isMesh ||
        obj.geometry.type !== "BoxGeometry" ||
        obj.material.map ||
        obj.material.transparent ||
        !obj.visible
      )
        return;
      for (let p = obj; p; p = p.parent) if (dynamic.has(p)) return;
      const pos = obj.getWorldPosition(new THREE.Vector3());
      const key = root !== scene ? "desk" : Math.floor((pos.x + 4) / 8) + ":" + Math.floor((pos.z + 4) / 8);
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(obj);
    });
    const cube = new THREE.BoxGeometry();
    resources.add(cube);
    for (const objects of batches.values()) {
      const batch = new THREE.InstancedMesh(cube, material("#ffffff"), objects.length);
      objects.forEach((obj, i) => {
        const { width, height, depth } = obj.geometry.parameters;
        batch.setMatrixAt(
          i,
          transform.makeScale(width, height, depth).premultiply(obj.matrixWorld).premultiply(local),
        );
        batch.setColorAt(i, obj.material.color);
        obj.visible = false;
      });
      batch.castShadow = batch.receiveShadow = true;
      root.add(batch);
      resources.add(batch);
    }
  }
  batchFurniture(scene);
  const life = createStudioLife();
  const actorMeshes = new Map();
  const actorLabels = new Map();
  function actor(record, index) {
    const group = new THREE.Group();
    scene.add(group);
    group.userData.actorId = record.id;
    group.rotation.order = "YXZ";
    const body = box(0.41, 0.43, 0.33, 0, 0.76, 0, record.color, group);
    box(0.32, 0.065, 0.34, 0, 0.61, 0, "#493955", group);
    box(0.13, 0.115, 0.02, 0.075, 0.81, 0.17, "#faf4ea", group);
    const head = new THREE.Group();
    head.position.y = 1.1;
    group.add(head);
    const hair = record.runtime === "claude-code" ? "#643334" : "#352a54";
    box(0.475, 0.43, 0.42, 0, 0.055, 0, "#f6c497", head);
    box(0.515, 0.15, 0.46, 0, 0.276, -0.01, hair, head);
    box(0.5, 0.37, 0.16, 0, 0.055, -0.168, hair, head);
    box(0.23, 0.075, 0.08, -0.112, 0.17, 0.2, hair, head);
    for (const side of [-1, 1]) {
      box(0.049, 0.076, 0.025, 0.102 * side, 0.05, 0.216, "#2a1933", head);
      box(0.065, 0.027, 0.025, 0.154 * side, -0.02, 0.214, "#db856f", head);
      box(0.044, 0.26, 0.095, 0.25 * side, 0.19, 0, "#241e35", head);
      box(0.099, 0.205, 0.19, 0.255 * side, 0.046, 0, record.color, head);
      box(0.02, 0.118, 0.107, 0.31 * side, 0.046, 0, "#f1e9da", head);
    }
    box(0.54, 0.05, 0.105, 0, 0.361, 0, "#241e35", head);
    box(0.072, 0.018, 0.014, 0, -0.05, 0.218, "#754845", head);
    const arms = [];
    const legs = [];
    const knees = [];
    for (const x of [-0.24, 0.24]) {
      const arm = new THREE.Group();
      arm.position.set(x, AGENT_RIG.shoulder, 0.08);
      group.add(arm);
      const upper = box(0.12, 0.28, 0.13, 0, -0.14, 0, record.color, arm);
      const forearm = box(0.1, 0.28, 0.11, 0, -0.42, 0, record.color, arm);
      const hand = sphere(0.068, 0, -0.56, 0, "#d7b794", arm);
      arm.userData = { upper, forearm, hand, target: new THREE.Vector3(0, -0.5, 0) };
      arms.push(arm);
    }
    for (const x of [-0.105, 0.105]) {
      const leg = new THREE.Group();
      leg.position.set(x, AGENT_RIG.hip, 0);
      group.add(leg);
      box(0.15, AGENT_RIG.thigh, 0.17, 0, -AGENT_RIG.thigh / 2, 0, "#424b49", leg);
      const knee = new THREE.Group();
      knee.position.y = -AGENT_RIG.thigh;
      leg.add(knee);
      box(0.14, AGENT_RIG.shin - 0.05, 0.16, 0, -(AGENT_RIG.shin - 0.05) / 2, 0, "#424b49", knee);
      box(0.17, AGENT_RIG.foot, 0.24, 0, -AGENT_RIG.shin, 0.04, "#303732", knee);
      legs.push(leg);
      knees.push(knee);
    }
    box(0.34, 0.28, 0.12, -0.24, 0.62, -0.04, "#6a735e", group);
    const tablet = box(0.31, 0.035, 0.38, 0, 0.95, 0.33, "#bcb99b", group);
    box(0.26, 0.008, 0.31, 0, 0.024, 0, "#344d48", tablet);
    tablet.visible = false;
    const shadow = mesh(new THREE.CircleGeometry(0.4, 20), "#201725", group, {
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.18;
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "studio-person-label";
    marker.addEventListener("click", () => selectAgent(record.id));
    host.append(marker);
    actorLabels.set(record.id, marker);
    group.userData.rig = { arms, legs, knees, head, body, tablet, shadow };
    group.userData.parts = rigs.register(group);
    group.userData.record = record;
    group.position.set(ENTRANCE.x, AGENT_RIG.standingRoot, ENTRANCE.z);
    group.scale.setScalar(AGENT_RIG.scale);
    actorMeshes.set(record.id, group);
    return group;
  }
  function removeActor(id, object) {
    disposeOwnedBranch(object, resources);
    scene.remove(object);
    actorMeshes.delete(id);
    actorLabels.get(id)?.remove();
    actorLabels.delete(id);
  }
  function selectAgent(id) {
    const actor = life.actors.get(id);
    const record = actor?.record;
    if (actor) {
      if (followId !== id) startCameraMove();
      selectedSession = id;
      angle = 2.2;
      followId = id;
      focus = { x: actor.position.x, z: actor.position.z, span: 2.66 };
      zoom = 1;
      resize();
    }
    if (record)
      onAgentSelect?.(
        actor.phase === "leaving" ? { ...record, presence: "unobserved", activity: "leaving" } : record,
      );
  }
  function positionLabels() {
    const placed = [];
    const { width, height } = viewport;
    const ordered = [...actorMeshes.entries()].sort(
      ([a], [b]) => Number(b === selectedSession) - Number(a === selectedSession),
    );
    for (const [id, object] of ordered) {
      const marker = actorLabels.get(id);
      const point = new THREE.Vector3(object.position.x, object.position.y + 1.92, object.position.z).project(
        camera,
      );
      const offscreen = Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      const hidden = !object.visible || (offscreen && (id !== selectedSession || !!followId));
      if (marker.hidden !== hidden) marker.hidden = hidden;
      if (marker.hidden) continue;
      const edge = !offscreen
        ? ""
        : Math.abs(point.x) >= Math.abs(point.y)
          ? point.x < 0
            ? "left"
            : "right"
          : point.y < 0
            ? "bottom"
            : "top";
      if (marker.dataset.edge !== edge) marker.dataset.edge = edge;
      const compact =
        actorMeshes.size > 4 &&
        id !== selectedSession &&
        marker.dataset.presence !== "attention" &&
        camera.right > 6;
      const priority = id === selectedSession ? "2" : compact ? "0" : "1";
      if (marker.style.zIndex !== priority) marker.style.zIndex = priority;
      if (marker.classList.contains("compact") !== compact) marker.classList.toggle("compact", compact);
      const w = compact ? 20 : Math.min(220, marker.textContent.length * 7.4 + (offscreen ? 56 : 30));
      const x = Math.max(w / 2, Math.min(width - w / 2, (point.x * 0.5 + 0.5) * width));
      let y = (-point.y * 0.5 + 0.5) * height;
      for (
        let attempt = 0;
        attempt < (compact ? 1 : 2) &&
        placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 4 && Math.abs(p.y - y) < 25);
        attempt++
      )
        y -= 25;
      const left = Math.round(x) + "px",
        top = Math.round(Math.max(31, Math.min(height - 6, y))) + "px";
      if (marker.style.left !== left) marker.style.left = left;
      if (marker.style.top !== top) marker.style.top = top;
      placed.push({ x, y, w });
    }
  }
  let queued = 0;
  let current = buildStudioState();
  let selected = null,
    selectedSession = null;
  let enabled = true;
  let disposed = false;
  let connected = true;
  let lastStatusAt = Date.now();
  let frameHandle = null;
  let lastFrame = 0;
  let elapsed = 0;
  const reducedMotion = motionPreference || window.matchMedia("(prefers-reduced-motion: reduce)");
  let focus = { ...CAMERA_AREAS.hq };
  let followId = null;
  let angle = 0.32;
  let zoom = 1;
  let drag = null;
  let moved = false;
  let transition = null,
    pose;
  function startCameraMove() {
    if (!pose || reducedMotion.matches || !connected || document.hidden) return;
    transition = { from: pose, start: performance.now() };
    wake();
  }
  function setCamera() {
    const aspect = camera.aspect || 1;
    const nearWall = followId ? THREE.MathUtils.smoothstep(-focus.z, 1.7, 5.25) : 0;
    pose = {
      x: focus.x,
      y: focus.y ?? 0.9,
      z: focus.z,
      orbit: angle - nearWall * 1.48,
      slope: followId ? (15.1 + nearWall * 5) / 28 : (focus.slope ?? 0.72),
      width: Math.max(focus.span, (focus.halfHeight ?? focus.span * 0.68) * aspect) / zoom,
    };
    if (transition) {
      const t = THREE.MathUtils.smoothstep(performance.now() - transition.start, 0, 720);
      if (t >= 1 || reducedMotion.matches || !connected) transition = null;
      else {
        const { from } = transition;
        const delta = pose.orbit - from.orbit;
        pose.orbit = from.orbit + Math.atan2(Math.sin(delta), Math.cos(delta));
        for (const key of Object.keys(pose)) pose[key] = THREE.MathUtils.lerp(from[key], pose[key], t);
      }
    }
    // Cut away the east roof when looking through it towards the workstations.
    const showRoof = !followId && Math.cos(pose.orbit) > 0.45;
    if (roof.visible !== showRoof) background.invalidate();
    roof.visible = showRoof;
    camera.position.set(
      pose.x + Math.sin(pose.orbit) * 84,
      pose.y + 84 * pose.slope,
      pose.z + Math.cos(pose.orbit) * 84,
    );
    camera.lookAt(pose.x, pose.y, pose.z);
    camera.right = pose.width;
    camera.left = -pose.width;
    camera.top = pose.width / aspect;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
  }
  function render() {
    if (enabled && !disposed && !document.hidden) {
      const followed = life.actors.get(followId);
      if (followed) {
        focus.x = followed.position.x;
        focus.z = followed.position.z;
      }
      if (followed || transition) setCamera();
      for (const { chair, parts } of stationMeshes.values()) {
        chair.updateWorldMatrix(true, true);
        rigs.append(parts);
      }
      for (const actor of actorMeshes.values())
        if (actor.visible) {
          actor.updateMatrixWorld(true);
          rigs.append(actor.userData.parts);
        }
      rigs.flush();
      background.render();
      positionLabels();
    }
  }
  let viewport;
  function resize() {
    viewport = host.getBoundingClientRect();
    const { width, height } = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    renderer.setSize(width, height, false);
    setCamera();
    render();
  }
  function select(id) {
    selected = id;
    const item = current.stations.find((s) => s.id === id);
    if (!item) {
      const seat = ROOM_STATIONS.find((s) => s.id === id);
      if (seat) {
        const occupant = [...life.actors.values()].find((a) => a.workstation?.id === id);
        if (occupant) {
          selectAgent(occupant.id);
          return;
        }
        followId = null;
        onSelect(seat);
        focus = { ...CAMERA_AREAS[seat.room] };
        zoom = 1;
        resize();
      }
      return;
    }
    if (item) {
      const worker = [...life.actors.values()].find((a) => a.workstation?.id === id && a.phase === "working");
      if (worker) {
        selectAgent(worker.id);
        return;
      }
      onSelect(item);
      followId = null;
      focus = { x: item.x, z: item.z, span: 4 };
      zoom = 1;
      resize();
    }
    updateHighlights();
    render();
  }
  function updateHighlights() {
    for (const item of current.stations) {
      const object = stationMeshes.get(item.id);
      object.ring.visible = selected === item.id || item.focused;
    }
  }
  const raycaster = new THREE.Raycaster();
  raycaster.layers.enable(LIVE);
  function pointerDown(event) {
    if (event.button !== 0) return;
    transition = null;
    drag = { x: event.clientX, start: angle };
    moved = false;
    renderer.domElement.setPointerCapture(event.pointerId);
  }
  function pointerMove(event) {
    if (!drag) return;
    const delta = event.clientX - drag.x;
    moved ||= Math.abs(delta) > 5;
    angle = drag.start + delta * 0.006;
    setCamera();
    render();
  }
  function pointerUp(event) {
    if (!drag) return;
    drag = null;
    if (renderer.domElement.hasPointerCapture(event.pointerId))
      renderer.domElement.releasePointerCapture(event.pointerId);
    if (moved) return;
    const rect = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1,
      ),
      camera,
    );
    const hit = raycaster.intersectObjects([...pickables, ...actorMeshes.values()], true)[0];
    if (hit) {
      let object = hit.object;
      while (object && !object.userData.actorId && !object.userData.station) object = object.parent;
      if (object?.userData.actorId) selectAgent(object.userData.actorId);
      else if (object?.userData.station) select(object.userData.station);
    }
  }
  function pointerCancel() {
    drag = null;
  }
  function contextLost(event) {
    event.preventDefault();
    enabled = false;
    onFailure();
  }
  function visible() {
    if (document.hidden) {
      cancelAnimationFrame(frameHandle);
      frameHandle = null;
    } else {
      lastFrame = 0;
      tick(performance.now());
    }
  }
  function tick(timestamp) {
    if (disposed || !enabled || document.hidden) {
      frameHandle = null;
      return;
    }
    const dt = lastFrame ? Math.min(0.24, Math.max(0, (timestamp - lastFrame) / 1000)) : 0.016;
    lastFrame = timestamp;
    elapsed += dt;
    const sourceFresh = connected && Date.now() - lastStatusAt < 15000 && life.available;
    let animating = false;
    for (let remaining = dt; remaining > 0; remaining -= 0.05)
      animating = stepStudioLife(life, Math.min(0.05, remaining), {
        connected: sourceFresh,
        reducedMotion: reducedMotion.matches,
      });
    if (dt === 0) animating = true;
    for (const [id, object] of actorMeshes) {
      const journey = life.actors.get(id);
      if (!journey) {
        removeActor(id, object);
        continue;
      }
      const record = journey.record;
      object.userData.record = record;
      const actorFresh =
        sourceFresh && (!["stale", "unavailable"].includes(record.presence) || journey.pendingExit);
      object.visible = journey.entryDelay <= 0 && journey.position.z < 14.4;
      const live =
        actorFresh &&
        journey.phase === "working" &&
        record.presence === "active" &&
        (record.age === null || record.age + (Date.now() - lastStatusAt) / 1000 <= 90);
      const walking =
        actorFresh &&
        journey.posture === "walking" &&
        journey.path.length > 0 &&
        !journey.blocked &&
        !reducedMotion.matches;
      const relaxing = actorFresh && journey.phase === "relaxing";
      const resting = actorFresh && (journey.phase === "resting" || relaxing);
      const loungeRead = relaxing && [1, 3, 5].includes(Number(journey.seatFacility?.id.split(":")[1]));
      const rest = resting && !loungeRead;
      const t = journey.clock;
      const rig = object.userData.rig;
      const motion = actorFresh && !reducedMotion.matches;
      const gesture = restGesture(id, t, { connected: actorFresh, reducedMotion: reducedMotion.matches });
      const work = workGesture(id, t, record.activity, {
        connected: actorFresh,
        reducedMotion: reducedMotion.matches,
      });
      const handlingChair =
        ["pulling-chair", "pushing-chair", "rolling-out", "rolling-in"].includes(journey.posture) ||
        (journey.posture === "giving-way" && !!journey.chairDeskId);
      const attention =
        actorFresh && journey.phase === "working" && ["blocked", "awaiting-input"].includes(record.activity);
      const pose = live || attention ? record.pose : loungeRead ? "read" : rest ? "rest" : "stand";
      const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 12);
      const ease = (obj, key, value) => {
        obj[key] += (value - obj[key]) * blend;
      };
      if (actorFresh) {
        const recline = journey.recline || 0;
        const baseY =
          AGENT_RIG.standingRoot - journey.sitAmount * (AGENT_RIG.standingRoot - AGENT_RIG.seatedRoot);
        object.position.set(
          journey.position.x,
          baseY * (1 - recline) +
            0.98 * recline +
            (walking ? Math.abs(Math.sin(t * 9)) * 0.045 : motion ? Math.sin(t * 1.8) * 0.005 : 0),
          journey.position.z + 0.35 * recline,
        );
        // YXZ keeps the recline local to the facing direction (heading PI).
        rig.shadow.visible = walking;
        rig.shadow.position.y = (0.17 - object.position.y) / AGENT_RIG.scale;
        object.rotation.x = (-Math.PI / 2) * recline;
        rig.head.position.z = 0.115 * recline; // Pillow support without lifting the torso off the mattress.
        const turn = Math.atan2(
          Math.sin(journey.heading - object.rotation.y),
          Math.cos(journey.heading - object.rotation.y),
        );
        object.rotation.y += turn * (reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 10));
        object.scale.setScalar(AGENT_RIG.scale);
        const puttingItem = journey.posture === "putting-item-down";
        const readingTablet = ["read", "inspect"].includes(pose) && !walking && !puttingItem;
        // The tablet is part of the rig batch, including when stowed.
        ease(rig.tablet.position, "x", readingTablet ? 0 : -0.24);
        ease(rig.tablet.position, "y", readingTablet ? 1.04 : 0.62);
        ease(rig.tablet.position, "z", readingTablet ? 0.33 : 0);
        ease(rig.tablet.rotation, "z", readingTablet ? 0 : Math.PI / 2);
        ease(rig.tablet.rotation, "x", readingTablet ? 0.25 : 0);
        ease(
          rig.body.rotation,
          "x",
          handlingChair
            ? 0.16
            : walking
              ? -0.08
              : pose === "type"
                ? 0.09
                : rest
                  ? -gesture.stretch * 0.13
                  : 0,
        );
        ease(
          rig.head.rotation,
          "x",
          pose === "think"
            ? 0.15
            : ["type", "read", "inspect"].includes(pose)
              ? 0.22 + work.nod
              : rest
                ? -0.04
                : 0,
        );
        ease(
          rig.head.rotation,
          "y",
          motion && pose === "think" ? work.look : motion && rest ? gesture.look * 0.4 : 0,
        );
        object.updateMatrixWorld(true);
        const campusSeat = journey.seatFacility || journey.facilitySeat;
        const cup = campusSeat
          ? architecture.loungeMugs.find((m) => m.seatId === campusSeat.id)
          : architecture.mugs[journey.seat % 24];
        rig.arms.forEach((arm, i) => {
          const target = new THREE.Vector3(arm.position.x, AGENT_RIG.shoulder - 0.5, 0.08);
          const atWorld = (x, y, z) => target.copy(object.worldToLocal(new THREE.Vector3(x, y, z)));
          if (walking) {
            target.z += Math.sin(t * 9 + i * Math.PI) * 0.22;
            target.y += 0.05;
          } else if (handlingChair && journey.seatWorkstation) {
            const seat = journey.seatWorkstation;
            atWorld(
              seat.x + (i === 0 ? 0.34 : -0.34),
              1.08,
              seat.z + 1.04 + journey.chairPull * chairTravel(seat),
            );
          } else if ((rest || journey.posture === "putting-cup-down") && i === 1 && cup) {
            const mouth = object.localToWorld(new THREE.Vector3(0.18, 1.01, 0.32));
            const lift = rest && cup.holder === id ? gesture.sip : 0;
            atWorld(
              cup.home.x + (mouth.x - cup.home.x) * lift,
              cup.home.y + (mouth.y - cup.home.y) * lift,
              cup.home.z + (mouth.z - cup.home.z) * lift,
            );
          } else if (readingTablet || (puttingItem && i === 0)) {
            const grip = rig.tablet.localToWorld(new THREE.Vector3(i === 0 ? -0.17 : 0.17, 0, 0.04));
            target.copy(object.worldToLocal(grip));
          } else if (pose === "type" && journey.workstation) {
            const seat = journey.workstation;
            atWorld(
              seat.x + (i === 0 ? 0.27 : -0.27),
              1.145 + (motion ? Math.sin(t * 13 + i * 2.4) * 0.012 * work.typing : 0),
              seat.z + 0.39,
            );
          } else if (pose === "think" && i === 0) {
            target.set(-0.12, 1.0, 0.25);
          } else if (rest && i === 0) {
            target.set(-0.32, AGENT_RIG.shoulder - 0.5 + gesture.stretch * 0.82, 0.08);
          }
          target.sub(arm.position);
          arm.userData.target.lerp(target, blend);
          const solved = solveArm(arm.userData.target, i === 0 ? -1 : 1);
          const elbow = new THREE.Vector3(solved.elbow.x, solved.elbow.y, solved.elbow.z),
            hand = new THREE.Vector3(solved.hand.x, solved.hand.y, solved.hand.z);
          arm.userData.upper.position.copy(elbow).multiplyScalar(0.5);
          arm.userData.upper.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, -1, 0),
            elbow.clone().normalize(),
          );
          arm.userData.forearm.position.copy(elbow).add(hand).multiplyScalar(0.5);
          arm.userData.forearm.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, -1, 0),
            hand.clone().sub(elbow).normalize(),
          );
          arm.userData.hand.position.copy(hand);
        });
        rig.legs.forEach((leg, i) => {
          ease(
            leg.rotation,
            "x",
            walking
              ? Math.sin(t * 9 + i * Math.PI) * 0.65
              : (-Math.PI / 2) * journey.sitAmount * (1 - recline),
          );
          ease(
            rig.knees[i].rotation,
            "x",
            journey.sitAmount > 0
              ? (Math.PI / 2) * journey.sitAmount * (1 - recline)
              : walking
                ? Math.max(0, -Math.sin(t * 9 + i * Math.PI)) * 0.6
                : 0,
          );
        });
      }
      const chairAction = {
        "waking-up": "Waking · visual transition",
        "lying-down": "Reclining · explicit idle",
        asleep: "Resting · explicit idle, symbolic sleep",
        "stepping-away": "Leaving seat",
        "giving-way": "Giving way",
        "aligning-chair": "Turning to chair",
        "pulling-chair": "Pulling chair",
        "rolling-in": "Moving to keyboard",
        "rolling-out": "Moving chair back",
        "pushing-chair": "Putting chair back",
        "sitting-down": "Sitting down",
        "standing-up": "Standing up",
        "putting-cup-down": "Putting cup down",
        "putting-item-down": "Stowing tablet",
      }[journey.posture];
      const action = !actorFresh
        ? "Connection stale · paused"
        : journey.blocked
          ? "Route blocked"
          : chairAction ||
            {
              entering: "Entering studio",
              "to-work": `Walking to ${journey.room === "testing" ? "test lab" : journey.room === "reviewRoom" ? "review room" : journey.room === "inputRoom" ? "input lounge" : journey.room === "relax" ? "relax lounge" : journey.room === "nap" ? "nap room" : "desk"}`,
              "to-rest": "Walking to shokudo",
              relaxing: "Relax lounge · confirmed idle",
              sleeping: "Nap room · symbolic rest",
              resting: record.presence === "stale" ? "Shokudo · signal stale" : "Shokudo · waiting",
              leaving: "Session closed · leaving",
            }[journey.phase] ||
            `Seated · ${record.activity}`;
      const marker = actorLabels.get(id);
      const presence = record.activity === "awaiting-input" ? "attention" : live ? "active" : "waiting";
      const phase = actorFresh ? journey.phase : "paused";
      if (marker.dataset.presence !== presence) marker.dataset.presence = presence;
      if (marker.dataset.phase !== phase) marker.dataset.phase = phase;
      if (marker.dataset.posture !== journey.posture) marker.dataset.posture = journey.posture;
      if (marker.dataset.room !== journey.room) marker.dataset.room = journey.room;
      const name = (record.activity === "awaiting-input" ? "! " : "") + record.name;
      if (marker.textContent !== name) marker.textContent = name;
      const title = `${action}${journey.roomFull ? " · Destination full, staying at current seat" : journey.candidateRoom ? " · Waiting for stable activity" : ""} · ${record.task}`;
      if (marker.title !== title) marker.title = title;
      const description = `${record.name} · ${action}`;
      if (marker.getAttribute("aria-label") !== description) marker.setAttribute("aria-label", description);
      animating ||= motion && (live || resting || attention);
    }
    const journeys = [...life.actors.values()];
    if (sourceFresh)
      for (const [seat, mug] of [...architecture.mugs, ...architecture.loungeMugs].entries()) {
        const guest = journeys.find((a) =>
          mug.seatId
            ? a.seatFacility?.id === mug.seatId &&
              (a.phase === "relaxing" || a.posture === "putting-cup-down") &&
              ![1, 3, 5].includes(Number(mug.seatId.split(":")[1]))
            : !a.seatFacility &&
              a.seat === seat &&
              (a.phase === "resting" || a.posture === "putting-cup-down"),
        );
        if (guest?.record.presence === "unavailable") continue;
        const target = new THREE.Vector3(mug.home.x, mug.home.y, mug.home.z);
        if (guest) {
          const object = actorMeshes.get(guest.id);
          object.updateMatrixWorld(true);
          const hand = object.userData.rig.arms[1].userData.hand.getWorldPosition(new THREE.Vector3());
          if (mug.holder !== guest.id && hand.distanceTo(target) < 0.075) mug.holder = guest.id;
          if (mug.holder === guest.id) target.copy(hand);
        } else mug.holder = null;
        mug.mesh.position.copy(target);
        animating ||= !reducedMotion.matches && mug.mesh.position.distanceTo(target) > 0.005;
      }
    // A distant display refreshes on state changes only. Keep its full
    // resolution available for close inspection, without 16 texture uploads per beat.
    const closeView = viewport.width / (2 * camera.right) > 60;
    const elapsedSignal = (Date.now() - lastStatusAt) / 1000;
    for (const [id, desk] of stationMeshes) {
      const chairOwner = journeys.find((a) => a.chairDeskId === id);
      desk.chair.position.z = (chairOwner?.chairPull || 0) * chairTravel(chairOwner?.seatWorkstation);
      const occupant = journeys.find((a) => a.workstation?.id === id && a.phase === "working");
      const p = deskPresentation(occupant, sourceFresh, elapsedSignal);
      const visualTime = reducedMotion.matches || !closeView ? 0 : elapsed + (occupant?.seat || 0) * 0.067;
      desk.display.paint(deskScreenKey(p, visualTime), (ctx) => drawDeskScreen(ctx, p, visualTime));
      desk.shade.material = material("#d2b47d", {
        emissive: "#efbd73",
        emissiveIntensity: p.lit ? 0.65 : 0.015,
      });
      desk.glow.visible = p.lit;
      desk.glow.material.opacity = 0.16;
    }
    const presence = officePresence(journeys, sourceFresh, elapsedSignal),
      now = new Date();
    presence.queued = queued;
    officeBoard.paint(`${JSON.stringify(presence)}:${now.getHours()}:${now.getMinutes()}`, (ctx) =>
      drawOfficeBoard(ctx, presence, now),
    );
    clockHands[0].rotation.z = (-((now.getHours() % 12) + now.getMinutes() / 60) * Math.PI) / 6;
    clockHands[1].rotation.z = (-now.getMinutes() * Math.PI) / 30;
    architecture.pendants.forEach((shade, i) => {
      const occupied =
        sourceFresh && journeys.some((a) => a.phase === "resting" && Math.floor(a.seat / 4) % 6 === i);
      shade.material = material("#c4ab74", {
        emissive: "#efd7a0",
        emissiveIntensity: occupied ? 0.4 : 0.025,
      });
    });
    if (sourceFresh)
      for (const door of architecture.roomDoors) {
        animating = stepRoomDoor(door, journeys, dt, { reducedMotion: reducedMotion.matches }) || animating;
        door.panel.position.z = door.opening * 2.15;
      }
    const opening =
      sourceFresh &&
      [...life.actors.values()].some(
        (a) => Math.hypot(a.position.x - OFFICE_DOOR.x, a.position.z - OFFICE_DOOR.z) < 2.3,
      )
        ? 1
        : 0;
    if (sourceFresh) {
      doorOpening += (opening - doorOpening) * (reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 5));
      architecture.left.position.x = 18.58 - doorOpening * 0.65;
      architecture.right.position.x = 19.42 + doorOpening * 0.65;
      animating ||= Math.abs(opening - doorOpening) > 0.005;
    }
    render();
    frameHandle = animating || transition ? requestAnimationFrame(tick) : null;
  }
  function wake() {
    if (!frameHandle && !document.hidden) {
      lastFrame = 0;
      frameHandle = requestAnimationFrame(tick);
    }
  }
  // Local time remains current even when the runtime stream is offline and the room is still.
  let clockTimer;
  function scheduleClock() {
    clockTimer = setTimeout(
      () => {
        if (!disposed) {
          wake();
          scheduleClock();
        }
      },
      60000 - (Date.now() % 60000),
    );
  }
  scheduleClock();
  reducedMotion.addEventListener("change", wake);
  renderer.domElement.addEventListener("pointerdown", pointerDown);
  renderer.domElement.addEventListener("pointermove", pointerMove);
  renderer.domElement.addEventListener("pointerup", pointerUp);
  renderer.domElement.addEventListener("pointercancel", pointerCancel);
  renderer.domElement.addEventListener("webglcontextlost", contextLost);
  document.addEventListener("visibilitychange", visible);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  return {
    select,
    selectAgent,

    setConnection(value) {
      connected = value;
      wake();
    },
    journeyLabel(id) {
      return describeJourney(life.actors.get(id));
    },
    camera(action) {
      if (action === "reset") action = "hq";
      if (CAMERA_AREAS[action]) {
        if (followId) startCameraMove();
        angle = CAMERA_AREAS[action].angle ?? 0.32;
        focus = { ...CAMERA_AREAS[action] };
        followId = null;
        zoom = 1;
        resize();
      }
      if (action === "left") angle = angle - 0.45;
      if (action === "right") angle = angle + 0.45;
      if (action === "in") zoom = Math.min(2.6, zoom + 0.25);
      if (action === "out") zoom = Math.max(0.44, zoom - 0.25);
      setCamera();
      render();
    },
    setEnabled(value) {
      enabled = value;
      if (value) resize();
    },
    update(data, zones, { receivedAt = Date.now(), snap = false } = {}) {
      queued = data.queued || 0;
      selectedSession = data.selected;
      current = buildStudioState(data, zones);
      lastStatusAt = receivedAt;
      function place(item) {
        const position = stationMeshes.get(item.id).group.position;
        if (position.x !== item.x || position.z !== item.z) background.invalidate();
        position.set(item.x, 0.11, item.z);
      }
      for (const item of current.stations) place(item);
      if (snap) {
        life.actors.clear();
        for (const [id, object] of actorMeshes) removeActor(id, object);
      }
      syncStudioLife(life, current.agents, current.stations, {
        available: data.studio_runtime?.available !== false,
        departures: data.studio_runtime?.departures || [],
      });
      if (snap) stepStudioLife(life, 0, { reducedMotion: true });
      for (const journey of life.actors.values()) {
        if (!actorMeshes.has(journey.id)) {
          const figure = actor(journey.record, journey.seat);
          figure.rotation.y = journey.heading;
          figure.position.set(journey.position.x, AGENT_RIG.seatedRoot, journey.position.z);
        }
        const work = journey.homeWorkstation;
        if (work && !stationMeshes.has(work.id))
          station({ ...work, zone: journey.record.zone, color: journey.record.color }, true);
      }
      const desired = new Set([
        ...ROOM_STATIONS.map((s) => s.id),
        ...current.stations.map((s) => s.id),
        ...[...life.actors.values()]
          .flatMap((a) => [a.homeWorkstation?.id, a.workstation?.id, a.seatWorkstation?.id])
          .filter(Boolean),
      ]);
      for (const [id, item] of stationMeshes)
        if (!desired.has(id)) {
          for (let i = pickables.length - 1; i >= 0; i--)
            if (item.group.getObjectById(pickables[i].id)) pickables.splice(i, 1);
          disposeOwnedBranch(item.group, resources);
          scene.remove(item.group);
          stationMeshes.delete(id);
          background.invalidate();
        }
      for (const journey of life.actors.values()) {
        const work = journey.workstation;
        if (work && stationMeshes.has(work.id)) place(work);
      }
      updateHighlights();
      wake();
      return current;
    },
    dispose() {
      disposed = true;
      clearTimeout(clockTimer);
      cancelAnimationFrame(frameHandle);
      reducedMotion.removeEventListener("change", wake);
      actorLabels.forEach((marker) => marker.remove());
      observer.disconnect();
      document.removeEventListener("visibilitychange", visible);
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointermove", pointerMove);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      renderer.domElement.removeEventListener("pointercancel", pointerCancel);
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      resources.forEach((resource) => resource.dispose());
      materials.forEach((mat) => mat.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
