// Decorative poses never change runtime activity, task state or progress.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export function workGesture(id, time, activity, { connected = true, reducedMotion = false } = {}) {
  const quiet = { typing: 0, look: 0, nod: 0 };
  if (!connected || reducedMotion) return quiet;
  let seed = 0;
  for (const ch of String(id)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const t = (time + (seed % 113) * 0.37) % 23;
  const pulse = (start, length) =>
    t >= start && t <= start + length ? Math.sin(((t - start) / length) * Math.PI) : 0;
  return {
    typing: ["coding", "debugging", "summarizing"].includes(activity)
      ? clamp(pulse(1, 7) * 3, 0, 1) + clamp(pulse(13, 4) * 2, 0, 1)
      : 0,
    look: ["thinking", "awaiting-input", "blocked"].includes(activity)
      ? pulse(3, 3) * 0.24 - pulse(15, 3) * 0.18
      : 0,
    nod: ["reading", "reviewing", "testing"].includes(activity) ? pulse(6, 4) * 0.09 : 0,
  };
}
export function solveArm(target, side = 1) {
  const length = Math.hypot(target.x, target.y, target.z),
    d = clamp(length, 0.002, 0.5599);
  const direction =
    length > 0.00001
      ? { x: target.x / length, y: target.y / length, z: target.z / length }
      : { x: 0, y: -1, z: 0 };
  const hand = { x: direction.x * d, y: direction.y * d, z: direction.z * d };
  let bend = { x: side * 0.7, y: -0.8, z: -0.15 };
  const dot = bend.x * direction.x + bend.y * direction.y + bend.z * direction.z;
  bend = { x: bend.x - dot * direction.x, y: bend.y - dot * direction.y, z: bend.z - dot * direction.z };
  let norm = Math.hypot(bend.x, bend.y, bend.z);
  if (norm < 0.001) {
    bend = { x: direction.y, y: -direction.x, z: 0 };
    norm = Math.hypot(bend.x, bend.y) || 1;
  }
  const height = Math.sqrt(0.28 * 0.28 - (d * d) / 4);
  return {
    hand,
    elbow: {
      x: hand.x / 2 + (bend.x / norm) * height,
      y: hand.y / 2 + (bend.y / norm) * height,
      z: hand.z / 2 + (bend.z / norm) * height,
    },
  };
}
