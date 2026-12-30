import { mountStudio, updateBlockers } from "./studio-view.js";
import {
  buildGithubInboxViewModel,
  createEmptyGithubInboxState,
  createGithubInboxErrorState,
  normalizeGithubInboxPayload
} from "./github-inbox.js";
import {
  buildDailyHandoffViewModel,
  createDailyHandoffErrorState,
  createEmptyDailyHandoffState,
  normalizeDailyHandoffPayload
} from "./handoff-view.js";
import {
  buildReportOnlyViewModel,
  createEmptyReportOnlyState
} from "./report-only-view.js";
import {
  buildReportOnlyAutopilotViewModel,
  createReportOnlyAutopilotState,
  shouldAutoTriggerReportOnly
} from "./report-only-autopilot.js";
import {
  buildReportOnlyServiceViewModel,
  createEmptyReportOnlyServiceState
} from "./report-only-service-view.js";
import {
  buildExecuteAgentViewModel,
  createEmptyExecutePreviewState,
  createEmptyExecuteServiceState
} from "./execute-agent-view.js";
import {
  buildTaskQueueViewModel,
  buildWorkerStatusBadge,
  submitDirectTaskRequest
} from "./execute-queue-panel.js";
import { pollArtifacts } from "./execute-artifacts-panel.js";
import { pollMetrics } from "./execute-metrics-panel.js";
import { pollRei } from "./rei-brain-panel.js";
import {
  createStatusTransport
} from "./status-stream.js";
let studio;
const EVENT_LABELS = {
  new_request: "Request Masuk",
  zone_locked: "Zone Locked",
  workstream_spawned: "Workstream Spawned",
  handoff_created: "Handoff Created",
  review_requested: "Review Requested",
  reassignment_triggered: "Reassignment",
  result_returned: "Result Returned"
};

function escapeHtml(str) {
  if (!str && str !== 0) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const GITHUB_INBOX_POLL_MS = 30_000;
const REPORT_ONLY_AUTOPILOT_STORAGE_KEY = "codex-pixel-agent-report-only-autopilot";

const elements = {
  statusPill: document.getElementById("status-pill"),
  phaseChip: document.getElementById("phase-chip"),
  focusChip: document.getElementById("focus-chip"),
  assignmentChip: document.getElementById("assignment-chip"),
  modeChip: document.getElementById("mode-chip"),
  confidenceChip: document.getElementById("confidence-chip"),
  activityAge: document.getElementById("activity-age"),
  phaseTitle: document.getElementById("phase-title"),
  phaseReason: document.getElementById("phase-reason"),
  focusLabel: document.getElementById("focus-label"),
  focusTitle: document.getElementById("focus-title"),
  focusReason: document.getElementById("focus-reason"),
  assignmentHint: document.getElementById("assignment-hint"),
  taskTitle: document.getElementById("task-title"),
  taskRepo: document.getElementById("task-repo"),
  objectiveTitle: document.getElementById("objective-title"),
  objectiveMeta: document.getElementById("objective-meta"),
  objectiveRepoChip: document.getElementById("objective-repo-chip"),
  objectivePhaseChip: document.getElementById("objective-phase-chip"),
  objectiveDetail: document.getElementById("objective-detail"),
  runtimeLiveTitle: document.getElementById("runtime-live-title"),
  runtimeLiveMeta: document.getElementById("runtime-live-meta"),
  runtimeFinishedTitle: document.getElementById("runtime-finished-title"),
  runtimeFinishedMeta: document.getElementById("runtime-finished-meta"),
  activeRoomRepo: document.getElementById("active-room-repo"),
  activeRoomMeta: document.getElementById("active-room-meta"),
  activeRoomTitle: document.getElementById("active-room-title"),
  sleepingRoomList: document.getElementById("sleeping-room-list"),
  repoContextName: document.getElementById("repo-context-name"),
  repoContextCwd: document.getElementById("repo-context-cwd"),
  repoContextTitle: document.getElementById("repo-context-title"),
  handoffTitle: document.getElementById("handoff-title"),
  handoffChip: document.getElementById("handoff-chip"),
  handoffMeta: document.getElementById("handoff-meta"),
  handoffList: document.getElementById("handoff-list"),
  githubInboxTitle: document.getElementById("github-inbox-title"),
  githubInboxChip: document.getElementById("github-inbox-chip"),
  githubInboxMeta: document.getElementById("github-inbox-meta"),
  githubInboxScope: document.getElementById("github-inbox-scope"),
  githubQueueTitle: document.getElementById("github-queue-title"),
  githubQueueDetail: document.getElementById("github-queue-detail"),
  githubReportTitle: document.getElementById("github-report-title"),
  githubReportDetail: document.getElementById("github-report-detail"),
  githubReportNote: document.getElementById("github-report-note"),
  githubReportButton: document.getElementById("github-report-button"),
  githubAutopilotTitle: document.getElementById("github-autopilot-title"),
  githubAutopilotDetail: document.getElementById("github-autopilot-detail"),
  githubAutopilotNote: document.getElementById("github-autopilot-note"),
  githubAutopilotButton: document.getElementById("github-autopilot-button"),
  githubServiceTitle: document.getElementById("github-service-title"),
  githubServiceDetail: document.getElementById("github-service-detail"),
  githubServiceNote: document.getElementById("github-service-note"),
  githubServiceButton: document.getElementById("github-service-button"),
  githubExecuteTitle: document.getElementById("github-execute-title"),
  githubExecuteChip: document.getElementById("github-execute-chip"),
  githubExecuteDetail: document.getElementById("github-execute-detail"),
  githubExecuteNote: document.getElementById("github-execute-note"),
  githubExecuteTrust: document.getElementById("github-execute-trust"),
  githubExecuteButton: document.getElementById("github-execute-button"),
  githubExecuteWorker2Button: document.getElementById("github-execute-worker2-button"),
  githubExecuteWorker2Badge: document.getElementById("github-execute-worker2-badge"),
  githubInboxList: document.getElementById("github-inbox-list"),
  taskQueueTitle: document.getElementById("task-queue-title"),
  taskQueueChip: document.getElementById("task-queue-chip"),
  workerStatusBadge: document.getElementById("worker-status-badge"),
  taskQueueInput: document.getElementById("task-queue-input"),
  taskQueueRuntime: document.getElementById("task-queue-runtime"),
  taskQueueSubmit: document.getElementById("task-queue-submit"),
  taskQueueStatus: document.getElementById("task-queue-status"),
  taskQueueList: document.getElementById("task-queue-list"),
  handoffGenerateButton: document.getElementById("handoff-generate-button"),
  handoffGenerateStatus: document.getElementById("handoff-generate-status"),
  recentList: document.getElementById("recent-list"),
  skillList: document.getElementById("skill-list"),
  workstreamList: document.getElementById("workstream-list"),
  eventList: document.getElementById("event-list"),
  runtimePanel: document.getElementById("runtime-panel"),
  viewButtons: [...document.querySelectorAll("[data-mode]")],
  demoBanner: document.getElementById("demo-banner")
};

const renderState = {
  status: "idle",
  data: {},
  mode: "room",
  transportMode: "connecting",
  statusFresh: false,
  dailyHandoff: createEmptyDailyHandoffState(),
  githubInbox: createEmptyGithubInboxState(),
  reportOnly: createEmptyReportOnlyState(),
  reportOnlyService: createEmptyReportOnlyServiceState(),
  executePreview: createEmptyExecutePreviewState(),
  executeService: createEmptyExecuteServiceState(),
  executeServiceWorker2: createEmptyExecuteServiceState(),
  taskQueue: { tasks: [], submitting: false },
  autopilot: loadReportOnlyAutopilotState(),
};
let githubInboxPollHandle = null;

function truncate(text, limit = 140) {
  if (!text) {
    return "";
  }

  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
}

function statusLabel(status, resting = false) {
  if (resting) {
    return "Rest";
  }

  if (status === "busy") {
    return "Busy";
  }

  if (status === "cooldown") {
    return "Cooldown";
  }

  return "Idle";
}

function modeLabel(mode) {
  return mode === "multi" ? "Multi" : "Solo";
}

function workstreamStatusLabel(status) {
  if (status === "active") {
    return "Active";
  }

  if (status === "completed") {
    return "Done";
  }

  if (status === "failed") {
    return "Failed";
  }

  if (status === "error") {
    return "Error";
  }

  if (status === "blocked") {
    return "Blocked";
  }

  if (status === "unknown") {
    return "Unknown";
  }

  if (status === "stale") {
    return "Stale";
  }

  return "Queued";
}

function githubIssueToneLabel(tone) {
  if (tone === "blocked") {
    return "blocked";
  }

  if (tone === "in_progress") {
    return "in progress";
  }

  if (tone === "todo") {
    return "todo";
  }

  if (tone === "loading") {
    return "syncing";
  }

  if (tone === "error") {
    return "offline";
  }

  if (tone === "empty") {
    return "empty";
  }

  return "open";
}

function handoffToneLabel(tone) {
  if (tone === "error") {
    return "offline";
  }

  if (tone === "loading") {
    return "syncing";
  }

  if (tone === "empty") {
    return "empty";
  }

  return "ready";
}

function executeToneLabel(tone) {
  if (tone === "error") {
    return "offline";
  }

  if (tone === "loading") {
    return "syncing";
  }

  if (tone === "idle") {
    return "idle";
  }

  return "ready";
}

function formatConfidence(value) {
  return `${Math.round((value || 0) * 100)}%`;
}

function setStatusPill(status, resting = false) {
  elements.statusPill.textContent = statusLabel(status, resting);
  elements.statusPill.className = `status-pill ${resting ? "status-rest" : `status-${status}`}`;
}

function initMode() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("mode");
  const saved = localStorage.getItem("codex-pixel-agent-mode");
  renderState.mode = (requested || saved) === "widget" ? "widget" : "room";
  applyMode(renderState.mode);
}

function readSessionJson(key) {
  if (typeof sessionStorage === "undefined") {
    return null;
  }

  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn("failed to read session storage", error);
    return null;
  }
}

function writeSessionJson(key, value) {
  if (typeof sessionStorage === "undefined") {
    return;
  }

  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn("failed to write session storage", error);
  }
}

function loadReportOnlyAutopilotState() {
  return createReportOnlyAutopilotState(readSessionJson(REPORT_ONLY_AUTOPILOT_STORAGE_KEY) || {});
}

function persistReportOnlyAutopilotState() {
  writeSessionJson(REPORT_ONLY_AUTOPILOT_STORAGE_KEY, {
    enabled: renderState.autopilot.enabled,
    lastHandledIssueNumber: renderState.autopilot.lastHandledIssueNumber
  });
}

function applyMode(mode) {
  renderState.mode = mode;
  localStorage.setItem("codex-pixel-agent-mode", mode);
  document.body.classList.toggle("widget-mode", mode === "widget");
  studio?.syncView();

  elements.viewButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === mode);
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  });
}

elements.viewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    applyMode(button.dataset.mode);
  });
});

function renderRecentThreads(threads) {
  elements.recentList.innerHTML = "";

  threads.forEach((thread) => {
    const item = document.createElement("li");
    item.className = "trail-item";
    item.innerHTML = `
      <div class="item-head">
        <strong>${escapeHtml(thread.repoName)}</strong>
        <span class="item-chip">${escapeHtml(thread.updatedAgo)}</span>
      </div>
      <p class="mono dim">${escapeHtml(thread.cwdDisplay)}</p>
      <p>${escapeHtml(truncate(thread.title, 86))}</p>
    `;
    elements.recentList.appendChild(item);
  });
}

function renderWorkspaceDock(workspace) {
  const activeRoom = workspace?.active_room || {
    repo: "workspace",
    recent_thread_count: 1,
    active_lane_count: 1,
    status: "idle",
    phase: "standby",
    latest_title: "No active room yet.",
    updated_ago: "-"
  };
  const sleepingRooms = workspace?.sleeping_rooms || [];

  elements.activeRoomRepo.textContent = activeRoom.repo;
  elements.activeRoomMeta.textContent = `${activeRoom.active_lane_count} active lane${activeRoom.active_lane_count > 1 ? "s" : ""} | ${activeRoom.phase} | ${activeRoom.status}`;
  elements.activeRoomTitle.textContent = truncate(activeRoom.latest_title, 88);

  elements.sleepingRoomList.innerHTML = "";

  if (sleepingRooms.length === 0) {
    const item = document.createElement("article");
    item.className = "workspace-card workspace-card-sleeping";
    item.innerHTML = `
      <p class="panel-label">Sleeping Rooms</p>
      <h4>No other repos</h4>
      <p class="dim">Other repos will appear here as light snapshots.</p>
    `;
    elements.sleepingRoomList.appendChild(item);
    return;
  }

  sleepingRooms.forEach((room) => {
    const item = document.createElement("article");
    item.className = "workspace-card workspace-card-sleeping";
    item.dataset.status = room.status;
    item.innerHTML = `
      <p class="panel-label">Sleeping Room</p>
      <h4>${escapeHtml(room.repo)}</h4>
      <p class="dim mono">${escapeHtml(room.recent_thread_count)} recent thread${room.recent_thread_count > 1 ? "s" : ""} | ${escapeHtml(room.status)} | ${escapeHtml(room.updated_ago)}</p>
      <p class="dim">${escapeHtml(truncate(room.latest_title, 72))}</p>
    `;
    elements.sleepingRoomList.appendChild(item);
  });
}

function renderGithubInbox(inbox) {
  if (!elements.githubInboxList) {
    return;
  }

  updateBlockers(inbox, renderState.data?.demo || !renderState.statusFresh);
  const model = buildGithubInboxViewModel(inbox);
  elements.githubInboxTitle.textContent = truncate(model.title, 56);
  elements.githubInboxChip.textContent = model.chip;
  elements.githubInboxMeta.textContent = model.meta;
  elements.githubInboxScope.textContent = model.scope;
  elements.githubQueueTitle.textContent = truncate(model.queueTitle, 88);
  elements.githubQueueDetail.textContent = truncate(model.queueDetail, 140);
  elements.githubInboxList.innerHTML = "";

  model.rows.forEach((row) => {
    const item = document.createElement("li");
    item.className = `github-issue-item ${row.tone}`;

    const head = document.createElement("div");
    head.className = "item-head";

    const href = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(row.href) ? row.href : null;
    const title = document.createElement(href ? "a" : "strong");
    title.textContent = row.title;
    if (href) {
      title.href = href;
      title.target = "_blank";
      title.rel = "noreferrer";
      title.className = "github-issue-link";
    } else {
      title.className = "github-issue-title";
    }

    const chip = document.createElement("span");
    chip.className = "item-chip";
    chip.textContent = githubIssueToneLabel(row.tone);

    head.append(title, chip);

    const detail = document.createElement("p");
    detail.textContent = row.detail;

    const meta = document.createElement("p");
    meta.className = "dim mono";
    meta.textContent = row.meta;

    item.append(head, detail, meta);
    const issue=inbox.issues.find(i=>"issue-"+i.number===row.id);
    if (!renderState.data.demo && renderState.statusFresh && inbox.status==="ready" && issue?.status==="todo" &&
        ["agent:rei","mode:execute"].every(label=>issue.labels.includes(label)) && !issue.labels.includes("status:approved")) {
      const approve=document.createElement("button");
      approve.type="button";
      approve.className="report-only-button";
      approve.textContent="Review approval for #"+issue.number;
      approve.onclick=()=>approveExecuteIssue(issue,inbox.repo,approve);
      item.appendChild(approve);
    }
    elements.githubInboxList.appendChild(item);
  });
}

function renderDailyHandoff(state) {
  if (!elements.handoffList) {
    return;
  }

  const model = buildDailyHandoffViewModel(state);
  const primaryTone = model.rows[0]?.tone || state.status || "loading";
  elements.handoffTitle.textContent = truncate(model.title, 56);
  elements.handoffMeta.textContent = model.meta;
  elements.handoffChip.textContent = handoffToneLabel(primaryTone);
  elements.handoffList.innerHTML = "";

  model.rows.forEach((row) => {
    const item = document.createElement("li");
    item.className = `github-issue-item ${row.tone}`;

    const head = document.createElement("div");
    head.className = "item-head";

    const title = document.createElement("strong");
    title.className = "github-issue-title";
    title.textContent = row.title;

    const chip = document.createElement("span");
    chip.className = "item-chip";
    chip.textContent = handoffToneLabel(row.tone);

    head.append(title, chip);

    const detail = document.createElement("p");
    detail.textContent = row.detail;

    const note = document.createElement("p");
    note.className = "dim mono";
    note.textContent = row.note;

    item.append(head, detail, note);
    elements.handoffList.appendChild(item);
  });
}

function renderReportOnly(state) {
  if (!elements.githubReportButton) {
    return;
  }

  const model = buildReportOnlyViewModel(state);
  elements.githubReportTitle.textContent = model.title;
  elements.githubReportDetail.textContent = model.detail;
  elements.githubReportNote.textContent = model.note;
  elements.githubReportButton.textContent = model.buttonLabel;
  elements.githubReportButton.disabled = model.buttonDisabled;
  elements.githubReportButton.dataset.tone = model.tone;
}

function renderReportOnlyAutopilot() {
  if (!elements.githubAutopilotButton) {
    return;
  }

  const model = buildReportOnlyAutopilotViewModel({
    autopilot: renderState.autopilot,
    reportOnly: renderState.reportOnly
  });

  elements.githubAutopilotTitle.textContent = model.title;
  elements.githubAutopilotDetail.textContent = model.detail;
  elements.githubAutopilotNote.textContent = model.note;
  elements.githubAutopilotButton.textContent = model.buttonLabel;
  elements.githubAutopilotButton.disabled = model.buttonDisabled;
  elements.githubAutopilotButton.dataset.tone = model.tone;
}

function renderReportOnlyService(state) {
  if (!elements.githubServiceTitle || !elements.githubServiceButton) {
    return;
  }

  const model = buildReportOnlyServiceViewModel(state);
  elements.githubServiceTitle.textContent = model.title;
  elements.githubServiceDetail.textContent = model.detail;
  elements.githubServiceNote.textContent = model.note;
  elements.githubServiceTitle.dataset.tone = model.tone;
  elements.githubServiceButton.textContent = model.buttonLabel;
  elements.githubServiceButton.disabled = model.buttonDisabled;
  elements.githubServiceButton.dataset.tone = model.tone;
  elements.githubServiceButton.dataset.action = model.action;
}

function renderExecuteAgent() {
  if (!elements.githubExecuteTitle || !elements.githubExecuteButton) {
    return;
  }

  const model = buildExecuteAgentViewModel({
    preview: renderState.executePreview,
    service: renderState.executeService
  });
  elements.githubExecuteTitle.textContent = model.title;
  elements.githubExecuteDetail.textContent = model.detail;
  elements.githubExecuteNote.textContent = model.note;
  elements.githubExecuteChip.textContent = executeToneLabel(model.tone);
  elements.githubExecuteButton.textContent = model.buttonLabel;
  elements.githubExecuteButton.disabled = model.buttonDisabled;
  elements.githubExecuteButton.dataset.tone = model.tone;
  elements.githubExecuteButton.dataset.action = model.action;

  if (elements.githubExecuteTrust) {
    elements.githubExecuteTrust.innerHTML = "";
    const signals = Array.isArray(model.signals) ? model.signals.filter(Boolean).slice(0, 4) : [];
    elements.githubExecuteTrust.hidden = signals.length === 0;

    for (const signal of signals) {
      const item = document.createElement("li");
      item.className = "dim mono";
      item.textContent = signal;
      elements.githubExecuteTrust.appendChild(item);
    }
  }

  // Worker 2 badge + button
  if (elements.githubExecuteWorker2Badge && elements.githubExecuteWorker2Button) {
    const w2 = renderState.executeServiceWorker2;
    const w2Running = w2?.running === true;
    elements.githubExecuteWorker2Badge.textContent = w2Running ? "running" : "stopped";
    elements.githubExecuteWorker2Badge.style.opacity = w2Running ? "1" : "0.5";
    elements.githubExecuteWorker2Button.textContent = w2Running ? "Stop Worker 2" : "Start Worker 2";
    elements.githubExecuteWorker2Button.dataset.action = w2Running ? "stop" : "start";
    elements.githubExecuteWorker2Button.disabled = w2?.pendingAction === "start" || w2?.pendingAction === "stop";
  }
}

async function readJsonResponseOrThrow(response) {
  let payload = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.ok) {
    return payload;
  }

  const error = new Error(payload?.detail || payload?.error || `HTTP ${response.status}`);
  error.status = response.status;
  error.payload = payload;
  throw error;
}

function renderWorkstreams(workstreams) {
  elements.workstreamList.innerHTML = "";

  workstreams.forEach((workstream) => {
    const item = document.createElement("li");
    const displayStatus = workstream.source_status || workstream.status;
    item.className = `stream-item ${displayStatus}`;
    item.innerHTML = `
      <div class="item-head">
        <strong>${escapeHtml(workstream.owner.toUpperCase())}</strong>
        <span class="item-chip">${escapeHtml(workstreamStatusLabel(displayStatus))}</span>
      </div>
      <p>${escapeHtml(truncate(workstream.task, 92))}</p>
      <p class="dim mono">${escapeHtml(workstream.zone)}</p>
    `;
    elements.workstreamList.appendChild(item);
  });
}

function renderSkillList(skills) {
  elements.skillList.innerHTML = "";

  if (!skills || skills.length === 0) {
    const empty = document.createElement("span");
    empty.className = "skill-pill is-dim";
    empty.textContent = "No active skill";
    elements.skillList.appendChild(empty);
    return;
  }

  skills.forEach((skill) => {
    const item = document.createElement("span");
    item.className = "skill-pill";
    item.style.setProperty("--skill-color", skill.color);
    item.textContent = skill.label;
    elements.skillList.appendChild(item);
  });
}

function describeEvent(event) {
  if (event.type === "zone_locked") {
    return `${event.zone} locked @ ${formatConfidence(event.confidence)}`;
  }

  if (event.type === "handoff_created") {
    return `${event.from} -> ${event.to}: ${event.payload}`;
  }

  if (event.type === "workstream_spawned") {
    return `${event.zone} lane activated`;
  }

  if (event.type === "result_returned") {
    return `${event.from} -> ${event.to}`;
  }

  if (event.type === "review_requested") {
    return "Docs lane called for the wrap";
  }

  if (event.type === "new_request") {
    return truncate(event.detail, 78);
  }

  return truncate(event.zone || event.payload || "runtime event", 78);
}

function renderEvents(events) {
  elements.eventList.innerHTML = "";

  events.forEach((event) => {
    const item = document.createElement("li");
    item.className = "event-item";
    item.innerHTML = `
      <div class="item-head">
        <strong>${escapeHtml(EVENT_LABELS[event.type] || event.type)}</strong>
      </div>
      <p>${escapeHtml(describeEvent(event))}</p>
    `;
    elements.eventList.appendChild(item);
  });
}

let demoBannerShown = false;

function applyStatus(data) {
  if (!studio.accept(data)) return;
  // Show demo banner once when server reports demo: true
  if (data.demo && !demoBannerShown && elements.demoBanner) {
    elements.demoBanner.hidden = false;
    document.getElementById("studio-task").textContent = "Task queue";
    elements.taskQueueInput.placeholder = "Safe Demo · Task submission is disabled";
    elements.taskQueueInput.readOnly = true;
    elements.taskQueueSubmit.disabled = true;
    demoBannerShown = true;
  }

  renderState.statusFresh = true;
  renderState.data = data;
  document.body.classList.remove("status-lost");

  renderState.status = data.status;
  document.body.dataset.phase = data.room.phase;
  document.body.dataset.tone = data.scene.tone;

  const activeZone = data.scene.active_zone || {
    label: data.scene.focus_label || "Active Desk",
    chip_title: data.scene.focus_chip_title || data.scene.focus_title || data.focus?.title || "Lead Table",
    title: data.scene.focus_title || data.focus?.title || "Lead Table",
    reason: data.scene.focus_reason || data.focus?.reason || ""
  };
  const assignmentHint = data.scene.assignment_hint || {
    active: false,
    label: "Next Assignment",
    zone_id: null,
    chip_title: null,
    title: null,
    reason: null
  };

  setStatusPill(data.status, Boolean(data.room.resting));
  elements.phaseChip.textContent = data.scene.phase_title || data.phase?.title || "Standby";
  elements.focusChip.textContent = activeZone.chip_title || activeZone.title || "Lead Table";
  elements.assignmentChip.hidden = !assignmentHint.active;
  elements.assignmentChip.textContent = assignmentHint.chip_title || "Next assignment";
  elements.modeChip.textContent = modeLabel(data.room.mode);
  elements.confidenceChip.textContent = `focus ${formatConfidence(data.room.focus_confidence)}`;


  elements.phaseTitle.textContent = data.scene.phase_title || data.phase?.title || "Standby";
  elements.phaseReason.textContent = data.scene.phase_reason || data.phase?.reason || "";
  elements.focusLabel.textContent = activeZone.label || "Active Desk";
  elements.focusTitle.textContent = activeZone.title || "Lead Table";
  elements.focusReason.textContent = activeZone.reason || "";
  elements.assignmentHint.hidden = !assignmentHint.active;
  elements.assignmentHint.textContent = assignmentHint.active
    ? `${assignmentHint.label}: ${assignmentHint.title}`
    : "";
  elements.taskTitle.textContent = truncate(data.room.current_task, 64);
  elements.taskRepo.textContent = `${data.room.current_repo} | ${data.room.mode}`;

  elements.runtimeLiveTitle.textContent = truncate(
    data.runtime?.live_now?.title || "No live activity.",
    88
  );
  elements.runtimeLiveMeta.textContent = data.runtime?.live_now
    ? `${data.runtime.live_now.source_label} | ${data.runtime.live_now.age_label}`
    : "room idle";
  elements.runtimeFinishedTitle.textContent = truncate(
    data.runtime?.last_finished?.title || "Nothing finished yet.",
    88
  );
  elements.runtimeFinishedMeta.textContent = data.runtime?.last_finished
    ? `${data.runtime.last_finished.source_label} | ${data.runtime.last_finished.age_label}`
    : "thread";

  if (data.repoContext) {
    elements.repoContextName.textContent = data.repoContext.repoName;
    elements.repoContextCwd.textContent = data.repoContext.cwdDisplay;
    elements.repoContextTitle.textContent = truncate(data.repoContext.title, 170);
  } else {
    elements.repoContextName.textContent = "-";
    elements.repoContextCwd.textContent = "-";
    elements.repoContextTitle.textContent = "No specific repo context yet.";
  }

  studio.update(data,true);
  renderRecentThreads(data.recentThreads || []);
  renderSkillList(data.skills || []);
  renderWorkstreams(data.workstreams || []);
  renderEvents(data.recent_events || []);
  renderWorkspaceDock(data.workspace || {});
  renderGithubInbox(renderState.githubInbox);
  window.dispatchEvent(new CustomEvent("rei-status-updated", { detail: data }));
}

async function refreshGithubInbox() {
  if (typeof fetch !== "function") {
    renderState.githubInbox = createGithubInboxErrorState(
      renderState.githubInbox,
      new Error("fetch is not available")
    );
    renderGithubInbox(renderState.githubInbox);
    return;
  }

  try {
    const response = await fetch("/api/github/issues", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json();
    renderState.githubInbox = normalizeGithubInboxPayload(payload);
  } catch (error) {
    renderState.githubInbox = createGithubInboxErrorState(renderState.githubInbox, error);
  }

  renderGithubInbox(renderState.githubInbox);
}

async function refreshDailyHandoff() {
  if (typeof fetch !== "function") {
    renderState.dailyHandoff = createDailyHandoffErrorState(
      renderState.dailyHandoff,
      new Error("fetch is not available")
    );
    renderDailyHandoff(renderState.dailyHandoff);
    return;
  }

  try {
    const response = await fetch("/api/handoff", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json();
    renderState.dailyHandoff = normalizeDailyHandoffPayload(payload);
  } catch (error) {
    renderState.dailyHandoff = createDailyHandoffErrorState(renderState.dailyHandoff, error);
  }

  renderDailyHandoff(renderState.dailyHandoff);
}

async function refreshReportOnlyPreview() {
  if (typeof fetch !== "function") {
    renderState.reportOnly = {
      status: "no_target",
      canComment: false,
      target: null,
      detail: "fetch is not available"
    };
    renderReportOnly(renderState.reportOnly);
    renderReportOnlyAutopilot();
    return;
  }

  try {
    const response = await fetch("/api/github/report-only", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    renderState.reportOnly = await response.json();
  } catch (error) {
    renderState.reportOnly = {
      status: "no_target",
      canComment: false,
      target: null,
      detail: error instanceof Error ? error.message : String(error)
    };
  }

  renderReportOnly(renderState.reportOnly);
  renderReportOnlyAutopilot();
  void maybeRunReportOnlyAutopilot();
}

async function refreshReportOnlyService() {
  if (typeof fetch !== "function") {
    renderState.reportOnlyService = {
      status: "error",
      running: false,
      pid: null,
      source: "status_error",
      detail: "fetch is not available"
    };
    renderReportOnlyService(renderState.reportOnlyService);
    return;
  }

  try {
    const response = await fetch("/api/github/report-only/service", {
      cache: "no-store"
    });

    renderState.reportOnlyService = await readJsonResponseOrThrow(response);
    renderState.reportOnlyService.status = renderState.reportOnlyService.running ? "running" : "idle";
  } catch (error) {
    const payload = error?.payload || null;
    renderState.reportOnlyService = {
      status: "error",
      running: false,
      pid: null,
      source: payload?.source || "status_error",
      action: payload?.action || null,
      detail: payload?.detail || (error instanceof Error ? error.message : String(error))
    };
  }

  renderReportOnlyService(renderState.reportOnlyService);
}

async function refreshExecutePreview() {
  if (typeof fetch !== "function") {
    renderState.executePreview = {
      status: "no_target",
      target: null,
      detail: "fetch is not available"
    };
    renderExecuteAgent();
    return;
  }

  try {
    const response = await fetch("/api/github/execute", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    renderState.executePreview = await response.json();
  } catch (error) {
    renderState.executePreview = {
      status: "no_target",
      target: null,
      detail: error instanceof Error ? error.message : String(error)
    };
  }

  renderExecuteAgent();
}

async function refreshExecuteService() {
  if (typeof fetch !== "function") {
    renderState.executeService = {
      status: "error",
      running: false,
      pid: null,
      source: "status_error",
      detail: "fetch is not available",
      currentTarget: null
    };
    renderExecuteAgent();
    return;
  }

  const prevLastResult = renderState.executeService?.lastResult;

  try {
    const response = await fetch("/api/github/execute/service", {
      cache: "no-store"
    });

    renderState.executeService = await readJsonResponseOrThrow(response);
    renderState.executeService.status = renderState.executeService.running ? "running" : "idle";
  } catch (error) {
    const payload = error?.payload || null;
    renderState.executeService = {
      status: "error",
      running: false,
      pid: null,
      source: payload?.source || "status_error",
      action: payload?.action || null,
      detail: payload?.detail || (error instanceof Error ? error.message : String(error)),
      currentTarget: payload?.currentTarget || null
    };
  }

  // Refresh artifact + metrics panels when a run just completed (lastResult changed)
  const newLastResult = renderState.executeService?.lastResult;
  if (
    newLastResult &&
    newLastResult.finishedAt !== prevLastResult?.finishedAt &&
    (newLastResult.status === "completed" || newLastResult.status === "blocked" || newLastResult.status === "failed")
  ) {
    void pollArtifacts();
    void pollMetrics();
    void pollRei();
  }

  renderExecuteAgent();
}

let pendingApproval=false;
async function approveExecuteIssue(issue=renderState.executePreview?.target, repo=renderState.executePreview?.repo || renderState.githubInbox.repo, button=elements.githubExecuteButton) {
  if (pendingApproval) return;
  const issueNumber = issue?.number;
  if (!Number.isSafeInteger(issueNumber) || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !renderState.statusFresh || renderState.data.demo) return;
  if (!window.confirm(`Approve execution for ${repo}#${issueNumber}?\n${issue.title}\nAvailable CLIs · ${renderState.data.studio_runtime?.runtimes?.join(", ") || "none detected"}\nA running worker may make changes immediately.`)) return;
  pendingApproval=true;
  button.disabled=true;

  try {
    const res = await fetch(`/api/github/issues/${encodeURIComponent(issueNumber)}/approve?repo=${encodeURIComponent(repo)}`, {
      method: "POST"
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await refreshExecutePreview();
    await refreshGithubInbox();
  } catch {
    elements.githubExecuteNote.textContent = "Approval failed. Refresh and check the target issue.";
    button.disabled=false;
  } finally {
    pendingApproval=false;
  }
}

async function controlExecuteService(action) {
  if (action === "approve") {
    await approveExecuteIssue();
    return;
  }

  if (!action || (action !== "start" && action !== "stop")) {
    return;
  }

  if (renderState.data.demo || !renderState.statusFresh || !window.confirm(`${action} the worker for ${renderState.data.studio_runtime?.target}? This affects approved issues and direct tasks.`)) return;
  renderState.executeService = {
    ...renderState.executeService,
    pendingAction: action
  };
  renderExecuteAgent();

  try {
    const response = await fetch("/api/github/execute/service", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        action
      })
    });

    renderState.executeService = await readJsonResponseOrThrow(response);
    renderState.executeService.status = renderState.executeService.running ? "running" : "idle";
  } catch (error) {
    const payload = error?.payload || null;
    renderState.executeService = {
      status: "error",
      running: false,
      pid: null,
      source: payload?.source || "control_error",
      action: payload?.action || action,
      detail: payload?.detail || (error instanceof Error ? error.message : String(error)),
      currentTarget: payload?.currentTarget || null
    };
  }

  renderExecuteAgent();
  await refreshGithubInbox();
  await refreshExecutePreview();
}

async function controlExecuteServiceWorker2(action) {
  if (!action || (action !== "start" && action !== "stop")) return;

  if (renderState.data.demo || !renderState.statusFresh || !window.confirm(`${action} worker 2 for ${renderState.data.studio_runtime?.target}?`)) return;
  renderState.executeServiceWorker2 = {
    ...renderState.executeServiceWorker2,
    pendingAction: action
  };
  renderExecuteAgent();

  try {
    const response = await fetch("/api/github/execute/service", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, workerIndex: 2 })
    });

    const payload = await readJsonResponseOrThrow(response);
    renderState.executeServiceWorker2 = {
      ...payload,
      status: payload.running ? "running" : "idle"
    };
  } catch (error) {
    const payload = error?.payload || null;
    renderState.executeServiceWorker2 = {
      status: "error",
      running: false,
      pid: null,
      source: payload?.source || "control_error",
      action: payload?.action || action,
      detail: payload?.detail || (error instanceof Error ? error.message : String(error)),
      currentTarget: null
    };
  }

  renderExecuteAgent();
}

async function controlReportOnlyService(action) {
  if (!action || (action !== "start" && action !== "stop")) {
    return;
  }

  renderState.reportOnlyService = {
    ...renderState.reportOnlyService,
    pendingAction: action
  };
  renderReportOnlyService(renderState.reportOnlyService);

  try {
    const response = await fetch("/api/github/report-only/service", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        action
      })
    });

    renderState.reportOnlyService = await readJsonResponseOrThrow(response);
    renderState.reportOnlyService.status = renderState.reportOnlyService.running ? "running" : "idle";
  } catch (error) {
    const payload = error?.payload || null;
    renderState.reportOnlyService = {
      status: "error",
      running: false,
      pid: null,
      source: payload?.source || "control_error",
      action: payload?.action || action,
      detail: payload?.detail || (error instanceof Error ? error.message : String(error))
    };
  }

  renderReportOnlyService(renderState.reportOnlyService);
}

async function triggerReportOnlyComment({ source = "manual" } = {}) {
  elements.githubReportButton.disabled = true;
  elements.githubReportButton.textContent = "Posting...";

  try {
    const response = await fetch("/api/github/report-only", {
      method: "POST"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    renderState.reportOnly = await response.json();
    if (
      renderState.reportOnly.status === "comment_posted" &&
      Number(renderState.reportOnly?.target?.number || 0) > 0
    ) {
      renderState.autopilot = {
        ...renderState.autopilot,
        lastHandledIssueNumber: Number(renderState.reportOnly.target.number)
      };
      persistReportOnlyAutopilotState();
    }
    renderReportOnly(renderState.reportOnly);
    renderReportOnlyAutopilot();
    await refreshGithubInbox();
    await refreshReportOnlyPreview();
    return renderState.reportOnly;
  } catch (error) {
    renderState.reportOnly = {
      status: "no_target",
      canComment: false,
      target: null,
      detail: error instanceof Error ? error.message : String(error)
    };
    renderReportOnly(renderState.reportOnly);
    renderReportOnlyAutopilot();
    if (source === "autopilot") {
      console.warn("report-only autopilot failed", error);
    }
    return null;
  }
}

async function maybeRunReportOnlyAutopilot() {
  if (
    !shouldAutoTriggerReportOnly({
      autopilot: renderState.autopilot,
      reportOnly: renderState.reportOnly
    })
  ) {
    return;
  }

  renderState.autopilot = {
    ...renderState.autopilot,
    pending: true
  };
  renderReportOnlyAutopilot();

  try {
    await triggerReportOnlyComment({
      source: "autopilot"
    });
  } finally {
    renderState.autopilot = {
      ...renderState.autopilot,
      pending: false
    };
    persistReportOnlyAutopilotState();
    renderReportOnlyAutopilot();
  }
}

function toggleReportOnlyAutopilot() {
  if (renderState.autopilot.pending) {
    return;
  }

  renderState.autopilot = {
    ...renderState.autopilot,
    enabled: !renderState.autopilot.enabled
  };
  persistReportOnlyAutopilotState();
  renderReportOnlyAutopilot();

  if (renderState.autopilot.enabled) {
    void maybeRunReportOnlyAutopilot();
  }
}

// ─── Task Queue Panel ─────────────────────────────────────────────────────────

function renderTaskQueue() {
  if (!elements.taskQueueList) return;

  const { chip, rows } = buildTaskQueueViewModel(renderState.taskQueue.tasks);

  if (elements.taskQueueChip) elements.taskQueueChip.textContent = chip;

  if (rows.length === 0) {
    elements.taskQueueList.innerHTML =
      '<li style="font-size:12px;font-family:monospace;color:var(--muted);">No tasks yet.</li>';
    return;
  }

  elements.taskQueueList.innerHTML = rows.map((row) => {
    const cancelBtn = row.canCancel
      ? `<button class="task-cancel-btn" data-task-id="${escapeHtml(row.id)}" title="Delete task" style="flex-shrink:0;background:none;border:none;cursor:pointer;color:var(--muted);font-size:12px;padding:2px 4px;line-height:1;opacity:0.5;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.5'">✕</button>`
      : "";
    const logLink = (row.taskIdShort && (row.statusLabel === "done" || row.statusLabel === "failed"))
      ? `<details style="margin:4px 0 0 28px;">
          <summary style="font-size:11px;font-family:monospace;color:var(--muted);cursor:pointer;user-select:none;">view run log</summary>
          <div class="task-run-log" data-task-id="${escapeHtml(row.id)}" style="font-size:11px;font-family:monospace;color:var(--muted);margin-top:4px;white-space:pre-wrap;word-break:break-word;">Loading...</div>
          <a href="/api/execute/runs/${escapeHtml(row.taskIdShort)}" target="_blank" style="font-size:10px;font-family:monospace;color:var(--muted);">view full log →</a>
        </details>`
      : "";
    return `<li>
      <div style="display:flex;align-items:flex-start;gap:8px;">
        <span class="item-chip" data-tone="${row.tone}" style="flex-shrink:0;font-size:10px;padding:3px 7px;">${escapeHtml(row.statusLabel)}</span>
        <span style="font-size:12px;font-family:monospace;word-break:break-word;flex:1;">${escapeHtml(row.label)}</span>
        <span style="font-size:10px;font-family:monospace;color:var(--muted);flex-shrink:0;">${escapeHtml(row.runtime)}</span>
        ${cancelBtn}
      </div>${row.result ? `
      <p style="font-size:11px;font-family:monospace;color:var(--muted);margin:4px 0 0 28px;">${escapeHtml(row.result.length > 100 ? row.result.slice(0, 100) + "…" : row.result)}</p>` : ""}
      ${logLink}
    </li>`;
  }).join("");

  // Attach cancel button handlers
  elements.taskQueueList.querySelectorAll(".task-cancel-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const taskId = btn.dataset.taskId;
      if (!taskId || !window.confirm("Remove task "+taskId+" from the queue?")) return;
      try {
        const res = await fetch(`/api/execute/queue/${encodeURIComponent(taskId)}`, { method: "DELETE" });
        if (res.ok || res.status === 404) {
          await refreshTaskQueue();
        }
      } catch { /* ignore */ }
    });
  });

  // Attach run log lazy-load handlers
  elements.taskQueueList.querySelectorAll("details").forEach((det) => {
    det.addEventListener("toggle", async () => {
      if (!det.open) return;
      const logDiv = det.querySelector(".task-run-log");
      if (!logDiv || logDiv.dataset.loaded) return;
      const taskId = logDiv.dataset.taskId;
      try {
        const res = await fetch(`/api/execute/runs/${encodeURIComponent(taskId.slice(0, 8))}`, { cache: "no-store" });
        if (!res.ok) { logDiv.textContent = "Run log not found."; return; }
        const data = await res.json();
        const msg = data.lastMessage || "(empty)";
        logDiv.textContent = msg.length > 600 ? msg.slice(0, 600) + "…" : msg;
        logDiv.dataset.loaded = "1";
      } catch {
        logDiv.textContent = "Failed to load run log.";
      }
    });
  });
}

function updateTaskQueueSubmitButton() {
  if (!elements.taskQueueSubmit) return;
  const hasInput = (elements.taskQueueInput?.value || "").trim().length > 0;
  elements.taskQueueSubmit.disabled = demoBannerShown || !hasInput || renderState.taskQueue.submitting;
}

let queueVersion=0;
async function refreshTaskQueue() {
  const ticket=++queueVersion;
  if (typeof fetch !== "function") return;
  try {
    const response = await fetch("/api/execute/queue", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (ticket!==queueVersion) return;
    renderState.taskQueue.tasks = Array.isArray(data?.tasks) ? data.tasks : [];
  } catch {
    // keep existing state on error
  }
  renderTaskQueue();
  studio?.refresh();
}

// Real-time queue updates pushed from the live stream (rei-live.js). Renders
// from the pushed payload directly — no extra fetch. The poll in
// startGithubInboxPolling() stays as a fallback for when SSE is unavailable.
if (typeof window !== "undefined") {
  window.addEventListener("rei-live:panels", (event) => {
    const tasks = event.detail?.queue?.tasks;
    if (Array.isArray(tasks)) {
      queueVersion++;
      renderState.taskQueue.tasks = tasks;
      renderTaskQueue();
      studio?.refresh();
    }
  });
}

async function refreshWorkerStatus() {
  if (typeof fetch !== "function") return;
  if (!elements.workerStatusBadge) return;
  try {
    const response = await fetch("/api/execute/workers", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const badge = buildWorkerStatusBadge(Array.isArray(data?.workers) ? data.workers : []);
    elements.workerStatusBadge.textContent = `worker ${badge}`;
    elements.workerStatusBadge.style.color = badge === "running" ? "var(--mint, #7cffba)" : "";
  } catch {
    elements.workerStatusBadge.textContent = "worker stopped";
  }
}

async function submitDirectTask() {
  if (demoBannerShown) return;
  const task = (elements.taskQueueInput?.value || "").trim();
  if (!task || renderState.taskQueue.submitting) return;

  const runtime = elements.taskQueueRuntime.value;
  const target = renderState.data.studio_runtime?.target;
  if (runtime && !renderState.data.studio_runtime?.runtimes?.includes(runtime)) {
    elements.taskQueueStatus.textContent = "Selected runtime is unavailable. Check the worker environment.";
    return;
  }
  if (!target || !renderState.statusFresh) {
    elements.taskQueueStatus.textContent = "Reconnect to verify the execution target.";
    return;
  }
  if (!window.confirm(`Queue for ${target} using ${runtime || "automatic runtime selection"}?\n\n${task}\n\nA running worker can execute this immediately. Direct tasks skip GitHub issue approval.`)) return;
  renderState.taskQueue.submitting = true;
  updateTaskQueueSubmitButton();
  if (elements.taskQueueStatus) {
    elements.taskQueueStatus.textContent = "Submitting…";
    elements.taskQueueStatus.dataset.tone = "";
  }

  try {
    const runtimeId = elements.taskQueueRuntime?.value || null;
    const result = await submitDirectTaskRequest({
      task,
      runtimeId
    });

    if (!result.ok) {
      if (elements.taskQueueStatus) {
        elements.taskQueueStatus.textContent = result.message;
        elements.taskQueueStatus.dataset.tone = "error";
      }
      return;
    }

    if (elements.taskQueueInput.value.trim() === task) elements.taskQueueInput.value = "";
    if (elements.taskQueueStatus) {
      elements.taskQueueStatus.textContent = "Queued · " + result.payload.task.id +
        (result.payload.workerWoken ? " · Worker notified." : " · Waiting for a worker. Check Execute controls.");
      elements.taskQueueStatus.dataset.tone = "success";
    }
    await refreshTaskQueue();
  } catch {
    if (elements.taskQueueStatus) {
      elements.taskQueueStatus.textContent = "Could not submit task. Try again.";
      elements.taskQueueStatus.dataset.tone = "error";
    }
  } finally {
    renderState.taskQueue.submitting = false;
    updateTaskQueueSubmitButton();
  }
}

function startGithubInboxPolling() {
  if (githubInboxPollHandle) {
    return;
  }

  if (!renderState.dailyHandoff.sections.length) {
    renderState.dailyHandoff = createEmptyDailyHandoffState();
    renderDailyHandoff(renderState.dailyHandoff);
  }

  if (!renderState.githubInbox.issues.length) {
    renderState.githubInbox = {
      ...renderState.githubInbox,
      status: "loading"
    };
    renderGithubInbox(renderState.githubInbox);
  }

  void refreshDailyHandoff();
  void refreshGithubInbox();
  void refreshReportOnlyPreview();
  void refreshReportOnlyService();
  void refreshExecutePreview();
  void refreshExecuteService();
  void refreshTaskQueue();
  void refreshWorkerStatus();
  githubInboxPollHandle = setInterval(() => {
    void refreshDailyHandoff();
    void refreshGithubInbox();
    void refreshReportOnlyPreview();
    void refreshReportOnlyService();
    void refreshExecutePreview();
    void refreshExecuteService();
    void refreshTaskQueue();
    void refreshWorkerStatus();
  }, GITHUB_INBOX_POLL_MS);
}

function stopGithubInboxPolling() {
  if (!githubInboxPollHandle) {
    return;
  }

  clearInterval(githubInboxPollHandle);
  githubInboxPollHandle = null;
}

function showTransportError(error) {
  renderState.statusFresh = false;
  document.body.classList.add("status-lost");

  setStatusPill("idle");
  elements.statusPill.textContent = "Offline";
  studio?.update(renderState.data, false);

  renderState.status = "idle";
  elements.runtimeLiveTitle.textContent = "Failed to read local status.";
  elements.runtimeLiveMeta.textContent = error instanceof Error ? error.message : String(error);
}

initMode();
studio = mountStudio({state: renderState});
renderDailyHandoff(renderState.dailyHandoff);
renderGithubInbox(renderState.githubInbox);
renderReportOnly(renderState.reportOnly);
renderReportOnlyAutopilot();
renderReportOnlyService(renderState.reportOnlyService);
renderExecuteAgent();
const statusTransport = createStatusTransport({
  onStatus(data) {
    applyStatus(data);
  },
  onModeChange(mode) {
    renderState.transportMode = mode;
  },
  onTransportError(error) {
    showTransportError(error);
  }
});

statusTransport.start();
startGithubInboxPolling();
elements.githubReportButton?.addEventListener("click", () => {
  void triggerReportOnlyComment();
});
elements.githubAutopilotButton?.addEventListener("click", () => {
  toggleReportOnlyAutopilot();
});
elements.githubServiceButton?.addEventListener("click", () => {
  void controlReportOnlyService(elements.githubServiceButton.dataset.action || "");
});
elements.githubExecuteButton?.addEventListener("click", () => {
  void controlExecuteService(elements.githubExecuteButton.dataset.action || "");
});
elements.githubExecuteWorker2Button?.addEventListener("click", () => {
  void controlExecuteServiceWorker2(elements.githubExecuteWorker2Button.dataset.action || "");
});
elements.taskQueueSubmit?.addEventListener("click", () => {
  void submitDirectTask();
});
elements.handoffGenerateButton?.addEventListener("click", async () => {
  if (!elements.handoffGenerateButton) return;
  elements.handoffGenerateButton.disabled = true;
  if (elements.handoffGenerateStatus) elements.handoffGenerateStatus.textContent = "Generating…";
  try {
    const res = await fetch("/api/handoff/generate", { method: "POST" });
    const data = await res.json();
    if (res.ok && data.written) {
      if (elements.handoffGenerateStatus) elements.handoffGenerateStatus.textContent = `✓ Written: ${data.date}`;
      await refreshDailyHandoff();
    } else {
      if (elements.handoffGenerateStatus) elements.handoffGenerateStatus.textContent = data.reason || data.error || "Could not write.";
    }
  } catch {
    if (elements.handoffGenerateStatus) elements.handoffGenerateStatus.textContent = "Failed.";
  } finally {
    elements.handoffGenerateButton.disabled = false;
  }
});
elements.taskQueueInput?.addEventListener("input", () => {
  updateTaskQueueSubmitButton();
});
elements.taskQueueInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    void submitDirectTask();
  }
});
window.addEventListener("beforeunload", () => {
  studio.dispose();
  statusTransport.stop();
  stopGithubInboxPolling();
});
