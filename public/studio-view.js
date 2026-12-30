import { sessions, category, taskFor, snapshotGate } from "./studio-model.js";

const el = (id) => document.getElementById(id);
function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export function updateBlockers(inbox, demo) {
  const issues = inbox.issues.filter((issue) => issue.status === "blocked");
  const panel = el("studio-blocked");
  panel.hidden = !issues.length;
  if (panel.hidden) return;
  const offline = inbox.status === "error" ? " · last known" : "";
  text(
    el("blocked-count"),
    issues.length + (issues.length === 1 ? " blocked issue" : " blocked issues") + offline,
  );
  const list = el("blocked-issues");
  const signature = JSON.stringify([demo, inbox.repo, issues]);
  if (list.dataset.key === signature) return;
  list.dataset.key = signature;
  list.replaceChildren(
    ...issues.map((issue) => {
      const li = document.createElement("li");
      // Only build links from a repository slug and an integer. Never trust an issue URL.
      const linkable =
        !demo &&
        /^[\w-]+\/[\w-][\w.-]*$/.test(inbox.repo) &&
        Number.isSafeInteger(issue.number) &&
        issue.number > 0;
      const link = document.createElement(linkable ? "a" : "span");
      link.textContent = "#" + issue.number + " " + issue.title;
      if (linkable) {
        link.href = "https://github.com/" + inbox.repo + "/issues/" + issue.number;
        link.target = "_blank";
        link.rel = "noreferrer";
      }
      li.append(link);
      return li;
    }),
  );
}

const areaNames = {
  hq: "Rei HQ",
  nap: "Quiet room",
  canteen: "Cafeteria",
  office: "Work hall",
  lobby: "Queue lobby",
  reviewRoom: "Review",
  inputRoom: "Decisions",
  testing: "Test lab",
  relax: "Lounge",
  overview: "Whole office",
};
const names = { all: "All", active: "Active", attention: "Needs input", failed: "Errors" };
const status = {
  active: "Active",
  attention: "Needs input",
  failed: "Error",
  idle: "Idle",
  stale: "Last known",
};
const outcomes = {
  review_needed: "Human review requested",
  completed: "Execution completed",
  failed: "Execution failed",
  aborted: "Execution stopped",
};
const nextStep = {
  active: "Follow this session or open the source runtime for details.",
  attention: "Open the source runtime to read and answer the request.",
  failed: "Inspect the source runtime. A tool error does not establish the task outcome.",
  stale: "No fresh signal. Awaiting an update from the runtime.",
  idle: "Turn ended. No delivery or issue closure is implied.",
};
const colors = { codex: "#b9a1ff", "claude-code": "#ff9c73" };
const age = (seconds) => (seconds < 60 ? Math.floor(seconds) + "s" : Math.floor(seconds / 60) + "m");
const make = (tag, value) => {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
};

export function mountStudio({ state }) {
  const host = el("studio-viewport"),
    area = el("studio-area"),
    list = el("studio-desks");
  const controls = [...document.querySelectorAll("[data-filter]")];
  let agents = [],
    selected = null,
    filter = "all",
    online = false,
    receivedAt = 0,
    model = null;
  let renderer = null,
    initialized = false,
    version = 0,
    failed = false,
    follow = false;
  const accept = snapshotGate();
  const current = () => agents.find((p) => p.id === selected);
  const visible = () => agents.filter((p) => filter === "all" || category(p) === filter);
  const signalAge = (p) => age((p.signal_age_seconds || 0) + (Date.now() - receivedAt) / 1000);
  const queue = () => state.taskQueue.tasks;
  function choose(id, move = true) {
    const chosen = agents.find((p) => p.id === id);
    if (!chosen) return;
    selected = id;
    if (!visible().some((p) => p.id === id)) filter = "all";
    follow = chosen.presence !== "stale";
    if (follow) {
      area.value = "agent";
      if (move) renderer?.selectAgent(id);
    }
    draw();
  }
  function camera(value) {
    follow = false;
    area.value = value;
    renderer?.camera(value);
    draw();
  }
  function draw() {
    if (!model) {
      text(el("objective-title"), "Waiting for the local server");
      text(el("studio-tasks"), "Reconnect to the local server to see live sessions.");
      text(el("status-pill"), "Offline");
      return;
    }
    const runtime = model.studio_runtime;
    const agent = current(),
      kind = agent && category(agent);
    const offline = !online || !runtime || runtime.available === false;
    const task = taskFor(agent, queue());
    const queued = queue()
      .filter((t) => t.status === "queued")
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
    const label = offline ? "Last known" : agent ? status[kind] : "Quiet";
    const time = agent ? signalAge(agent) + " ago" : "";
    const source = agent
      ? [agent.source, agent.issue_number ? "#" + agent.issue_number : null, time].filter(Boolean).join(" · ")
      : "";
    const setup = ["codex", "claude-code"]
      .filter((key) => runtime?.runtimes?.includes(key) || agents.some((a) => a.runtime === key))
      .filter((key) => !agents.length || runtime?.sources?.[key] === "unavailable")
      .map(
        (key) =>
          (key === "codex" ? "Codex" : "Claude Code") +
          (runtime?.sources?.[key] === "unavailable" ? " · logs unavailable" : " · no recent session"),
      );
    for (const button of controls) {
      const key = button.dataset.filter;
      const count = key === "all" ? agents.length : agents.filter((a) => category(a) === key).length;
      text(button, names[key] + " " + count);
      button.dataset.count = count;
      button.setAttribute("aria-pressed", String(key === filter));
    }
    const rows = visible();
    const cards = rows.map((a) => {
      const btn = list.querySelectorAll("button");
      const row = Array.from(btn).find((node) => node.dataset.agent === a.id) || make("button");
      row.type = "button";
      row.dataset.agent = a.id;
      row.className =
        "studio-desk" + (["failed", "attention"].includes(category(a)) ? " needs-attention" : "");
      row.style.setProperty("--accent", colors[a.runtime] || "#83d4bb");
      row.setAttribute("aria-pressed", String(a.id === selected));
      const title = make("strong", a.display_name);
      title.append(make("small", a.repo + " · " + signalAge(a)));
      row.replaceChildren(make("i"), title, make("span", offline ? "Paused" : status[category(a)]));
      return row;
    });
    if (!cards.length)
      cards.push(
        make(
          "p",
          agents.length
            ? "No matching sessions."
            : "Run Codex or Claude Code inside the configured workspace. Waiting for a local session log.",
        ),
      );
    if (cards.length !== list.children.length || cards.some((node, i) => list.children[i] !== node))
      list.replaceChildren(...cards);
    text(el("status-pill"), offline ? "Offline" : model.demo ? "Simulated" : "Connected");
    text(
      el("activity-age"),
      offline
        ? "Connection lost · animation paused"
        : model.demo
          ? "QA fixtures · local sources disabled"
          : setup.join(" • ") ||
            (agents.length
              ? "Local signals · " + agents.length + (agents.length === 1 ? " session" : " sessions")
              : "Waiting for local session logs"),
    );
    text(
      el("studio-focus"),
      (follow && agent ? agent.display_name : areaNames[area.value] || "Night Studio") + " · " + label,
    );
    const lobby = area.value === "lobby";
    text(
      el("studio-tasks"),
      lobby
        ? queued.length + " queued · " + (queued[0]?.task || "No pending direct tasks")
        : agent
          ? (task?.task || agent.task) + " · " + agent.repo
          : "No recent sessions",
    );
    text(
      el("studio-transfer"),
      offline
        ? "Motion paused until the next snapshot."
        : lobby
          ? queued.length
            ? "Priority " + (queued[0].priority || 0) + " · Awaiting a worker. Open Task queue for details."
            : "Open New task to enqueue work."
          : agent
            ? [source, renderer?.journeyLabel(agent.id)].filter(Boolean).join(" · ")
            : "Waiting for activity from this workspace.",
    );
    text(el("objective-title"), agent?.display_name || "Waiting for a session");
    text(el("objective-repo-chip"), agent?.repo || runtime?.target || "Local workspace");
    text(el("objective-phase-chip"), label);
    text(
      el("objective-detail"),
      agent
        ? [
            task?.task || agent.task,
            source,
            task ? "Task " + task.id + " · attempt " + agent.attempt + " · " + task.status : null,
            offline || kind === "stale"
              ? nextStep.stale
              : agent.outcome
                ? outcomes[agent.outcome]
                : task?.result
                  ? "Result available"
                  : nextStep[kind],
            task?.result ? null : "No linked change evidence.",
          ]
            .filter(Boolean)
            .join("\n")
        : "Open a local project in Codex or Claude Code. Check the workspace path and log permissions if it stays quiet.",
    );
    const link = el("studio-issue");
    const repo = agent?.issue_repo;
    const number = agent?.issue_number;
    link.hidden = true;
    link.removeAttribute("href");
    if (!model.demo && /^[\w-]+\/[\w-][\w.-]*$/.test(repo) && Number.isSafeInteger(number) && number > 0) {
      link.hidden = false;
      link.href = "https://github.com/" + repo + "/issues/" + number;
      text(link, "Open issue #" + number + " and run comments ↗");
    }
    const history = el("studio-history");
    history.replaceChildren(
      ...(agent?.history || []).map((item) => {
        const row = make("li");
        row.append(
          make("time", new Date(item.at * 1000).toLocaleTimeString([], { hour12: false })),
          document.createTextNode(item.text),
        );
        return row;
      }),
    );
    const evidence = el("studio-evidence");
    evidence.hidden = !task?.result;
    if (evidence.dataset.key !== task?.id || !task?.result) {
      evidence.dataset.key = task?.id || "";
      el("studio-result")?.remove();
    }
    el("studio-follow").disabled = !agent || kind === "stale";
    text(
      el("studio-follow"),
      kind === "stale"
        ? "Signal stale"
        : follow && agent
          ? "Recenter"
          : agent
            ? "Follow " + (agent.runtime === "claude-code" ? "Claude" : "Codex")
            : "Follow session",
    );
    el("studio-latest").disabled = !agents.length;
    const commands = runtime?.runtimes || [];
    text(
      el("task-target"),
      model.demo
        ? "Simulated queue · submission disabled"
        : "Target · " +
            (runtime?.target || "unavailable") +
            " · CLI detected · " +
            (commands.join(", ") || "none") +
            ". Login is checked by the runtime. Direct tasks skip issue approval.",
    );
    for (const option of el("task-queue-runtime").options)
      option.disabled = !!option.value && !commands.includes(option.value);
  }
  function error() {
    version++;
    failed = true;
    renderer?.dispose();
    renderer = null;
    host.replaceChildren();
    host.hidden = true;
    el("studio-notice").hidden = false;
    document.querySelector(".studio-controls").hidden = true;
    area.hidden = true;
  }
  function syncRenderer(snap) {
    if (!renderer || !model) return;
    renderer.setConnection(online);
    if (!online) return;
    renderer.update(
      {
        agents,
        selected,
        queued: queue().filter((t) => t.status === "queued").length,
        studio_runtime: model.studio_runtime,
      },
      [],
      { receivedAt, snap },
    );
    if (follow && selected && (snap || area.value !== "agent")) choose(selected);
  }
  async function syncView() {
    const token = ++version;
    if (state.mode === "widget") {
      renderer?.dispose();
      renderer = null;
      return;
    }
    if (renderer || failed) return;
    try {
      const { createStudio } = await import("./studio-3d.js");
      if (token !== version) return;
      host.hidden = false;
      el("studio-notice").hidden = true;
      document.querySelector(".studio-controls").hidden = false;
      area.hidden = false;
      renderer = createStudio({
        host,
        onFailure: error,
        onAgentSelect: (a) => choose(a.id, false),
        onSelect: (desk) => {
          follow = false;
          area.value = desk.room || "office";
          draw();
        },
      });
      syncRenderer(true);
      if (!follow) renderer.camera(area.value);
    } catch {
      error();
    }
  }
  function update(data, fresh) {
    const snap = !initialized || !online;
    if (fresh) {
      agents = sessions(data, agents);
      model = data;
      receivedAt = Date.now();
      if (!current()) {
        selected =
          (
            agents.find((a) => category(a) === "active" && a.repo === model.studio_runtime?.target) ||
            agents.find((a) => category(a) === "active") ||
            agents.find((a) => category(a) !== "stale")
          )?.id || null;
        if (follow && !selected) camera("hq");
        if (follow) area.value = "agent";
        if (selected && renderer && follow && !snap) area.value = "office";
      }
      initialized = true;
    }
    online = fresh && !!model?.studio_runtime && model.studio_runtime.available !== false;
    try {
      syncRenderer(snap);
    } catch {
      error();
    }
    draw();
  }
  el("studio-retry").onclick = () => {
    failed = false;
    syncView();
  };
  el("studio-follow").onclick = () => choose(selected);
  el("studio-latest").onclick = () => choose(agents[0]?.id);
  el("studio-evidence").onclick = () => {
    const task = taskFor(current(), queue());
    if (!task?.result) return;
    let result = el("studio-result");
    if (result) {
      result.remove();
      return;
    }
    result = make("p", String(task.result));
    result.id = "studio-result";
    el("studio-evidence").after(result);
  };
  area.onchange = () => camera(area.value);
  for (const button of document.querySelectorAll("[data-camera]"))
    button.onclick = () => {
      if (button.dataset.camera === "reset") camera("hq");
      else renderer?.camera(button.dataset.camera);
    };
  for (const button of controls)
    button.onclick = () => {
      filter = button.dataset.filter;
      if (filter !== "all" && visible().length) choose(visible()[0].id);
      else draw();
    };
  list.onclick = (e) => choose(e.target.closest("button")?.dataset.agent);
  syncView();
  return {
    accept,
    syncView,
    update,
    refresh: draw,
    dispose() {
      version++;
      renderer?.dispose();
    },
  };
}
