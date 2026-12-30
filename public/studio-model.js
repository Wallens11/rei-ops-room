// The legacy room.agents array is a role projection, never a source of people.
export function sessions(snapshot, previous = []) {
  const runtime = snapshot?.studio_runtime;
  if (!runtime || runtime.available === false) return previous.map((p) => ({ ...p, presence: "stale" }));
  const result = new Map();
  for (const person of runtime.agents || []) {
    const { id, last_signal_at: at } = person;
    if (!id || !Number.isFinite(at) || result.get(id)?.last_signal_at >= at) continue;
    const prev = previous.find((p) => p.id === id);
    const current = prev?.last_signal_at > at ? prev : person;
    const age = Math.max(
      current.signal_age_seconds || 0,
      Math.floor(runtime.generated_at - current.last_signal_at),
    );
    result.set(id, { ...current, signal_age_seconds: age, presence: age > 90 ? "stale" : current.presence });
  }
  for (const p of previous) {
    if (!result.has(p.id) && runtime.sources?.[p.runtime] === "unavailable")
      result.set(p.id, { ...p, presence: "stale" });
  }
  return [...result.values()].sort((a, b) => b.last_signal_at - a.last_signal_at);
}

export function category(p) {
  if (p.presence === "stale") return "stale";
  if (["failed", "aborted"].includes(p.outcome)) return "failed";
  if (p.activity === "awaiting-input") return "attention";
  if (["failed", "blocked", "interrupted"].includes(p.activity)) return "failed";
  return p.presence === "active" ? "active" : "idle";
}

export function taskFor(p, tasks) {
  if (!p?.task_id) return null;
  return tasks.find((t) => t.id === p.task_id && (t.retryCount || 0) + 1 === p.attempt) || null;
}

export function snapshotGate() {
  let last = 0;
  return (data) => {
    const time = Date.parse(data.generatedAt);
    if (!Number.isFinite(time) || time <= last) return false;
    last = time;
    return true;
  };
}
