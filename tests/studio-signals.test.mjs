import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { observeSession, readStudioRuntime, workerSignals } from "../tools/studio-signals.mjs";
const now = Math.floor(Date.now() / 1000);
const time = (delta = 0) => new Date((now + delta) * 1000).toISOString();
const codex = (type, data = {}, delta = 0) => ({
  timestamp: time(delta),
  type: "response_item",
  payload: { type, ...data },
});
const claude = (type, message) => ({ type, timestamp: time(), sessionId: "c", cwd: "/work/app", message });
const read = (events, runtime = "codex") =>
  observeSession({ runtime, events, id: "private", repo: "app", now });

test("only typed events create movement and no transcript fields escape", () => {
  const result = read([
    codex("message", { role: "user", content: "secret npm test" }),
    codex("custom_tool_call", { name: "exec", input: "secret" }),
  ]);
  assert.equal(result.activity, "working");
  assert.doesNotMatch(JSON.stringify(result), /secret|private|npm test/);
  assert.equal(
    read([codex("function_call", { name: "exec_command", arguments: '{"cmd":"npm test"}' })]).activity,
    "testing",
  );
  assert.equal(read([codex("function_call", { name: "request_user_input" })]).activity, "awaiting-input");
  assert.equal(read([codex("message", { role: "user" })]), null);
  assert.equal(read([codex("reasoning", {}, -110)]).presence, "stale");
  assert.equal(read([codex("reasoning", {}, -1000)]), null);
});
test("turn end never marks work delivered, reordered signals do not erase a new turn", () => {
  const ended = { timestamp: time(-1), type: "event_msg", payload: { type: "task_complete" } };
  assert.equal(read([ended]).activity, "idle");
  assert.equal(read([codex("custom_tool_call", { name: "apply_patch" }), ended]).activity, "coding");
});
test("Claude tool use, end_turn and an error result are independent from message text", () => {
  const call = (name) =>
    claude("assistant", { content: [{ type: "tool_use", name, input: { command: "npm test" } }] });
  assert.equal(read([call("Bash")], "claude-code").activity, "testing");
  assert.equal(read([call("AskUserQuestion")], "claude-code").activity, "awaiting-input");
  assert.equal(read([call("Edit")], "claude-code").activity, "coding");
  assert.equal(read([claude("assistant", { stop_reason: "end_turn" })], "claude-code").activity, "idle");
  assert.equal(
    read([claude("user", { content: [{ type: "tool_result", is_error: true }] })], "claude-code").activity,
    "failed",
  );
});
test("worker attribution requires a matching claimed task, runtime and verified process", () => {
  const task = { id: "a", task: "secret", status: "in_progress", startedAt: time(), retryCount: 0 };
  const worker = { workerId: "w", currentTaskId: "a", currentRuntimeId: "codex", pid: 10, updatedAt: time() };
  const readWorkers = (tasks, alive = true) => workerSignals(tasks, [worker], now, "app", () => alive);
  assert.equal(readWorkers([task], false).length, 0);
  assert.equal(readWorkers([{ ...task, status: "queued" }]).length, 0);
  assert.equal(readWorkers([{ ...task, id: "b" }]).length, 0);
  assert.equal(readWorkers([{ ...task, startedAt: time(5) }]).length, 0);
  const [agent] = readWorkers([task, { ...task, id: "b" }]);
  assert.equal(agent.task_id, "a");
  assert.doesNotMatch(JSON.stringify(agent), /secret/);
});
test("scoped snapshots accept distinct sessions, skip links, outside roots and malformed tails", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "studio-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sessions = path.join(dir, "sessions"),
    projects = path.join(dir, "projects", "app");
  await mkdir(sessions);
  await mkdir(projects, { recursive: true });
  const rows = [];
  for (const id of ["one", "two", "outside", "link", "guardian"]) {
    const rollout_path = path.join(sessions, id + ".jsonl");
    rows.push({
      id,
      source: id === "guardian" ? JSON.stringify({ subagent: { other: "guardian" } }) : "vscode",
      rollout_path,
      cwd: id === "outside" ? "/work2/app" : "/work/app",
    });
    if (id === "link") await symlink(rows[0].rollout_path, rollout_path);
    else await writeFile(rollout_path, JSON.stringify(codex("reasoning")) + "\n{unfinished");
  }
  await writeFile(
    path.join(projects, "c.jsonl"),
    JSON.stringify(claude("assistant", { stop_reason: "end_turn" })) + "\n",
  );
  const data = await readStudioRuntime({
    codexHome: dir,
    claudeHome: dir,
    workspaceRoot: "/work",
    threads: async () => rows,
    now: Math.min(now, Date.now() / 1000),
  });
  assert.equal(new Set(data.agents.map((a) => a.id)).size, 3);
  assert.equal(data.agents.length, 3);
  assert.doesNotMatch(JSON.stringify(data), /rollout_path|work\/app/);
});
test("only runtime start events can link a worker to a log and its result", async () => {
  const { sessionStart, sessionKey } = await import("../tools/studio-signals.mjs");
  const id = "12345678-1234-1234-1234-123456789123";
  assert.equal(sessionStart("codex", { type: "thread.started", thread_id: id }), sessionKey("codex", id));
  assert.equal(
    sessionStart("claude-code", { type: "system", subtype: "init", session_id: id }),
    sessionKey("claude-code", id),
  );
  assert.equal(sessionStart("codex", { type: "message", thread_id: id }), null);
  assert.equal(sessionStart("claude-code", { type: "user", session_id: id }), null);
});
test("matching worker and session collapse to one identity, result and approval stay tied to source", async (t) => {
  const { sessionKey } = await import("../tools/studio-signals.mjs");
  const dir = await mkdtemp(path.join(tmpdir(), "studio-linked-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const folder = path.join(dir, "projects", "app");
  await mkdir(folder, { recursive: true });
  await writeFile(
    path.join(folder, "c.jsonl"),
    JSON.stringify(claude("assistant", { stop_reason: "end_turn" })),
  );
  const opts = { now, workspaceRoot: "/work", threads: async () => [], codexHome: dir, claudeHome: dir };
  const key = sessionKey("claude-code", "c");
  const task = { id: "direct", status: "in_progress", startedAt: time(-10), runtimeId: "claude-code" };
  const worker = {
    workerId: "unit",
    pid: process.pid,
    currentTaskId: "direct",
    currentRuntimeId: "claude-code",
    sessionKey: key,
    updatedAt: time(),
  };
  const { agents } = await readStudioRuntime({ ...opts, tasks: [task], workers: [worker] });
  assert.equal(agents.length, 1);
  assert.equal(agents[0].task_id, task.id);
  assert.equal(agents[0].activity, "idle");
  const finished = await readStudioRuntime({
    ...opts,
    tasks: [{ ...task, sessionKey: key, status: "done", finishedAt: time() }],
  });
  assert.equal(finished.agents[0].task_id, task.id);
  const lastResult = {
    sessionKey: key,
    repo: "qa/app",
    runtimeId: "claude-code",
    target: { number: 42 },
    status: "review_needed",
    finishedAt: time(),
  };
  const review = await readStudioRuntime({ ...opts, lastResult });
  assert.equal(review.agents[0].issue_number, 42);
  assert.equal(review.agents[0].activity, "awaiting-input");
  const old = await readStudioRuntime({ ...opts, lastResult: { ...lastResult, finishedAt: time(-55) } });
  assert.equal(old.agents[0].issue_number, undefined);
});
