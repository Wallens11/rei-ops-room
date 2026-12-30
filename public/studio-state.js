import { ROOM_LAYOUT } from "./room-layout.js";

const PALETTE = {
  frontend: "#8fb9bd",
  backend: "#9eb79a",
  database: "#d0af75",
  review: "#d79c85",
  lab: "#b2a5c7",
};
export function studioPosition({ x, y } = {}) {
  return {
    x: Number.isFinite(x) ? Math.max(-4.6, Math.min(4.6, (x - 322) / 52)) : 0,
    z: Number.isFinite(y) ? Math.max(-2.7, Math.min(2.7, (y - 216) / 38)) : 0,
  };
}

export function buildStudioState(data = {}, zones = []) {
  const stations = Object.values(ROOM_LAYOUT.zones).map((zone) => {
    const observed = data.scene?.desk_occupancy?.find((item) => item.zone_id === zone.id);
    const position = zones.find((item) => item.id === zone.id) || zone.origin;
    const physical = studioPosition(position);
    return {
      id: zone.id,
      title: zone.title,
      color: PALETTE[zone.id],
      x: physical.x * 1.8,
      z: physical.z * 1.8,
      focused: (data.scene?.active_zone?.id ?? data.room?.focus_zone) === zone.id,
      occupancy: Number.isFinite(observed?.count) ? Math.max(0, observed.count) : null,
      state: observed?.state || "unobserved",
    };
  });
  const agents = (Array.isArray(data.agents) ? data.agents : [])
    .filter(
      (agent) =>
        agent &&
        stations.some(
          (zone) =>
            zone.id === (agent.assigned_zone === "between_zones" ? agent.home_zone : agent.assigned_zone),
        ),
    )
    .map((agent) => {
      const zone = agent.assigned_zone === "between_zones" ? agent.home_zone : agent.assigned_zone;
      const inactive =
        ["stale", "waiting", "completed", "unavailable"].includes(agent.presence) ||
        ["idle", "waiting"].includes(agent.activity);
      const attention =
        agent.presence !== "stale" &&
        (agent.presence === "blocked" || ["blocked", "awaiting-input"].includes(agent.activity));
      const pose = attention
        ? "think"
        : inactive
          ? "rest"
          : {
              coding: "type",
              working: "type",
              assigned: "think",
              debugging: "type",
              testing: "inspect",
              reviewing: "read",
              reading: "read",
              thinking: "think",
              summarizing: "read",
              moving: "walk",
              gathering: "stand",
            }[agent.activity] || "inspect";
      const idleSignal =
        agent.activity === "idle" ||
        (agent.presence === "completed" && (!agent.activity || agent.activity === "waiting"));
      const observation = agent.runtime_observation,
        generated = data.studio_runtime?.generated_at;
      const observationAge =
        Number.isFinite(generated) && Number.isFinite(observation?.observed_at)
          ? generated - observation.observed_at
          : null;
      const verifiedObservation =
        observation?.state === agent.activity &&
        observationAge !== null &&
        observationAge >= 0 &&
        observationAge <= 30;
      const observedIdle =
        verifiedObservation &&
        observation.state === "idle" &&
        Number.isFinite(observation.turn_ended_at) &&
        observation.turn_ended_at <= observation.observed_at;
      const explicitIdle =
        idleSignal &&
        agent.presence !== "stale" &&
        !attention &&
        !["stale", "unavailable"].includes(agent.presence) &&
        (observedIdle ||
          (Number.isFinite(agent.signal_age_seconds) &&
            agent.signal_age_seconds >= 0 &&
            agent.signal_age_seconds <=
              (agent.activity === "idle" && agent.presence === "completed" ? 90 : 30)));
      return {
        explicitIdle,
        id: agent.id,
        name: agent.display_name || "Agent",
        zone,
        activity: attention
          ? agent.activity || "blocked"
          : explicitIdle
            ? "idle"
            : inactive
              ? "waiting"
              : agent.activity || "idle",
        pose,
        presence: explicitIdle
          ? agent.presence === "completed"
            ? "completed"
            : "waiting"
          : agent.presence || (inactive ? "waiting" : "active"),
        task: agent.task || "",
        repo: agent.repo || "",
        runtime: agent.runtime || "",
        source: agent.source || (data.demo ? "Simulated QA data" : ""),
        lastSignalAt: agent.last_signal_at ?? null,
        observationAge: verifiedObservation ? observationAge : null,
        idleObservedAt: observedIdle ? observation.observed_at : null,
        idleTurnEndedAt: observedIdle ? observation.turn_ended_at : null,
        age: agent.signal_age_seconds ?? null,
        color:
          agent.runtime === "codex" ? "#9373ef" : agent.runtime === "claude-code" ? "#ed8152" : PALETTE[zone],
      };
    });
  return { stations, agents };
}
