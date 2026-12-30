import test from "node:test";
import assert from "node:assert/strict";

const load = () => import("../public/studio-state.js");

test("planning highlights the current scene location rather than the next assigned desk", async () => {
  const { buildStudioState } = await load();
  const result = buildStudioState({
    room: { focus_zone: "review", phase: "planning" },
    scene: { active_zone: { id: "lab" }, focus_reason: "Planning at the lead table." },
  });
  assert.equal(result.stations.find((s) => s.id === "lab").focused, true);
  assert.equal(result.stations.find((s) => s.id === "review").focused, false);
});

test("studio preserves unknown occupancy and never invents active agents from focus", async () => {
  const { buildStudioState } = await load();
  const result = buildStudioState({ room: { focus_zone: "backend", status: "busy" }, agents: [] });
  assert.equal(result.stations.find((s) => s.id === "backend").focused, true);
  assert.equal(result.stations.find((s) => s.id === "backend").occupancy, null);
  assert.deepEqual(result.agents, []);
});

test("studio uses observed occupancy and only records with valid agent zones", async () => {
  const { buildStudioState } = await load();
  const result = buildStudioState({
    scene: { desk_occupancy: [{ zone_id: "review", count: 2, state: "active" }] },
    agents: [
      { id: "a", display_name: "<b>Rei</b>", assigned_zone: "review", activity: "reviewing" },
      { id: "b", assigned_zone: "unknown" },
    ],
  });
  assert.equal(result.stations.find((s) => s.id === "review").occupancy, 2);
  assert.equal(result.agents.length, 1);
  assert.equal(result.agents[0].name, "<b>Rei</b>");
  assert.equal(result.agents[0].zone, "review");
});

test("studio geometry remains finite with malformed or out-of-room coordinates", async () => {
  const { studioPosition } = await load();
  assert.deepEqual(studioPosition({ x: 322, y: 216 }), { x: 0, z: 0 });
  for (const point of [{ x: NaN, y: Infinity }, { x: 999999, y: -99999 }, {}]) {
    const result = studioPosition(point);
    assert.ok(Number.isFinite(result.x) && Math.abs(result.x) <= 4.6);
    assert.ok(Number.isFinite(result.z) && Math.abs(result.z) <= 2.7);
  }
});

test("moving agents retain identity and runtime task details in the studio", async () => {
  const { buildStudioState } = await load();
  const result = buildStudioState({
    agents: [
      {
        id: "thread:a",
        display_name: "Codex",
        assigned_zone: "between_zones",
        home_zone: "backend",
        activity: "moving",
        task: "Fix users API",
        repo: "my-app",
        presence: "active",
      },
    ],
  });
  assert.equal(result.agents.length, 1);
  assert.equal(result.agents[0].task, "Fix users API");
  assert.equal(result.agents[0].zone, "backend");
});

test("working characters type, testers inspect, and stale characters stop working", async () => {
  const { buildStudioState } = await load();
  const result = buildStudioState({
    agents: [
      { id: "a", assigned_zone: "backend", activity: "coding", presence: "active" },
      { id: "b", assigned_zone: "review", activity: "testing", presence: "active" },
      { id: "c", assigned_zone: "frontend", activity: "coding", presence: "stale" },
    ],
  });
  assert.equal(result.agents[0].pose, "type");
  assert.equal(result.agents[1].pose, "inspect");
  assert.equal(result.agents[2].pose, "rest");
});
