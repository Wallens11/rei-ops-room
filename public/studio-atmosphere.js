const MODES = {
  coding: ["coding", "EDITING FILES"],
  debugging: ["coding", "DEBUGGING"],
  testing: ["checking", "RUNNING CHECKS"],
  reading: ["reading", "READING CONTEXT"],
  reviewing: ["reading", "REVIEWING"],
  thinking: ["thinking", "THINKING"],
  summarizing: ["writing", "WRITING RESPONSE"],
  "tool-use": ["tools", "USING TOOLS"],
};
export function deskPresentation(actor, connected, elapsedSeconds = 0) {
  if (!connected) return { mode: "paused", title: "SIGNAL PAUSED", lit: false, task: "" };
  if (
    actor?.phase === "working" &&
    ["blocked", "awaiting-input"].includes(actor.record.activity) &&
    connected &&
    (actor.record.age === null || (actor.record.age || 0) + elapsedSeconds <= 90)
  )
    return {
      mode: actor.record.activity,
      title: actor.record.activity === "blocked" ? "BLOCKED" : "WAITING FOR INPUT",
      lit: false,
      task: actor.record.task || "",
    };
  if (
    !actor ||
    actor.phase !== "working" ||
    actor.record.presence !== "active" ||
    (actor.record.age !== null && (actor.record.age || 0) + elapsedSeconds > 90)
  )
    return { mode: "idle", title: "STANDBY", lit: false, task: "" };
  const [mode, title] = MODES[actor.record.activity] || ["tools", "USING TOOLS"];
  return { mode, title, lit: true, task: actor.record.task || "" };
}
export function officePresence(actors, connected, elapsedSeconds = 0) {
  const result = { available: connected, working: 0, moving: 0, resting: 0 };
  if (!connected) return result;
  for (const a of actors) {
    if (deskPresentation(a, true, elapsedSeconds).lit) result.working++;
    else if (["entering", "to-work", "to-rest"].includes(a.phase) && (a.entryDelay || 0) <= 0)
      result.moving++;
    else if (a.phase === "resting") result.resting++;
  }
  return result;
}
export function deskScreenKey(p, time) {
  return JSON.stringify([p.mode, p.title, p.task, p.lit ? Math.floor(time * 3) : 0]);
}
export function restGesture(id, time, { reducedMotion = false, connected = true } = {}) {
  if (reducedMotion || !connected) return { sip: 0, stretch: 0, look: 0 };
  let seed = 0;
  for (const char of String(id)) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const t = (((time + (seed % 37)) % 37) + 37) % 37;
  const wave = (start, length) =>
    t >= start && t <= start + length ? Math.sin((Math.PI * (t - start)) / length) : 0;
  return { sip: wave(1, 5), stretch: wave(12, 5), look: wave(23, 4) - wave(29, 4) };
}
export function drawDeskScreen(ctx, p, t) {
  ctx.fillStyle = p.lit ? "#203c37" : "#26332f";
  ctx.fillRect(0, 0, 512, 288);
  ctx.fillStyle = p.lit ? "#e0c38a" : "#809086";
  ctx.fillRect(24, 24, 8, 22);
  ctx.font = "600 22px system-ui";
  ctx.fillText(p.title, 44, 43, 440);
  ctx.font = "17px system-ui";
  ctx.fillStyle = "#a8bfb0";
  ctx.fillText(p.task.slice(0, 42), 24, 77, 462);
  if (!p.lit) {
    ctx.font = "20px system-ui";
    ctx.fillText(
      p.mode === "paused"
        ? "Waiting for fresh status"
        : p.mode === "blocked"
          ? "Check the original task"
          : p.mode === "awaiting-input"
            ? "Response needed in original task"
            : "Ready for the next task",
      24,
      170,
    );
    return;
  }
  const frame = Math.floor(t * 3);
  if (p.mode === "checking") {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = frame % 4 === i ? "#e2c681" : "#5c8272";
      ctx.fillRect(28, 108 + i * 38, 14, 14);
      ctx.fillStyle = "#a8bfb0";
      ctx.fillRect(59, 110 + i * 38, 230 + i * 21, 8);
    }
  } else if (p.mode === "thinking" || p.mode === "tools") {
    ctx.font = "28px system-ui";
    ctx.fillStyle = "#d2dfd0";
    ctx.fillText(p.mode === "thinking" ? "Considering the next step" : "Runtime tool activity", 24, 151);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i === frame % 5 ? "#e2c681" : "#5c8272";
      ctx.beginPath();
      ctx.arc(40 + i * 35, 204, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const length = 100 + ((i * 71 + (p.mode === "reading" ? frame * 7 : (frame % 6) * 9)) % 290);
      ctx.fillStyle = i % 3 === 0 ? "#d9bd83" : "#8db9a6";
      ctx.fillRect(28 + (i % 3) * 18, 105 + i * 25, length, 7);
    }
    ctx.fillStyle = "#e8d5a9";
    ctx.fillRect(30 + (frame % 9) * 24, 258, 9, 15);
  }
}
export function drawOfficeBoard(ctx, p, now) {
  ctx.fillStyle = "#273c32";
  ctx.fillRect(0, 0, 768, 240);
  ctx.font = "600 29px system-ui";
  ctx.fillStyle = "#e8d6ac";
  ctx.fillText("REI OFFICE", 24, 43);
  ctx.font = "20px system-ui";
  ctx.textAlign = "right";
  ctx.fillStyle = "#b6c7b4";
  ctx.fillText(now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), 742, 42);
  ctx.textAlign = "left";
  if (!p.available) {
    ctx.font = "28px system-ui";
    ctx.fillText("Connection paused · status unverified", 24, 140);
    return;
  }
  for (const [i, [count, title]] of [
    [p.working, "AT DESKS"],
    [p.moving, "IN TRANSIT"],
    [p.queued || 0, "QUEUED"],
  ].entries()) {
    const x = 26 + i * 253;
    ctx.font = "500 66px system-ui";
    ctx.fillStyle = "#f1e5c8";
    ctx.fillText(String(count), x, 141);
    ctx.font = "18px system-ui";
    ctx.fillStyle = "#aebfa9";
    ctx.fillText(title, x, 180);
  }
  ctx.font = "15px system-ui";
  ctx.fillStyle = "#99ac98";
  ctx.fillText("Local sessions and direct tasks", 26, 219);
}
