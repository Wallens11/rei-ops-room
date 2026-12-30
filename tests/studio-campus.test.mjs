import test from "node:test";
import assert from "node:assert/strict";
import { buildStudioState } from "../public/studio-state.js";
import { createStudioLife, syncStudioLife, stepStudioLife, routeThroughRoom } from "../public/studio-life.js";
import { CAMPUS_SEATS, facilityApproach, onOfficeFloor } from "../public/studio-layout.js";
const desks = buildStudioState().stations;
const raw = (id = "a", activity = "idle", time = 1000) => ({
  id,
  assigned_zone: "frontend",
  activity,
  presence: activity === "awaiting-input" ? "waiting" : "active",
  signal_age_seconds: 0,
  last_signal_at: time,
});
const sync = (l, records) => syncStudioLife(l, buildStudioState({ agents: records }).agents, desks);
const run = (l, seconds = 90, opts = {}) => {
  for (let i = 0; i < seconds * 20; i++) stepStudioLife(l, 0.05, opts);
};
const mature = (l) => {
  for (let t = 1000; t <= 1180; t += 15) {
    sync(l, [raw("a", "idle", t)]);
    run(l, 1, { reducedMotion: true });
  }
  run(l, 12, { reducedMotion: true });
};
test("generic waiting, stale and input never qualify as explicit idle", () => {
  for (const a of [
    raw("a", "waiting"),
    raw("a", "awaiting-input"),
    { ...raw(), presence: "stale" },
    { ...raw(), presence: "blocked" },
  ])
    assert.equal(buildStudioState({ agents: [a] }).agents[0].explicitIdle, false);
});
test("idle uses lounge, and only three minutes of advancing fresh signals admits a nap", () => {
  const l = createStudioLife();
  sync(l, [raw()]);
  run(l, 1, { reducedMotion: true });
  assert.equal(l.actors.get("a").room, "relax");
  for (let i = 0; i < 15; i++) {
    sync(l, [raw()]);
    run(l, 20);
  }
  assert.equal(l.actors.get("a").room, "relax");
  mature(l);
  assert.equal(l.actors.get("a").room, "nap");
  assert.equal(l.actors.get("a").phase, "sleeping");
});
test("active work wakes immediately even in the middle of lying down", () => {
  const l = createStudioLife();
  for (let t = 1000; t <= 1180; t += 15) sync(l, [raw("a", "idle", t)]);
  const a = l.actors.get("a");
  for (let i = 0; i < 3000 && a.posture !== "lying-down"; i++) stepStudioLife(l, 0.05);
  assert.equal(a.posture, "lying-down");
  const recline = a.recline;
  sync(l, [raw("a", "coding", 1181)]);
  assert.equal(a.record.activity, "coding");
  assert.equal(a.room, "office");
  assert.equal(a.departureStage, "wake");
  const before = { ...a.position };
  stepStudioLife(l, 0.05);
  assert.deepEqual(a.position, before);
  assert.ok(a.recline < recline);
  run(l);
  assert.equal(a.phase, "working");
});
test("outage breaks nap eligibility and freezes any current pose", () => {
  const l = createStudioLife();
  mature(l);
  const a = l.actors.get("a"),
    position = { ...a.position };
  syncStudioLife(l, [], desks, { available: false });
  run(l);
  assert.deepEqual(a.position, position);
  sync(l, [raw("a", "idle", 1195)]);
  run(l, 12, { reducedMotion: true });
  assert.equal(a.room, "relax");
});
test("four nap places are exclusive, with excess idle people remaining outside", () => {
  const l = createStudioLife();
  for (let t = 1000; t <= 1180; t += 15) {
    sync(
      l,
      Array.from({ length: 6 }, (_, i) => raw(String(i), "idle", t)),
    );
    run(l, 1, { reducedMotion: true });
  }
  run(l, 12, { reducedMotion: true });
  const sleeping = [...l.actors.values()].filter((a) => a.room === "nap");
  assert.equal(sleeping.length, 4);
  assert.equal(new Set(sleeping.map((a) => a.facilitySeat.id)).size, 4);
  assert.ok([...l.actors.values()].filter((a) => a.room !== "nap").every((a) => a.room === "relax"));
});
test("all lounge seats and nap beds are reachable with motion and return to work", () => {
  const l = createStudioLife();
  sync(
    l,
    Array.from({ length: 6 }, (_, i) => raw(String(i))),
  );
  run(l, 130);
  assert.ok([...l.actors.values()].every((a) => a.phase === "relaxing" && !a.blocked));
  for (let t = 1015; t <= 1180; t += 15)
    sync(
      l,
      Array.from({ length: 6 }, (_, i) => raw(String(i), "idle", t)),
    );
  run(l, 130);
  assert.equal([...l.actors.values()].filter((a) => a.phase === "sleeping").length, 4);
  sync(
    l,
    Array.from({ length: 6 }, (_, i) => raw(String(i), "coding", 1181)),
  );
  run(l, 150);
  assert.ok([...l.actors.values()].every((a) => a.phase === "working" && !a.blocked && !a.seatFacility));
});
test("a pending nap is cancelled by source loss before animation advances", () => {
  const l = createStudioLife();
  for (let t = 1000; t <= 1180; t += 15) sync(l, [raw("a", "idle", t)]);
  assert.equal(l.actors.get("a").candidateRoom, "nap");
  stepStudioLife(l, 0.05, { connected: false });
  run(l, 30, { reducedMotion: true });
  assert.notEqual(l.actors.get("a").room, "nap");
});
test("explicit completion qualifies, but fresh active or blocked signals do not", () => {
  const complete = buildStudioState({ agents: [{ ...raw("a", "waiting"), presence: "completed" }] })
    .agents[0];
  assert.equal(complete.explicitIdle, true);
  for (const activity of ["coding", "awaiting-input", "blocked", "moving", "gathering", "unknown"])
    assert.equal(
      buildStudioState({ agents: [{ ...raw("a", activity), presence: "completed" }] }).agents[0].explicitIdle,
      false,
    );
  for (const age of [-1, 31, undefined])
    assert.equal(
      buildStudioState({ agents: [{ ...raw(), signal_age_seconds: age }] }).agents[0].explicitIdle,
      false,
    );
});
test("a sleeper wakes even when the new destination is full", () => {
  for (const activity of ["reading", "awaiting-input"]) {
    const l = createStudioLife();
    mature(l);
    const occupants = Array.from({ length: 12 }, (_, i) => raw(`busy${i}`, activity, 1181));
    sync(l, [...occupants, raw("a", "idle", 1181)]);
    run(l, 12, { reducedMotion: true });
    const a = l.actors.get("a");
    assert.equal(a.phase, "sleeping");
    sync(l, [...occupants, raw("a", activity, 1182)]);
    assert.equal(a.departureStage, "wake");
    assert.equal(a.room, "office");
    assert.equal(a.record.activity, activity);
    stepStudioLife(l, 0.05);
    assert.ok(a.recline < 1);
    assert.notEqual(a.phase, "sleeping");
  }
});
test("gapped and backwards idle observations restart the continuous idle interval", () => {
  for (const next of [1250, 900]) {
    const l = createStudioLife();
    for (let t = 1000; t <= 1150; t += 15) sync(l, [raw("a", "idle", t)]);
    sync(l, [raw("a", "idle", next)]);
    run(l, 15, { reducedMotion: true });
    assert.equal(l.actors.get("a").idleSeconds, 0);
    assert.equal(l.actors.get("a").room, "relax");
  }
});
test("campus paths use the shared corridor and doors, avoiding every furniture footprint", () => {
  const l = createStudioLife();
  sync(l, [raw()]);
  for (const seat of CAMPUS_SEATS) {
    const end = facilityApproach(seat),
      path = [{ x: 19, z: 7.6 }, ...routeThroughRoom({ x: 19, z: 7.6 }, end, l.obstacles)];
    assert.deepEqual(path.at(-1), end);
    const crossed = new Set();
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1],
        to = path[i],
        steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.1);
      for (let n = 1; n <= steps; n++) {
        const p = { x: from.x + ((to.x - from.x) * n) / steps, z: from.z + ((to.z - from.z) * n) / steps };
        assert.ok(onOfficeFloor(p));
        for (const o of l.obstacles)
          assert.ok(
            !(Math.abs(p.x - o.x) < (o.width || 2.22) / 2 && Math.abs(p.z - o.z) < (o.depth || 1.13) / 2),
            `${seat.id}: ${o.id}`,
          );
      }
      for (const [x, z] of [
        [21, 4.5],
        [24, seat.room === "nap" ? 9 : 2],
      ])
        if (from.x < x && to.x >= x) {
          const crossing = from.z + ((to.z - from.z) * (x - from.x)) / (to.x - from.x);
          assert.ok(Math.abs(crossing - z) < 0.95);
          crossed.add(x);
        }
    }
    assert.equal(crossed.size, 2);
  }
});
test("a status change en route to the campus preserves position and returns to the right task", () => {
  const l = createStudioLife();
  sync(l, [raw()]);
  run(l, 10);
  const a = l.actors.get("a"),
    before = { ...a.position };
  assert.notEqual(a.phase, "relaxing");
  sync(l, [raw("a", "coding", 1010)]);
  assert.deepEqual(a.position, before);
  let prev = before;
  for (let i = 0; i < 2400; i++) {
    stepStudioLife(l, 0.05);
    assert.ok(Math.hypot(a.position.x - prev.x, a.position.z - prev.z) < 0.16);
    prev = { ...a.position };
  }
  assert.equal(a.room, "office");
  assert.equal(a.phase, "working");
  assert.equal(a.record.activity, "coding");
});
test("a verified removal lets a previously unavailable person leave through the exit", () => {
  const l = createStudioLife();
  sync(l, [raw("a", "coding")]);
  run(l, 1, { reducedMotion: true });
  sync(l, [{ ...raw("a", "coding"), presence: "unavailable" }]);
  const position = { ...l.actors.get("a").position };
  run(l, 2);
  assert.deepEqual(l.actors.get("a").position, position);
  sync(l, []);
  assert.ok(l.actors.has("a"));
  run(l, 90);
  assert.equal(l.actors.has("a"), false);
});
