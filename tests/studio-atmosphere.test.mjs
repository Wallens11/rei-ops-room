import test from "node:test";
import assert from "node:assert/strict";
import { deskPresentation, deskScreenKey, officePresence, restGesture } from "../public/studio-atmosphere.js";
const worker = (activity = "coding") => ({
  id: "one",
  phase: "working",
  record: { presence: "active", activity, age: 2, task: "Actual task" },
});
test("desk displays classify actual work without inventing results", () => {
  assert.equal(deskPresentation(worker(), true, 0).mode, "coding");
  assert.equal(deskPresentation(worker("testing"), true, 0).title, "RUNNING CHECKS");
  assert.equal(deskPresentation(worker("reading"), true, 0).mode, "reading");
  assert.equal(deskPresentation(worker("thinking"), true, 0).mode, "thinking");
  assert.equal(deskPresentation(worker("testing"), true, 0).progress, undefined);
});
test("vacant, stale and disconnected desks never remain lit as working", () => {
  assert.equal(deskPresentation(null, true, 0).lit, false);
  assert.equal(deskPresentation(worker(), false, 0).mode, "paused");
  assert.equal(deskPresentation(worker(), true, 100).lit, false);
  assert.equal(deskPresentation({ ...worker(), phase: "resting" }, true, 0).lit, false);
});
test("office board distinguishes seated work, walking and resting from departures", () => {
  const actors = [
    worker(),
    { ...worker(), id: "two", phase: "to-work" },
    { ...worker(), id: "three", phase: "resting" },
    { ...worker(), id: "four", phase: "leaving" },
  ];
  assert.deepEqual(officePresence(actors, true), { available: true, working: 1, moving: 1, resting: 1 });
  assert.deepEqual(officePresence(actors, false), { available: false, working: 0, moving: 0, resting: 0 });
});
test("rest gestures vary by identity and stay neutral for paused or reduced motion", () => {
  assert.deepEqual(restGesture("one", 5, { reducedMotion: true }), { sip: 0, stretch: 0, look: 0 });
  assert.deepEqual(restGesture("one", 5, { connected: false }), { sip: 0, stretch: 0, look: 0 });
  const sequence = (id) => Array.from({ length: 40 }, (_, t) => restGesture(id, t));
  assert.notDeepEqual(sequence("one"), sequence("two"));
  for (const g of sequence("one"))
    assert.ok(g.sip >= 0 && g.sip <= 1 && g.stretch >= 0 && g.stretch <= 1 && Math.abs(g.look) <= 1);
  assert.ok(sequence("one").some((g) => g.sip > 0));
  assert.ok(sequence("one").some((g) => g.stretch > 0));
});
test("stationary screens refresh activity titles even when the visual mode stays the same", () => {
  for (const [before, after] of [
    ["coding", "debugging"],
    ["reading", "reviewing"],
  ]) {
    const a = deskPresentation(worker(before), true),
      b = deskPresentation(worker(after), true);
    assert.equal(a.mode, b.mode);
    assert.notEqual(deskScreenKey(a, 0), deskScreenKey(b, 0));
  }
  assert.equal(
    deskScreenKey(deskPresentation(null, true), 0),
    deskScreenKey(deskPresentation(null, true), 10),
  );
  assert.equal(officePresence([worker()], true, 100).working, 0);
});
