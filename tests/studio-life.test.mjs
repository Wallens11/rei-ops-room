import test from "node:test";
import assert from "node:assert/strict";
import {
  createStudioLife,
  syncStudioLife,
  stepStudioLife,
  ENTRANCE,
  routeThroughRoom,
} from "../public/studio-life.js";
const stations = [
  { id: "frontend", x: -3.5, z: -2 },
  { id: "review", x: -3.5, z: 1 },
  { id: "lab", x: 0, z: 0 },
];
const person = (id = "a", presence = "active") => ({
  id,
  name: id,
  zone: "frontend",
  presence,
  pose: presence === "active" ? "type" : "rest",
  activity: presence === "active" ? "coding" : "waiting",
});
function settle(life) {
  for (let i = 0; i < 2400; i++) stepStudioLife(life, 1 / 60);
}
test("new observed people enter through the door before reaching their work", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  const a = life.actors.get("a");
  assert.equal(a.phase, "entering");
  assert.deepEqual(a.position, ENTRANCE);
  stepStudioLife(life, 0.05);
  assert.ok(Math.hypot(a.position.x - ENTRANCE.x, a.position.z - ENTRANCE.z) > 0);
  settle(life);
  assert.equal(a.phase, "working");
});
test("waiting walks to the lounge, and renewed work returns the same person to a desk", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  const a = life.actors.get("a");
  const before = { ...a.position };
  syncStudioLife(life, [person("a", "waiting")], stations);
  assert.equal(a.phase, "working");
  assert.equal(a.candidateRoom, "canteen");
  assert.deepEqual(a.position, before);
  settle(life);
  assert.equal(a.phase, "resting");
  assert.ok(a.position.x > 6);
  syncStudioLife(life, [person()], stations);
  assert.equal(life.actors.get("a"), a);
  settle(life);
  assert.equal(a.phase, "working");
});
test("disappearing records depart through the doorway before removal", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  syncStudioLife(life, [], stations);
  assert.equal(life.actors.get("a").phase, "leaving");
  stepStudioLife(life, 0.05);
  assert.equal(life.actors.size, 1);
  settle(life);
  assert.equal(life.actors.size, 0);
});
test("source outage freezes positions and never creates departures", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  stepStudioLife(life, 0.05);
  const a = life.actors.get("a");
  const before = { ...a.position };
  syncStudioLife(life, [], stations, { available: false });
  settle(life);
  assert.equal(life.actors.size, 1);
  assert.deepEqual(a.position, before);
  syncStudioLife(life, [person()], stations);
  settle(life);
  assert.equal(a.phase, "working");
});
test("reordered polling preserves targets and a returning person cancels departure", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person(), person("b")], stations);
  settle(life);
  const a = life.actors.get("a");
  const target = { ...a.target };
  syncStudioLife(life, [person("b"), person()], stations);
  assert.deepEqual(a.target, target);
  syncStudioLife(life, [person("b")], stations);
  stepStudioLife(life, 0.05);
  syncStudioLife(life, [person(), person("b")], stations);
  assert.equal(life.actors.get("a"), a);
  settle(life);
  assert.equal(a.phase, "working");
});
test("route goes around furniture instead of passing through a desk", () => {
  const obstacle = { id: "lab", x: 0, z: 0 };
  const route = routeThroughRoom({ x: 0, z: 3.5 }, { x: 0, z: -2 }, [obstacle]);
  assert.ok(route.length > 2);
  for (const p of route) assert.ok(Math.abs(p.x) > 1.11 || Math.abs(p.z) > 0.565);
  assert.deepEqual(route.at(-1), { x: 0, z: -2 });
});
test("reduced motion reaches clear states without playing a walk cycle", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  stepStudioLife(life, 0.05, { reducedMotion: true });
  assert.equal(life.actors.get("a").phase, "working");
  syncStudioLife(life, [person("a", "waiting")], stations);
  for (let i = 0; i < 170; i++) stepStudioLife(life, 0.05, { reducedMotion: true });
  assert.equal(life.actors.get("a").phase, "resting");
});
test("24 tasks assigned to one zone get reachable overflow work positions", async () => {
  const { buildStudioState } = await import("../public/studio-state.js");
  const desks = buildStudioState().stations;
  for (const zone of ["review", "database"]) {
    const life = createStudioLife();
    syncStudioLife(
      life,
      Array.from({ length: 24 }, (_, i) => ({ ...person(String(i)), zone })),
      desks,
    );
    for (let i = 0; i < 7200; i++) stepStudioLife(life, 1 / 60);
    assert.equal([...life.actors.values()].filter((a) => a.phase === "working").length, 24);
  }
});
test("departures reroute if the layout changes during the walk", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  syncStudioLife(life, [], stations);
  const a = life.actors.get("a");
  a.path = [];
  a.blocked = true;
  syncStudioLife(
    life,
    [],
    stations.map((s) => ({ ...s, x: s.x + 0.2 })),
  );
  assert.equal(a.blocked, false);
  assert.ok(a.path.length > 0);
  settle(life);
  assert.equal(life.actors.size, 0);
});
test("simultaneous arrivals are staggered at the doorway", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person(), person("b")], stations);
  stepStudioLife(life, 0.05);
  assert.notDeepEqual(life.actors.get("a").position, ENTRANCE);
  assert.deepEqual(life.actors.get("b").position, ENTRANCE);
  settle(life);
  assert.equal(life.actors.get("b").phase, "working");
});
test("returning departure reallocates a seat reused by a new arrival", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  const a = life.actors.get("a");
  syncStudioLife(life, [person("b")], stations);
  syncStudioLife(life, [person(), person("b")], stations);
  const b = life.actors.get("b");
  assert.equal(life.actors.get("a"), a);
  assert.notEqual(a.seat, b.seat);
  assert.notDeepEqual(a.target, b.target);
  settle(life);
  assert.equal(a.phase, "working");
  assert.equal(b.phase, "working");
});
test("work arrival is anchored to a real chair instead of nearby floor", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  const a = life.actors.get("a");
  assert.deepEqual(a.position, { x: stations[0].x, z: stations[0].z + 0.91 });
  assert.equal(a.posture, "seated");
});
test("every concurrent worker receives a distinct furnished workstation", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person(), person("b"), person("c")], stations);
  settle(life);
  const desks = [...life.actors.values()].map((a) => a.workstation);
  assert.ok(desks.every(Boolean));
  assert.equal(new Set(desks.map((d) => `${d.x}:${d.z}`)).size, 3);
  for (const a of life.actors.values())
    assert.deepEqual(a.position, { x: a.workstation.x, z: a.workstation.z + 0.91 });
});
test("departures continue beyond the lobby door to a covered exit", () => {
  assert.ok(ENTRANCE.z > 15);
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  syncStudioLife(life, [], stations);
  const a = life.actors.get("a");
  let crossedDoor = false;
  for (let i = 0; i < 2400 && life.actors.has("a"); i++) {
    stepStudioLife(life, 1 / 60);
    if (a.position.z > 13) {
      crossedDoor = true;
      assert.ok(a.position.z <= ENTRANCE.z);
    }
  }
  assert.equal(crossedDoor, true);
  assert.equal(life.actors.size, 0);
});
test("lobby journeys avoid the reception counter", async () => {
  const { buildStudioState } = await import("../public/studio-state.js");
  const life = createStudioLife();
  syncStudioLife(life, [{ ...person(), zone: "backend" }], buildStudioState().stations);
  const route = [life.actors.get("a").position, ...life.actors.get("a").path];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i];
    for (let n = 0; n <= 100; n++) {
      const x = a.x + ((b.x - a.x) * n) / 100,
        z = a.z + ((b.z - a.z) * n) / 100;
      assert.ok(!(x > 5.9 && x < 10.1 && z > 8.4 && z < 9.6));
    }
  }
});
test("departing canonical workstation follows an edited desk anchor", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  syncStudioLife(life, [], stations);
  const updated = stations.map((s) => ({ ...s, x: s.x + 0.5 }));
  syncStudioLife(life, [], updated);
  assert.equal(life.actors.get("a").workstation.x, updated[0].x);
});
test("seated rig aligns hips to chair, hands to keyboard and feet to floor", async () => {
  const { AGENT_RIG: r } = await import("../public/studio-layout.js");
  assert.ok(r, "physical rig contract is defined");
  const hip = r.seatedRoot + r.scale * r.hip;
  assert.ok(Math.abs(hip - (0.11 + 0.54 + 0.06)) < 0.02);
  const seatedFoot = r.seatedRoot + r.scale * (r.hip - r.shin - r.foot / 2);
  const standingFoot = r.standingRoot + r.scale * (r.hip - r.thigh - r.shin - r.foot / 2);
  assert.ok(seatedFoot >= 0.05 && seatedFoot <= 0.15);
  assert.ok(standingFoot >= 0.05 && standingFoot <= 0.15);
  const hands = r.seatedRoot + r.scale * (r.shoulder - r.arm * Math.cos(r.typingAngle));
  assert.ok(Math.abs(hands - (0.11 + 1.023)) < 0.03);
  assert.ok(r.standingRoot - r.seatedRoot > 0.25);
});
test("work arrival pulls the chair, sits, then rolls to the keyboard", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  const a = life.actors.get("a"),
    poses = new Set();
  for (let i = 0; i < 2400; i++) {
    stepStudioLife(life, 1 / 60);
    poses.add(a.posture);
  }
  for (const pose of ["aligning-chair", "pulling-chair", "sitting-down", "rolling-in", "seated"])
    assert.ok(poses.has(pose), pose);
  assert.equal(a.chairPull, 0);
  assert.equal(a.position.z, stations[0].z + 0.91);
});
test("departure moves the chair before standing and puts it back before walking", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  const a = life.actors.get("a");
  syncStudioLife(life, [person("a", "waiting")], stations);
  const poses = new Set();
  let stood = false;
  for (let i = 0; i < 2400; i++) {
    stepStudioLife(life, 1 / 60);
    poses.add(a.posture);
    if (a.posture === "standing-up") stood = true;
    if (a.posture === "walking") assert.ok(stood);
  }
  for (const pose of ["rolling-out", "standing-up", "pushing-chair", "walking", "seated"])
    assert.ok(poses.has(pose), pose);
  assert.equal(a.chairPull, 0);
  assert.equal(a.phase, "resting");
});
test("status reversal during chair transition preserves identity and settles correctly", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person()], stations);
  settle(life);
  const a = life.actors.get("a");
  syncStudioLife(life, [person("a", "waiting")], stations);
  for (let i = 0; i < 520; i++) stepStudioLife(life, 1 / 60);
  syncStudioLife(life, [person()], stations);
  settle(life);
  assert.equal(life.actors.get("a"), a);
  assert.equal(a.phase, "working");
  assert.equal(a.chairPull, 0);
  assert.equal(a.posture, "seated");
});
test("changing zones keeps an occupied overflow chair until its departure sequence ends", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person(), person("b"), { ...person("c"), zone: "review" }], stations);
  settle(life);
  const a = life.actors.get("b"),
    old = { ...a.workstation };
  syncStudioLife(
    life,
    [person(), { ...person("b"), zone: "review" }, { ...person("c"), zone: "review" }],
    stations,
  );
  assert.notEqual(a.workstation.id, old.id);
  assert.equal(a.seatWorkstation.id, old.id);
  for (let i = 0; i < 10; i++) stepStudioLife(life, 1 / 60);
  assert.equal(a.chairDeskId, old.id);
  settle(life);
  assert.equal(a.phase, "working");
  assert.equal(a.seatWorkstation.id, a.workstation.id);
});
test("rest departure puts down the mug before standing or walking", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person("a", "waiting")], stations);
  settle(life);
  const a = life.actors.get("a"),
    before = { ...a.position };
  syncStudioLife(life, [person()], stations);
  for (let i = 0; i < 162; i++) stepStudioLife(life, 0.05);
  assert.equal(a.posture, "putting-cup-down");
  assert.deepEqual(a.position, before);
  assert.equal(a.sitAmount, 1);
  settle(life);
  assert.equal(a.phase, "working");
});
test("runtime eviction silently removes a stale session and only explicit closure walks out", () => {
  const life = createStudioLife();
  syncStudioLife(life, [person(), person("b")], stations);
  settle(life);
  syncStudioLife(life, [], stations, { departures: ["b"] });
  assert.equal(life.actors.has("a"), false);
  assert.equal(life.actors.get("b").phase, "leaving");
});
