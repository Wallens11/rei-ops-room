import test from "node:test";
import assert from "node:assert/strict";
import { createStudioLife, syncStudioLife, stepStudioLife, stepRoomDoor } from "../public/studio-life.js";
import { buildStudioState } from "../public/studio-state.js";
const desks = buildStudioState().stations;
const record = (activity = "coding") => ({
  id: "a",
  zone: "frontend",
  activity,
  presence: activity === "awaiting-input" ? "waiting" : "active",
  pose: activity === "waiting" ? "rest" : activity === "reviewing" ? "read" : "type",
});
const advance = (life, seconds = 70, options = {}) => {
  for (let i = 0; i < seconds * 20; i++) stepStudioLife(life, 0.05, options);
};
const start = () => {
  const l = createStudioLife();
  syncStudioLife(l, [record()], desks);
  advance(l);
  return l;
};
test("review waits for stable activity while inspector record changes immediately", () => {
  const l = start(),
    a = l.actors.get("a");
  syncStudioLife(l, [record("reviewing")], desks);
  assert.equal(a.record.activity, "reviewing");
  assert.equal(a.room, "office");
  advance(l, 4);
  assert.equal(a.room, "office");
  syncStudioLife(l, [record()], desks);
  advance(l, 10);
  assert.equal(a.room, "office");
  syncStudioLife(l, [record("reviewing")], desks);
  advance(l);
  assert.equal(a.room, "reviewRoom");
  assert.equal(a.phase, "working");
  assert.equal(a.posture, "seated");
});
test("explicit input uses its own room and a blocker alone does not", () => {
  const l = start(),
    a = l.actors.get("a");
  syncStudioLife(l, [record("blocked")], desks);
  advance(l, 10);
  assert.equal(a.room, "office");
  syncStudioLife(l, [record("awaiting-input")], desks);
  advance(l);
  assert.equal(a.room, "inputRoom");
  assert.equal(a.phase, "working");
  syncStudioLife(l, [record("waiting")], desks);
  advance(l);
  assert.equal(a.room, "canteen");
  assert.equal(a.phase, "resting");
});
test("a stable status change during transit reroutes the same person without teleporting", () => {
  const l = start(),
    a = l.actors.get("a");
  syncStudioLife(l, [record("reviewing")], desks);
  advance(l, 12);
  const before = { ...a.position };
  syncStudioLife(l, [record("awaiting-input")], desks);
  assert.deepEqual(a.position, before);
  let prev = { ...a.position };
  for (let i = 0; i < 1800; i++) {
    stepStudioLife(l, 0.05);
    assert.ok(Math.hypot(a.position.x - prev.x, a.position.z - prev.z) < 0.15);
    prev = { ...a.position };
  }
  assert.equal(l.actors.get("a"), a);
  assert.equal(a.room, "inputRoom");
  assert.equal(a.phase, "working");
});
test("disconnect freezes pending room delay, chair and position, reduced motion respects the delay", () => {
  const l = start(),
    a = l.actors.get("a");
  syncStudioLife(l, [record("reviewing")], desks);
  advance(l, 4);
  const before = JSON.stringify(a);
  advance(l, 50, { connected: false });
  assert.equal(JSON.stringify(a), before);
  advance(l, 2, { reducedMotion: true });
  assert.equal(a.room, "office");
  advance(l, 3, { reducedMotion: true });
  assert.equal(a.room, "reviewRoom");
  assert.equal(a.phase, "working");
});
test("room journeys cross partition walls only at door openings and avoid furniture", () => {
  const l = start(),
    a = l.actors.get("a");
  syncStudioLife(l, [record("reviewing")], desks);
  let prev = { ...a.position },
    crossings = 0;
  for (let i = 0; i < 1800; i++) {
    stepStudioLife(l, 0.05);
    for (const [x, z] of [
      [-12, 6.3],
      [-16, -3],
    ])
      if ((prev.x - x) * (a.position.x - x) < 0) {
        assert.ok(Math.abs(a.position.z - z) < 1.1);
        crossings++;
      }
    if (a.posture === "walking")
      for (const o of l.obstacles)
        assert.ok(
          !(
            Math.abs(a.position.x - o.x) < (o.width || 2.22) / 2 &&
            Math.abs(a.position.z - o.z) < (o.depth || 1.13) / 2
          ),
          o.id,
        );
    prev = { ...a.position };
  }
  assert.equal(crossings, 2);
  assert.equal(a.room, "reviewRoom");
  assert.equal(a.phase, "working");
});
test("a full review room keeps overflow at its own desk and never shares occupied chairs", () => {
  const l = createStudioLife(),
    records = Array.from({ length: 13 }, (_, i) => ({ ...record("reviewing"), id: String(i) }));
  syncStudioLife(l, records, desks);
  advance(l, 100);
  const people = [...l.actors.values()],
    review = people.filter((a) => a.room === "reviewRoom");
  assert.equal(review.length, 12);
  assert.equal(new Set(review.map((a) => a.workstation.id)).size, 12);
  assert.ok(people.every((a) => a.phase === "working"));
  assert.equal(people.find((a) => a.room === "office").roomFull, true);
  // Leave one seat, retain its chair through departure, then allow the waiting task to enter.
  syncStudioLife(
    l,
    records.filter((a) => a.id !== "0"),
    desks,
  );
  advance(l, 100);
  assert.equal(l.actors.size, 12);
  assert.ok([...l.actors.values()].every((a) => a.room === "reviewRoom" && a.phase === "working"));
});
test("both rooms can receive and release every seat without blocked routes", () => {
  for (const activity of ["reviewing", "awaiting-input"]) {
    const l = createStudioLife(),
      records = Array.from({ length: 12 }, (_, i) => ({ ...record(activity), id: String(i) }));
    syncStudioLife(l, records, desks);
    advance(l, 100);
    assert.ok([...l.actors.values()].every((a) => a.phase === "working" && !a.blocked));
    syncStudioLife(
      l,
      records.map((a) => ({ ...a, activity: "coding", presence: "active", pose: "type" })),
      desks,
    );
    advance(l, 100);
    assert.ok(
      [...l.actors.values()].every((a) => a.room === "office" && a.phase === "working" && !a.blocked),
    );
  }
});
test("chair departure in the review room survives a mid-chair status reversal", () => {
  const l = createStudioLife();
  syncStudioLife(l, [record("reviewing")], desks);
  advance(l);
  const a = l.actors.get("a"),
    poses = new Set();
  syncStudioLife(l, [record("awaiting-input")], desks);
  advance(l, 8.7);
  assert.equal(a.departureStage, "roll-out");
  syncStudioLife(l, [record("reviewing")], desks);
  for (let i = 0; i < 1800; i++) {
    stepStudioLife(l, 0.05);
    poses.add(a.posture);
  }
  assert.equal(a.room, "reviewRoom");
  assert.equal(a.phase, "working");
  assert.equal(a.chairPull, 0);
  assert.ok(poses.has("standing-up"));
  assert.ok(poses.has("pushing-chair"));
});
test("polling an unchanged physical layout preserves an in-progress chair sequence", () => {
  const l = createStudioLife(),
    aRecord = { ...record(), id: "a" },
    bRecord = { ...record(), id: "b" };
  syncStudioLife(l, [aRecord, bRecord], desks);
  const a = l.actors.get("a");
  // Seek the actual chair phase instead of assuming a walking speed or route duration.
  for (let i = 0; i < 2400 && a.posture !== "pulling-chair"; i++) stepStudioLife(l, 0.05);
  assert.equal(a.posture, "pulling-chair");
  const before = { arrival: a.arrival, phase: a.phase, departureStage: a.departureStage };
  const records = [aRecord, bRecord];
  syncStudioLife(l, records, desks);
  assert.deepEqual({ arrival: a.arrival, phase: a.phase, departureStage: a.departureStage }, before);
});

test("reduced motion leaves a room chair without retaining a stale route-blocked flag", () => {
  const l = createStudioLife();
  syncStudioLife(l, [record("reviewing")], desks);
  advance(l, 1, { reducedMotion: true });
  syncStudioLife(l, [record("waiting")], desks);
  advance(l, 9, { reducedMotion: true });
  const a = l.actors.get("a");
  assert.equal(a.room, "canteen");
  assert.equal(a.phase, "resting");
  assert.equal(a.blocked, false);
});

test("room doors clear the path before arrival, pause offline, and close only after departure", () => {
  const door = { x: -16, z: -3, opening: 0 },
    actor = { position: { x: -12.1, z: -3 } };
  for (let i = 0; i < 20; i++) {
    actor.position.x -= 0.11;
    stepRoomDoor(door, [actor], 0.05);
  }
  assert.ok(actor.position.x > door.x);
  assert.ok(door.opening > 0.99);
  const before = door.opening;
  stepRoomDoor(door, [], 10, { connected: false });
  assert.equal(door.opening, before);
  stepRoomDoor(door, [actor], 0.05, { reducedMotion: true });
  assert.equal(door.opening, 1);
  for (let i = 0; i < 40; i++) stepRoomDoor(door, [], 0.05);
  assert.ok(door.opening < 0.001);
});
test("lobby crossings use the hall doorway in both directions, including arrivals from shokudo", async () => {
  const { routeThroughRoom } = await import("../public/studio-life.js");
  const { ROOM_DOORS, ROOM_WALLS, FIXED_FURNITURE, DINING_TABLES } =
    await import("../public/studio-layout.js");
  const door = ROOM_DOORS.find((d) => d.id === "hall-lobby");
  assert.ok(door, "the lobby has an actual shared doorway");
  for (const [start, end] of [
    [
      { x: 19, z: 12 },
      { x: 0, z: 5 },
    ],
    [
      { x: 0, z: 5 },
      { x: 19, z: 12 },
    ],
    [
      { x: 18, z: 7 },
      { x: 18, z: 12 },
    ],
  ]) {
    const path = [
      start,
      ...routeThroughRoom(start, end, [...desks, ...ROOM_WALLS, ...FIXED_FURNITURE, ...DINING_TABLES]),
    ];
    assert.deepEqual(path.at(-1), end);
    let crossings = 0;
    for (let i = 1; i < path.length; i++)
      if ((path[i - 1].z < 8 && path[i].z >= 8) || (path[i - 1].z > 8 && path[i].z <= 8)) {
        const t = (8 - path[i - 1].z) / (path[i].z - path[i - 1].z),
          x = path[i - 1].x + t * (path[i].x - path[i - 1].x);
        assert.ok(Math.abs(x - door.x) < 0.95, `crossing x=${x} must stay inside door`);
        crossings++;
      }
    assert.equal(crossings, 1);
  }
});
test("committing an existing room seat does not change the physical obstacle key", () => {
  const l = start(),
    before = l.obstacleKey;
  const records = [record("reviewing")];
  syncStudioLife(l, records, desks);
  advance(l, 9);
  syncStudioLife(l, records, desks);
  assert.equal(l.actors.get("a").room, "reviewRoom");
  assert.equal(l.obstacleKey, before);
});
test("checks have reserved seats while brief file reads stay at the desk", () => {
  const l = start(),
    a = l.actors.get("a");
  syncStudioLife(l, [record("reading")], desks);
  advance(l, 10);
  assert.equal(a.room, "office");
  syncStudioLife(l, [record("testing")], desks);
  advance(l);
  assert.equal(a.room, "testing");
  assert.equal(a.phase, "working");
  const pos = { ...a.position };
  syncStudioLife(l, [{ ...record("testing"), presence: "stale" }], desks);
  advance(l, 20);
  assert.deepEqual(a.position, pos);
});
