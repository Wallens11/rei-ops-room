// Local, bounded projection. Never forward prompts, tool arguments, paths or model output.
import { createHash } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

const windowSeconds = 600;
const digest = (value) => createHash("sha256").update(value).digest("hex").slice(0, 16);
export const sessionKey = (runtime, id) => digest(runtime + ":" + id);

// Only trust the CLI protocol's session-start envelope, never nested tool output.
export function sessionStart(runtime, event) {
  const id =
    runtime === "codex" && event?.type === "thread.started"
      ? event.thread_id
      : runtime === "claude-code" && event?.type === "system" && event.subtype === "init"
        ? event.session_id
        : null;
  return typeof id === "string" && /^[a-z0-9-]{8,80}$/i.test(id) ? sessionKey(runtime, id) : null;
}

function visibleThread(row) {
  if (!row.source?.startsWith("{")) return true;
  try {
    const source = JSON.parse(row.source);
    return !source.subagent || !!source.subagent.thread_spawn;
  } catch {
    return false;
  }
}

const labels = { codex: "Codex", "claude-code": "Claude Code" };
const step = {
  coding: "Editing files",
  working: "Running a tool",
  reading: "Reading project files",
  reviewing: "Inspecting changes",
  testing: "Running checks",
  thinking: "Processing turn",
  idle: "Turn ended",
  failed: "Tool reported an error",
  "awaiting-input": "Input requested",
  interrupted: "Turn interrupted",
  assigned: "Worker assigned",
};

function tool(name, command) {
  if (/^(AskUserQuestion|request_user_input|request_user_input_async)$/.test(name)) return "awaiting-input";
  if (/^(Write|Edit|MultiEdit|NotebookEdit|apply_patch)$/.test(name)) return "coding";
  if (/^(Read|Glob|Grep|list_dir|read_file)$/.test(name)) return "reading";
  if (typeof command !== "string") return "working";
  const start = command
    .trim()
    .replace(/^(?:rtk\s+)?/, "")
    .slice(0, 140);
  if (
    /^(?:npm|pnpm|yarn|bun) (?:run )?(?:test|lint|check|typecheck)\b|^(?:pytest|vitest|node --test|cargo test|go test)\b/.test(
      start,
    )
  )
    return "testing";
  if (/^git (?:diff|show)\b|^gh pr (?:view|diff)\b/.test(start)) return "reviewing";
  if (/^(?:cat|ls|head|tail|rg|grep|sed -n|git status)\b/.test(start)) return "reading";
  return "working";
}

function classify(event, runtime) {
  if (runtime === "claude-code") {
    const message = event.message;
    const blocks = Array.isArray(message?.content) ? message.content : [];
    if (event.type === "user") {
      const result = blocks.find((b) => b?.type === "tool_result");
      return result && (result.is_error ? "failed" : "thinking");
    }
    if (event.type !== "assistant") return;
    if (event.isApiErrorMessage) return "failed";
    if (message?.stop_reason === "end_turn") return "idle";
    const use = blocks.find((b) => b?.type === "tool_use");
    return use ? tool(use.name, use.input?.command) : "thinking";
  }
  const p = event.payload;
  if (!p) return;
  if (event.type === "event_msg") {
    if (p.type === "exec_command_end")
      return p.exit_code === 0 ? "thinking" : p.exit_code != null ? "failed" : null;
    return {
      task_started: "thinking",
      task_complete: "idle",
      turn_aborted: "interrupted",
      enter_review_mode: "reviewing",
      exec_approval_request: "awaiting-input",
      error: "failed",
    }[p.type];
  }
  if (event.type !== "response_item") return;
  if (p.type === "reasoning" || (p.type === "message" && p.role === "assistant")) return "thinking";
  if (p.type === "function_call" || p.type === "custom_tool_call") {
    let command;
    if (p.name === "exec_command" || p.name === "shell_command") {
      try {
        const args = JSON.parse(p.arguments);
        command = args.cmd ?? args.command;
      } catch {}
    } else if (p.name === "exec") {
      // Read only a literal command prefix. Never evaluate JS or scan arbitrary pasted code.
      command = p.input?.match?.(
        /^\s*(?:await )?(?:eval\(load\(['"]run['"]\)\)|tools\.exec_command)\(\s*(?:\{\s*cmd:\s*)?['"` ]([^'"`\n]+)/,
      )?.[1];
    }
    return tool(p.name, command);
  }
}

function person(runtime, key, repo, activity, at, now, source) {
  const id = sessionKey(runtime, key);
  const age = Math.max(0, Math.floor(now - at));
  const presence =
    age > 90
      ? "stale"
      : activity === "idle"
        ? "completed"
        : ["awaiting-input", "interrupted", "failed"].includes(activity)
          ? "blocked"
          : "active";
  return {
    id,
    display_name: labels[runtime] + " · " + id.slice(0, 4),
    runtime,
    repo,
    assigned_zone: runtime === "codex" ? "lab" : "backend",
    activity,
    presence,
    source,
    task: step[activity],
    last_signal_at: at,
    signal_age_seconds: age,
  };
}

export function observeSession({ runtime, events, id, repo, now }) {
  let latest;
  const history = [];
  for (const event of events) {
    const at = Date.parse(event?.timestamp) / 1000;
    if (!Number.isFinite(at) || at < now - windowSeconds || at > now + 5 || at < latest?.at) continue;
    const activity = classify(event, runtime);
    if (!Object.hasOwn(step, activity)) continue;
    if (activity !== latest?.activity) history.push({ at, text: step[activity] });
    latest = { at, activity };
  }
  if (!latest || !id) return null;
  return {
    ...person(runtime, id, repo, latest.activity, latest.at, now, labels[runtime] + " session"),
    history: history.slice(-4),
  };
}

function inside(root, file) {
  if (typeof file !== "string" || !path.isAbsolute(file)) return false;
  const rel = path.relative(root, file);
  return rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

async function tail(root, file, now) {
  if (!inside(root, file) || !file.endsWith(".jsonl")) return [];
  const [resolved, base] = await Promise.all([fs.realpath(file), fs.realpath(root)]);
  if (!inside(base, resolved)) return [];
  const handle = await fs.open(
    file,
    constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0),
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.mtimeMs / 1000 < now - windowSeconds) return [];
    const bytes = Math.min(stat.size, 256 * 1024);
    const buf = Buffer.alloc(bytes);
    await handle.read(buf, 0, bytes, stat.size - bytes);
    const lines = buf.toString("utf8").split("\n");
    if (bytes < stat.size) lines.shift();
    return lines.flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
  } finally {
    await handle.close();
  }
}

async function claudeSessions(root, workspaceRoot, now) {
  const projects = (await fs.readdir(root, { withFileTypes: true })).filter((p) => p.isDirectory());
  const files = [];
  for (const project of projects.slice(0, 128)) {
    const folder = path.join(root, project.name);
    const items = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const item of items) {
      if (!item.isFile() || !item.name.endsWith(".jsonl")) continue;
      const file = path.join(folder, item.name);
      const stat = await fs.stat(file).catch(() => null);
      if (stat && stat.mtimeMs / 1000 >= now - windowSeconds) files.push({ file, mtime: stat.mtimeMs });
    }
  }
  return Promise.all(
    files
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 16)
      .map(async ({ file }) => {
        const id = path.basename(file, ".jsonl");
        const events = await tail(root, file, now).catch(() => []);
        // A resumed session can move directories. Never attribute earlier
        // tools to a different workspace or accept an unrelated session.
        const meta = events.findLast((e) => e?.sessionId === id && typeof e.cwd === "string");
        if (!meta || !inside(workspaceRoot, meta.cwd)) return null;
        return observeSession({
          runtime: "claude-code",
          events: events.filter((e) => e?.sessionId === id && e.cwd === meta.cwd),
          id,
          repo: path.basename(meta.cwd),
          now,
        });
      }),
  );
}

function processAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function workerSignals(tasks, workers, now, repo, alive = processAlive) {
  const seen = new Set();
  return workers.flatMap((w) => {
    const runtime = w.currentRuntimeId;
    const task = tasks.find((t) => t.id && t.id === w.currentTaskId && t.status === "in_progress");
    const issue = Number.isSafeInteger(w.currentIssueNumber) && w.currentIssueNumber > 0 && !w.currentTaskId;
    if (
      (!task && !issue) ||
      !w.workerId ||
      seen.has(task?.id ?? w.currentIssueNumber) ||
      !Object.hasOwn(labels, runtime) ||
      !alive(w.pid)
    )
      return [];
    if (
      task &&
      ((task.runtimeId && task.runtimeId !== runtime) ||
        !(Date.parse(w.updatedAt) >= Date.parse(task.startedAt)))
    )
      return [];
    seen.add(task?.id ?? w.currentIssueNumber);
    const actor = person(
      runtime,
      "worker:" + w.workerId + ":" + w.pid,
      repo,
      "assigned",
      now,
      now,
      "Local worker",
    );
    if (/^[a-f0-9]{16}$/.test(w.sessionKey)) actor.id = w.sessionKey;
    const assignment = issue
      ? { issue_number: w.currentIssueNumber, task: "Issue #" + w.currentIssueNumber }
      : { task_id: task.id, attempt: 1 + (task.retryCount || 0) };
    return [{ ...actor, ...assignment }];
  });
}

export async function readStudioRuntime({
  codexHome,
  claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"),
  workspaceRoot,
  threads,
  now = Date.now() / 1000,
  tasks = [],
  workers = [],
  lastResult = null,
  repo = "workspace",
}) {
  const sources = { codex: "ready", "claude-code": "ready" };
  const departures = [];
  const [codex, claude] = await Promise.all([
    threads(Math.floor(now - windowSeconds))
      .then((rows) =>
        Promise.all(
          rows
            .filter(visibleThread)
            .filter((row) => inside(workspaceRoot, row.cwd))
            .slice(0, 16)
            .map(async (row) => {
              if (row.archived) {
                departures.push(sessionKey("codex", row.id));
                return null;
              }
              const events = await tail(path.join(codexHome, "sessions"), row.rollout_path, now).catch(
                () => [],
              );
              return observeSession({
                runtime: "codex",
                events,
                id: row.id,
                repo: path.basename(row.cwd),
                now,
              });
            }),
        ),
      )
      .catch(() => {
        sources.codex = "unavailable";
        return [];
      }),
    claudeSessions(path.join(claudeHome, "projects"), workspaceRoot, now).catch(() => {
      sources["claude-code"] = "unavailable";
      return [];
    }),
  ]);
  const agents = new Map();
  for (const agent of [...codex, ...claude])
    if (agent && !(agents.get(agent.id)?.last_signal_at >= agent.last_signal_at)) agents.set(agent.id, agent);
  for (const worker of workerSignals(tasks, workers, now, repo)) {
    const session = agents.get(worker.id);
    agents.set(worker.id, session ? { ...worker, ...session } : worker);
  }
  for (const task of tasks) {
    const session = agents.get(task.sessionKey);
    if (!session || session.task_id || session.issue_number || !["done", "failed"].includes(task.status))
      continue;
    if (!(Date.parse(task.finishedAt) / 1000 >= session.last_signal_at - 2)) continue;
    session.task_id = task.id;
    session.attempt = 1 + (task.retryCount || 0);
  }
  const issue = lastResult?.target?.number;
  const completedAt = Date.parse(lastResult?.finishedAt) / 1000;
  const session = agents.get(lastResult?.sessionKey);
  if (
    session &&
    !session.task_id &&
    !session.issue_number &&
    Number.isSafeInteger(issue) &&
    issue > 0 &&
    lastResult.runtimeId === session.runtime &&
    completedAt >= session.last_signal_at - 2 &&
    completedAt <= now + 5 &&
    /^[\w-]+\/[\w-][\w.-]*$/.test(lastResult.repo) &&
    ["review_needed", "failed", "completed", "aborted"].includes(lastResult.status)
  ) {
    session.issue_number = issue;
    session.issue_repo = lastResult.repo;
    session.outcome = lastResult.status;
    if (session.presence !== "stale" && lastResult.status === "review_needed") {
      session.presence = "blocked";
      session.activity = "awaiting-input";
      session.task = "Human review requested";
    }
  }
  return {
    generated_at: now,
    departures,
    sources,
    agents: [...agents.values()].sort((a, b) => b.last_signal_at - a.last_signal_at),
  };
}
