// Offline integration check. No CLI, live server, user home or credentials.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readStudioRuntime, sessionStart } from "../tools/studio-signals.mjs";
import { sessions } from "../public/studio-model.js";
import { buildStudioState } from "../public/studio-state.js";
import { roomForRecord, createStudioLife, stepStudioLife, syncStudioLife } from "../public/studio-life.js";

const id = "00112233-4455-6677-8899-aabbccddeeff";
const now = Math.floor(Date.now() / 1000);
const key = sessionStart("claude-code", { type: "system", subtype: "init", session_id: id });
function event(name) {
  return {
    timestamp: new Date(now * 1000).toISOString(),
    sessionId: id,
    cwd: "/workspace/app",
    type: "assistant",
    message: name
      ? {
          content: [
            { type: "text", text: "private demo prompt" },
            { type: "tool_use", name, input: { command: "npm test -- private-argument" } },
          ],
        }
      : { stop_reason: "end_turn" },
  };
}
async function fixture(t) {
  const home = await mkdtemp(path.join(tmpdir(), "rei-offline-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const folder = path.join(home, "projects", "-workspace-app");
  await mkdir(folder, { recursive: true });
  return async (events, clock = now) => {
    const file = path.join(folder, id + ".jsonl");
    await writeFile(file, events.map((e) => JSON.stringify(e)).join("\n") + "\n");
    const feed = await readStudioRuntime({
      claudeHome: home,
      codexHome: home,
      workspaceRoot: "/workspace",
      threads: async () => [],
      now: clock,
    });
    assert.doesNotMatch(JSON.stringify(feed), /private|\/workspace|00112233|npm test/);
    return buildStudioState({ agents: sessions({ studio_runtime: feed }), studio_runtime: feed });
  };
}

test("Claude Code local records drive the same 3D actor from editing to tests, input and rest", async (t) => {
  const read = await fixture(t);
  const life = createStudioLife();
  let walked = false;
  for (const [name, activity, room] of [
    ["Read", "reading", "office"],
    ["Edit", "coding", "office"],
    ["Bash", "testing", "testing"],
    ["AskUserQuestion", "awaiting-input", "inputRoom"],
    [null, "idle", "relax"],
  ]) {
    const { agents, stations } = await read([event(name)]);
    assert.equal(agents.length, 1);
    assert.equal(agents[0].id, key);
    assert.equal(agents[0].activity, activity);
    assert.equal(roomForRecord(agents[0]), room);
    syncStudioLife(life, agents, stations);
    for (let n = 0; n < 900; n++) {
      stepStudioLife(life, 0.05);
      if (life.actors.get(key).posture === "walking") walked = true;
    }
    assert.equal(life.actors.get(key).room, room);
    assert.equal(life.actors.get(key).blocked, false);
    assert.equal(life.actors.size, 1);
  }
  assert.equal(walked, true);
});

test("Claude Code ignores unrelated IDs, workspace changes, old sessions and pasted tools", async (t) => {
  const read = await fixture(t);
  const otherProject = { ...event("Edit"), cwd: "/workspace-other/app" };
  const user = { ...event("Bash"), type: "user" };
  assert.deepEqual((await read([otherProject, user])).agents, []);
  assert.deepEqual((await read([{ ...event("Edit"), sessionId: "wrong-id" }])).agents, []);
  assert.deepEqual((await read([event("Edit"), otherProject])).agents, []);
  assert.deepEqual((await read([event("Bash")], now + 601)).agents, []);
  assert.equal((await read([event("Bash")], now + 91)).agents[0].presence, "stale");
});
