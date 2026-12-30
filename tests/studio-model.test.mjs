import test from "node:test";
import assert from "node:assert/strict";
import { sessions, category, taskFor, snapshotGate } from "../public/studio-model.js";
const a = { id: "a", runtime: "codex", task: "API", last_signal_at: 41, presence: "active" };
const b = { ...a, id: "b", activity: "awaiting-input" };
const snapshot = (...agents) => ({ studio_runtime: { agents, generated_at: 42 } });
test("roles never become people and concurrent jobs with equal text stay distinct", () => {
  assert.deepEqual(sessions({ agents: [a, b] }), []);
  assert.deepEqual(sessions(snapshot(a, a, b)).map(category), ["active", "attention"]);
});
test("late SSE, duplicate events, expired and unavailable sources", () => {
  const gate = snapshotGate(),
    ts = (t) => ({ generatedAt: new Date(t).toISOString() });
  assert.ok(gate(ts(4)));
  assert.ok(!gate(ts(3)));
  assert.ok(!gate(ts(4)));
  assert.ok(gate(ts(5)));
  assert.equal(sessions(snapshot({ ...a, last_signal_at: 40, activity: "idle" }), [a])[0].last_signal_at, 41);
  assert.equal(category(sessions({ studio_runtime: { agents: [b], generated_at: 140 } })[0]), "stale");
  assert.equal(
    category(sessions({ studio_runtime: { sources: { codex: "unavailable" } } }, [a])[0]),
    "stale",
  );
});
test("task evidence belongs to a single assignment and attempt", () => {
  const person = { ...b, task_id: "job", attempt: 2 };
  const task = { id: "job", task: "API", retryCount: 1, result: "checked" };
  assert.equal(
    taskFor(person, [
      { ...task, id: "job2" },
      { ...task, retryCount: 0 },
    ]),
    null,
  );
  assert.equal(taskFor(person, [task]), task);
});
