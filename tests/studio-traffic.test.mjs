import test from "node:test";
import assert from "node:assert/strict";
import { createStudioLife, syncStudioLife, stepStudioLife } from "../public/studio-life.js";
import { buildStudioState } from "../public/studio-state.js";
const desks = buildStudioState().stations;
const records = Array.from({ length: 6 }, (_, i) => ({
  id: String(i),
  zone: i % 2 ? "backend" : "frontend",
  activity: "coding",
  presence: "active",
  pose: "type",
}));
const near = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
function run(life, seconds = 100) {
  let min = Infinity,
    yields = 0;
  for (let i = 0; i < seconds * 20; i++) {
    stepStudioLife(life, 0.05);
    const people = [...life.actors.values()].filter((a) => a.entryDelay <= 0 && a.position.z < 14.4);
    for (const [j, a] of people.entries()) {
      if (a.posture === "giving-way") yields++;
      for (const b of people.slice(j + 1)) min = Math.min(min, near(a, b));
    }
  }
  return { min, yields };
}
test("concurrent arrivals keep separation and all reach their chairs", () => {
  const l = createStudioLife();
  syncStudioLife(l, records, desks);
  const result = run(l);
  assert.ok(result.min >= 0.6, `closest distance ${result.min}`);
  assert.ok([...l.actors.values()].every((a) => a.phase === "working"));
});
test("opposing journeys give way without deadlock or fabricated blocked status", () => {
  const l = createStudioLife();
  syncStudioLife(
    l,
    records.map((a, i) => ({ ...a, activity: i % 2 ? "reading" : "waiting", pose: i % 2 ? "read" : "rest" })),
    desks,
  );
  run(l);
  syncStudioLife(
    l,
    records.map((a, i) => ({ ...a, activity: i % 2 ? "waiting" : "reading", pose: i % 2 ? "rest" : "read" })),
    desks,
  );
  const result = run(l, 150);
  assert.ok(result.min >= 0.6, `closest distance ${result.min}`);
  assert.ok(result.yields > 0);
  assert.ok([...l.actors.values()].every((a) => ["working", "resting"].includes(a.phase) && !a.blocked));
  assert.ok([...l.actors.values()].every((a) => a.record.presence === "active"));
});
test("24 arrivals drain the doorway queue without overlaps or deadlock", () => {
  const l = createStudioLife();
  syncStudioLife(
    l,
    Array.from({ length: 24 }, (_, i) => ({ ...records[0], id: String(i), zone: "review" })),
    desks,
  );
  const result = run(l, 150);
  assert.ok(result.min >= 0.6, `closest distance ${result.min}`);
  assert.ok([...l.actors.values()].every((a) => a.phase === "working"));
});
test("traffic wait freezes offline, and changed intent resumes without replacing people", () => {
  const l = createStudioLife();
  syncStudioLife(l, records, desks);
  run(l, 10);
  const people = [...l.actors.values()],
    before = people.map((a) => JSON.stringify(a));
  for (let i = 0; i < 100; i++) stepStudioLife(l, 0.05, { connected: false });
  assert.deepEqual(
    people.map((a) => JSON.stringify(a)),
    before,
  );
  syncStudioLife(
    l,
    records.map((a) => ({ ...a, activity: "awaiting-input", pose: "think" })),
    desks,
  );
  run(l, 150);
  assert.ok(people.every((a) => l.actors.get(a.id) === a && a.room === "inputRoom" && a.phase === "working"));
});
test("chair roll-in and roll-out yield before entering another person’s space", () => {
  for (const leaving of [false, true]) {
    const l = createStudioLife();
    syncStudioLife(l, records.slice(0, 2), desks);
    const [a, b] = l.actors.values();
    a.entryDelay = 0;
    b.entryDelay = 0;
    a.phase = "to-work";
    a.path = [];
    a.arrival = 2;
    a.sitAmount = 1;
    a.target = { x: 0, z: 0 };
    a.seatBase = { ...a.target };
    a.seatWorkstation = a.workstation;
    a.chairDeskId = a.workstation.id;
    a.chairPull = leaving ? 0 : 1;
    a.position = { x: 0, z: leaving ? 0 : 0.38 };
    a.departureStage = leaving ? "roll-out" : null;
    b.phase = "working";
    b.position = { x: 0, z: leaving ? 0.65 : -0.27 };
    const before = { ...a.position };
    stepStudioLife(l, 0.05);
    assert.deepEqual(a.position, before);
    assert.equal(a.chairPull, leaving ? 0 : 1);
    assert.equal(a.posture, "giving-way");
    assert.ok(near(a, b) >= 0.64);
    b.position = { x: 5, z: 5 };
    stepStudioLife(l, 0.05);
    assert.notDeepEqual(a.position, before);
  }
});
test("walkers slow near doors and retain a clear chair-alignment pause", async () => {
  const { ROOM_DOORS, OFFICE_DOOR } = await import("../public/studio-layout.js");
  const l = createStudioLife();
  syncStudioLife(l, [records[0]], desks);
  const a = l.actors.get("0");
  let nearDoor = 0,
    cruising = 0,
    alignment = 0;
  for (let i = 0; i < 2000; i++) {
    const before = { ...a.position };
    stepStudioLife(l, 0.05);
    if (
      a.posture === "walking" &&
      [...ROOM_DOORS, OFFICE_DOOR].some((d) => Math.hypot(before.x - d.x, before.z - d.z) < 1.3)
    ) {
      assert.ok(a.speed <= 1.2);
      nearDoor++;
    }
    if (a.speed > 1.8) cruising++;
    if (a.posture === "aligning-chair") alignment++;
  }
  assert.ok(nearDoor > 0 && cruising > 0);
  assert.ok(alignment >= 4);
  assert.equal(a.phase, "working");
});
