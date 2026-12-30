import test from "node:test";
import assert from "node:assert/strict";
import { workGesture, solveArm } from "../public/studio-motion.js";
test("work gestures include quiet intervals and differ between identities", () => {
  const poses = Array.from({ length: 500 }, (_, i) => workGesture("a", i / 10, "coding"));
  assert.ok(poses.some((p) => p.typing === 0));
  assert.ok(poses.some((p) => p.typing > 0));
  assert.notDeepEqual(
    poses,
    Array.from({ length: 500 }, (_, i) => workGesture("b", i / 10, "coding")),
  );
  for (const p of poses) assert.ok(p.typing >= 0 && p.typing <= 1);
});
test("static and offline gestures never invent typing for input or blocked states", () => {
  for (const activity of ["coding", "reviewing", "thinking", "awaiting-input", "blocked"]) {
    assert.equal(workGesture("a", 4, activity, { reducedMotion: true }).typing, 0);
    assert.deepEqual(
      workGesture("a", 4, activity, { connected: false }),
      workGesture("a", 19, activity, { connected: false }),
    );
  }
  for (let t = 0; t < 50; t++) assert.equal(workGesture("a", t, "awaiting-input").typing, 0);
});
test("two-bone arms reach keyboard, tablet and chair targets without stretching", () => {
  for (const target of [
    { x: 0, y: -0.05, z: 0.39 },
    { x: -0.07, y: 0.07, z: 0.25 },
    { x: 0.06, y: -0.28, z: 0.42 },
  ]) {
    const { elbow, hand } = solveArm(target, 1),
      len = (p) => Math.hypot(p.x, p.y, p.z);
    assert.ok(Math.abs(len(elbow) - 0.28) < 1e-8);
    assert.ok(Math.abs(len({ x: hand.x - elbow.x, y: hand.y - elbow.y, z: hand.z - elbow.z }) - 0.28) < 1e-8);
    assert.ok(len({ x: hand.x - target.x, y: hand.y - target.y, z: hand.z - target.z }) < 1e-8);
  }
  const long = solveArm({ x: 0, y: 0, z: 4 }, 1);
  assert.ok(Math.hypot(long.hand.x, long.hand.y, long.hand.z) < 0.561);
});
test("arm targets remain finite at zero distance and in all quadrants", () => {
  for (const target of [
    { x: 0, y: 0, z: 0 },
    { x: 0.1, y: -0.5, z: -0.1 },
    { x: -0.2, y: 0.4, z: 0.2 },
    { x: 0.7, y: -0.8, z: -0.15 },
  ])
    for (const side of [-1, 1]) {
      const arm = solveArm(target, side);
      assert.ok([...Object.values(arm.elbow), ...Object.values(arm.hand)].every(Number.isFinite));
    }
});
