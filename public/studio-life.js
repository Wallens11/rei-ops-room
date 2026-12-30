// Runtime records remain authoritative; this module only stages their visual journeys.
import {
  COVERED_EXIT,
  CHAIR_OFFSET,
  DINING_TABLES,
  FIXED_FURNITURE,
  ROOM_STATIONS,
  ROOM_WALLS,
  ROOM_DOORS,
  OFFICE_DOOR,
  CAMPUS_SEATS,
  CAMPUS_FURNITURE,
  facilityApproach,
  diningSeat,
  diningHeading,
  onOfficeFloor,
} from "./studio-layout.js";
export const ENTRANCE = COVERED_EXIT;
export const loungeSeat = diningSeat;
export const CHAIR_TRAVEL = 0.38;
export const chairTravel = (station) => (station?.room ? 0.6 : CHAIR_TRAVEL);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function assignWorkstation(life, actor, desk) {
  const used = [...life.actors.values()]
    .filter((a) => a !== actor && a.phase !== "leaving")
    .map((a) => a.homeWorkstation || a.workstation)
    .filter(Boolean);
  if (!used.some((p) => distance(p, desk) < 0.1)) return { ...desk };
  const candidates = [];
  // Keep the rear aisle open: a chair on the former z=6.5 row sealed
  // the narrow space beside the lobby partition when someone sat down.
  for (let z = -6.5; z <= 5.5; z += 2.6)
    for (let x = -10.5; x <= 10.5; x += 2.9) {
      if (
        [...ROOM_STATIONS, ...life.stations, ...used].some(
          (p) => Math.abs(p.x - x) < 2.6 && Math.abs(p.z - z) < 2.2,
        )
      )
        continue;
      candidates.push({
        id: `work:${actor.id}:${desk.id}:${x}:${z}`,
        x,
        z,
        color: desk.color,
        title: desk.title,
      });
    }
  candidates.sort((a, b) => distance(a, desk) - distance(b, desk));
  return candidates[0] || null;
}
export const createStudioLife = () => ({
  actors: new Map(),
  available: true,
  stations: [],
  obstacles: [],
  grid: floor,
  layoutKey: "",
});

// Rasterize the same quarter-unit collision rules once per furniture layout.
// Searches are synchronous. Reuse scratch space, never a path or a person's position.
const step = 0.25,
  minX = -29.75,
  minZ = -7.75,
  cols = 269,
  rows = 100;
const point = (i) => ({ x: minX + (i % cols) * step, z: minZ + Math.floor(i / cols) * step });
const cell = (p) =>
  Math.max(0, Math.min(cols - 1, Math.round((p.x - minX) / step))) +
  cols * Math.max(0, Math.min(rows - 1, Math.round((p.z - minZ) / step)));
const floor = Uint8Array.from({ length: cols * rows }, (_, i) => Number(!onOfficeFloor(point(i))));
const parents = new Int32Array(floor.length),
  queue = new Int32Array(floor.length);
function blockCells(grid, stations) {
  for (const s of stations) {
    const rx = s.radius || (s.width || 2.22) / 2 + 0.16,
      rz = s.radius || (s.depth || 1.13) / 2 + 0.12;
    const left = Math.max(0, Math.floor((s.x - rx - minX) / step)),
      right = Math.min(cols - 1, Math.ceil((s.x + rx - minX) / step));
    const top = Math.max(0, Math.floor((s.z - rz - minZ) / step)),
      bottom = Math.min(rows - 1, Math.ceil((s.z + rz - minZ) / step));
    for (let z = top; z <= bottom; z++) {
      for (let x = left; x <= right; x++) {
        const dx = minX + x * step - s.x,
          dz = minZ + z * step - s.z;
        if (s.radius ? Math.hypot(dx, dz) < s.radius : Math.abs(dx) < rx && Math.abs(dz) < rz)
          grid[z * cols + x] = 1;
      }
    }
  }
  return grid;
}
export function routeThroughRoom(start, end, stations) {
  return findPath(start, end, blockCells(floor.slice(), stations));
}
function findPath(start, end, blocked) {
  const first = cell(start),
    last = cell(end);
  parents.fill(-1);
  parents[first] = first;
  queue[0] = first;
  let count = 1;
  function visit(i, from) {
    if (parents[i] === -1 && !blocked[i]) {
      parents[i] = from;
      queue[count++] = i;
    }
  }
  for (let head = 0; head < count && parents[last] === -1; head++) {
    const i = queue[head];
    if (i % cols !== cols - 1) visit(i + 1, i);
    if (i % cols !== 0) visit(i - 1, i);
    if (i + cols < blocked.length) visit(i + cols, i);
    if (i >= cols) visit(i - cols, i);
  }
  if (parents[last] === -1) return [];
  const path = [{ ...end }];
  let next = last;
  for (let i = last; i !== first; i = parents[i]) {
    if (i === last || parents[i] === first || next - i !== i - parents[i]) path.push(point(i));
    next = i;
  }
  return path.reverse();
}
function approach(actor) {
  if (actor.phase !== "leaving" && actor.facilitySeat) return facilityApproach(actor.facilitySeat);
  return actor.phase !== "leaving" && actor.room !== "canteen"
    ? { x: actor.target.x, z: actor.target.z + chairTravel(actor.workstation) }
    : actor.target;
}
function travel(life, actor, target, phase) {
  if (["resting", "working", "relaxing"].includes(actor.phase)) actor.propDelay = 0.7;
  if (actor.seatFacility) actor.departureStage = "wake";
  if (actor.chairDeskId && !actor.departureStage)
    actor.departureStage = actor.sitAmount > 0 ? "roll-out" : "stand";
  actor.target = { ...target };
  actor.phase = phase;
  actor.arrival = 0;
  actor.speed = 0;
  actor.path = findPath(actor.position, approach(actor), life.grid);
  actor.blocked = !actor.path.length && distance(actor.position, target) > 0.05;
}
export const ROOM_STABILITY_SECONDS = 8;
export function roomForRecord(record) {
  if (record.presence === "stale" || record.presence === "unavailable") return "canteen";
  if (record.activity === "testing") return "testing";
  if (record.activity === "awaiting-input") return "inputRoom";
  if (record.explicitIdle) return "relax";
  if (record.pose === "rest") return "canteen";
  if (record.activity === "reviewing") return "reviewRoom";
  return "office";
}
function commitRoom(life, a, room) {
  const facilityUsed = new Set(
    [...life.actors.values()].filter((b) => b !== a).flatMap((b) => [b.facilitySeat?.id, b.seatFacility?.id]),
  );
  const facility = ["relax", "nap"].includes(room)
    ? CAMPUS_SEATS.find((s) => s.room === room && !facilityUsed.has(s.id))
    : null;
  if (["relax", "nap"].includes(room) && !facility) {
    a.roomFull = true;
    return false;
  }
  const used = new Set(
    [...life.actors.values()]
      .filter((b) => b !== a)
      .flatMap((b) => [b.workstation?.id, b.seatWorkstation?.id]),
  );
  const workstation =
    room === "office" || room === "canteen" || facility
      ? a.homeWorkstation
      : ROOM_STATIONS.find((s) => s.room === room && !used.has(s.id));
  if (!workstation) {
    a.roomFull = true;
    return false;
  }
  a.facilitySeat = facility;
  a.roomFull = false;
  a.room = room;
  a.workstation = workstation;
  a.candidateRoom = null;
  a.roomDwell = 0;
  return true;
}
function reconcileJourney(life, a, force = false) {
  const rest = a.room === "canteen";
  const target = a.pendingExit
    ? ENTRANCE
    : a.facilitySeat
      ? { x: a.facilitySeat.x, z: a.facilitySeat.z }
      : rest
        ? loungeSeat(a.seat)
        : a.workstation
          ? { x: a.workstation.x, z: a.workstation.z + CHAIR_OFFSET }
          : null;
  if (!target) {
    a.blocked = true;
    return;
  }
  const phase = a.pendingExit ? "leaving" : a.added ? "entering" : rest ? "to-rest" : "to-work";
  if (
    force ||
    a.added ||
    (a.pendingExit && a.phase !== "leaving") ||
    (!a.pendingExit && a.phase === "leaving") ||
    distance(target, a.target) > 0.01
  )
    travel(life, a, target, phase);
  a.added = false;
}
export function syncStudioLife(life, records, stations, { available = true, departures = null } = {}) {
  life.available = available;
  if (!available) {
    for (const a of life.actors.values()) {
      a.idleSince = null;
      a.idleSignalAt = null;
      a.idleSeconds = 0;
      if (a.candidateRoom === "nap") {
        a.candidateRoom = null;
        a.roomDwell = 0;
      }
    }
    return;
  }
  const layoutKey = JSON.stringify(stations.map((s) => [s.id, s.x, s.z])),
    changed = layoutKey !== life.layoutKey;
  life.stations = stations;
  life.layoutKey = layoutKey;
  const ids = new Set(records.map((r) => r.id));
  for (const actor of life.actors.values())
    if (!ids.has(actor.id)) {
      // Expiry or eviction from the bounded observation window is not a session close.
      if (departures && !departures.includes(actor.id) && !actor.pendingExit) {
        life.actors.delete(actor.id);
        continue;
      }
      actor.pendingExit = true;
      actor.candidateRoom = null;
    }
  for (const record of records) {
    let actor = life.actors.get(record.id);
    const added = !actor;
    if (!actor && record.presence === "stale") continue;
    if (!actor) {
      let seat = 0;
      while ([...life.actors.values()].some((a) => !a.pendingExit && a.seat === seat)) seat++;
      actor = {
        id: record.id,
        record,
        seat,
        position: { ...ENTRANCE },
        target: { ...ENTRANCE },
        phase: "entering",
        path: [],
        heading: Math.PI,
        speed: 0,
        clock: seat * 0.73,
        arrival: 0,
        entryDelay: Math.min(seat * 0.45, 6),
        sitAmount: 0,
        posture: "standing",
        chairPull: 0,
        chairDeskId: null,
        seatBase: null,
        departureStage: null,
        room: "office",
        roomDwell: 0,
      };
      life.actors.set(record.id, actor);
    }
    const returning = actor.phase === "leaving";
    if (returning) {
      let seat = 0;
      while ([...life.actors.values()].some((a) => a !== actor && !a.pendingExit && a.seat === seat)) seat++;
      actor.seat = seat;
    }
    const desk = stations.find((s) => s.id === record.zone);
    if (!desk) continue;
    if (added || returning || changed || actor.record.zone !== record.zone)
      actor.homeWorkstation = assignWorkstation(life, actor, desk);
    if (actor.room === "office" || actor.room === "canteen") actor.workstation = actor.homeWorkstation;
    actor.record = record;
    actor.pendingExit = false;
    actor.added = added;
    if (["stale", "unavailable"].includes(record.presence)) {
      actor.idleSince = null;
      actor.idleSignalAt = null;
      actor.idleSeconds = 0;
      actor.candidateRoom = null;
      actor.roomDwell = 0;
      continue;
    }
    const ts = Number(record.idleObservedAt ?? record.lastSignalAt);
    if (actor.idleEpoch !== (record.idleTurnEndedAt ?? null)) {
      actor.idleSince = null;
      actor.idleSignalAt = null;
      actor.idleSeconds = 0;
      actor.idleEpoch = record.idleTurnEndedAt ?? null;
    }
    if (!record.explicitIdle || !Number.isFinite(ts) || !(record.idleObservedAt ?? record.lastSignalAt)) {
      actor.idleSince = null;
      actor.idleSignalAt = null;
      actor.idleSeconds = 0;
    } else if (ts !== actor.idleSignalAt) {
      if (actor.idleSignalAt == null || ts <= actor.idleSignalAt || ts - actor.idleSignalAt > 45)
        actor.idleSince = ts;
      actor.idleSignalAt = ts;
      actor.idleSeconds = Math.max(0, ts - actor.idleSince);
    }
    const desired = record.explicitIdle && actor.idleSeconds >= 180 ? "nap" : roomForRecord(record);
    if (actor.room === "nap" && desired !== "nap") {
      // Waking is mandatory when idle eligibility ends, even if the requested
      // room is full. The reserved home desk is a safe temporary destination.
      if (!commitRoom(life, actor, desired)) {
        commitRoom(life, actor, "office");
        actor.roomFull = true;
      }
      reconcileJourney(life, actor);
    }
    if (added) commitRoom(life, actor, desired);
    if (desired === actor.room) {
      actor.candidateRoom = null;
      actor.roomDwell = 0;
      actor.roomFull = false;
    } else if (desired !== actor.candidateRoom) {
      actor.candidateRoom = desired;
      actor.roomDwell = 0;
    }
  }
  if (changed)
    for (const a of life.actors.values()) {
      const canonical = stations.find((s) => s.id === a.homeWorkstation?.id);
      if (canonical) {
        a.homeWorkstation = { ...canonical };
        if (["office", "canteen"].includes(a.room)) a.workstation = a.homeWorkstation;
      }
    }
  const workstations = [...life.actors.values()]
    .flatMap((a) => [a.homeWorkstation, a.workstation, a.seatWorkstation])
    .filter(Boolean);
  const obstacles = [
    ...stations,
    ...workstations,
    ...CAMPUS_FURNITURE,
    ...ROOM_STATIONS,
    ...ROOM_STATIONS.map((s) => ({
      id: `chair:${s.id}`,
      x: s.x,
      z: s.z + CHAIR_OFFSET,
      width: 0.65,
      depth: 0.45,
    })),
    ...ROOM_WALLS,
    ...DINING_TABLES,
    ...FIXED_FURNITURE,
  ];
  const geometryKey = (s) => JSON.stringify([s.x, s.z, s.width || 2.22, s.depth || 1.13]);
  const physicalObstacles = [...new Map(obstacles.map((s) => [geometryKey(s), s])).values()];
  const obstacleKey = JSON.stringify(physicalObstacles.map(geometryKey).sort()),
    routesChanged = obstacleKey !== life.obstacleKey;
  if (routesChanged) life.grid = blockCells(floor.slice(), physicalObstacles);
  life.obstacles = physicalObstacles;
  life.obstacleKey = obstacleKey;
  for (const a of life.actors.values())
    if (!["stale", "unavailable"].includes(a.record.presence) || a.pendingExit)
      reconcileJourney(
        life,
        a,
        changed ||
          (routesChanged &&
            !a.chairDeskId &&
            !["working", "resting", "relaxing", "sleeping"].includes(a.phase)),
      );
}
// Local separation and bounded replanning; yielding is a visual posture, never a runtime blocker.
function clearSegment(life, start, end) {
  const count = Math.ceil(distance(start, end) / 0.1);
  for (let i = 1; i <= count; i++) {
    const p = { x: start.x + ((end.x - start.x) * i) / count, z: start.z + ((end.z - start.z) * i) / count };
    if (
      !onOfficeFloor(p) ||
      life.obstacles.some(
        (s) =>
          Math.abs(p.x - s.x) < (s.width || 2.22) / 2 + 0.16 &&
          Math.abs(p.z - s.z) < (s.depth || 1.13) / 2 + 0.12,
      )
    )
      return false;
  }
  return true;
}
function trafficBlocker(life, actor, next) {
  if (next.z >= 14.4) return null;
  return [...life.actors.values()].find(
    (other) =>
      other !== actor &&
      other.entryDelay <= 0 &&
      other.position.z < 14.4 &&
      distance(next, other.position) < 0.64 &&
      (actor.position.z >= 14.4 ||
        distance(next, other.position) < distance(actor.position, other.position) - 0.00001),
  );
}
function passingStep(life, a, blocker, direction, step) {
  const gap = distance(a.position, blocker.position);
  if (gap < 0.001) return null;
  const nx = (a.position.x - blocker.position.x) / gap,
    nz = (a.position.z - blocker.position.z) / gap;
  const dot = direction.x * nx + direction.z * nz;
  let x = direction.x - nx * Math.min(0, dot),
    z = direction.z - nz * Math.min(0, dot);
  let length = Math.hypot(x, z);
  if (length < 0.1) {
    x = -nz;
    z = nx;
    length = 1;
  }
  const next = { x: a.position.x + (x / length) * step, z: a.position.z + (z / length) * step };
  return !trafficBlocker(life, a, next) && clearSegment(life, a.position, next) ? next : null;
}
function giveWay(life, a, dt) {
  a.speed = 0;
  a.posture = "giving-way";
  a.trafficWait = (a.trafficWait || 0) + dt;
  if (a.trafficWait < 0.3 || a.trafficCooldown > 0 || life.trafficBudget <= 0) return;
  life.trafficBudget--;
  a.trafficCooldown = 1.2;
  const people = [...life.actors.values()].filter((b) => b !== a && b.entryDelay <= 0 && b.position.z < 14.4);
  const crowd = people.map((b) => ({ x: b.position.x, z: b.position.z, radius: 0.66 }));
  const route = findPath(a.position, approach(a), blockCells(life.grid.slice(), crowd));
  if (route.length) {
    a.path = route;
    return;
  }
  // A crowded junction can have no complete route. Back into a clear pocket first,
  // so another person can pass; keep the real destination and runtime record intact.
  const clearance = (p) => Math.min(...people.map((b) => distance(p, b.position)));
  const pockets = [];
  for (const radius of [0.75, 1.25, 1.75])
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4,
        p = { x: a.position.x + Math.cos(angle) * radius, z: a.position.z + Math.sin(angle) * radius };
      if (clearance(p) < clearance(a.position) + 0.15 || !clearSegment(life, a.position, p)) continue;
      let safe = true;
      for (let n = 1; n <= 16; n++) {
        const sample = {
          x: a.position.x + ((p.x - a.position.x) * n) / 16,
          z: a.position.z + ((p.z - a.position.z) * n) / 16,
        };
        if (trafficBlocker(life, a, sample)) {
          safe = false;
          break;
        }
      }
      if (safe) pockets.push({ p, score: clearance(p) - distance(p, approach(a)) * 0.03 });
    }
  pockets.sort((x, y) => y.score - x.score);
  for (const { p } of pockets) {
    const onward = findPath(p, approach(a), life.grid);
    if (onward.length) {
      a.path = [p, ...onward];
      break;
    }
  }
}
function walkSpeed(a) {
  let speed = 2.2;
  if ([...ROOM_DOORS, OFFICE_DOOR].some((d) => distance(a.position, d) < 1.5)) speed = 1.2;
  const next = a.path[0],
    after = a.path[1];
  if (next && after) {
    const dx = next.x - a.position.x,
      dz = next.z - a.position.z,
      bx = after.x - next.x,
      bz = after.z - next.z;
    const dot = (dx * bx + dz * bz) / (Math.hypot(dx, dz) * Math.hypot(bx, bz) || 1);
    if (dot < 0.7) speed = Math.min(speed, Math.max(0.55, distance(a.position, next) * 2));
  }
  return Math.min(speed, Math.max(0.35, distance(a.position, approach(a)) * 3));
}
export function stepStudioLife(life, dt, { connected = true, reducedMotion = false } = {}) {
  if (!connected || !life.available) {
    for (const a of life.actors.values()) {
      a.idleSince = null;
      a.idleSignalAt = null;
      a.idleSeconds = 0;
      if (a.candidateRoom === "nap") {
        a.candidateRoom = null;
        a.roomDwell = 0;
      }
    }
    return false;
  }
  dt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  let moving = false;
  life.trafficBudget = 1;
  for (const [id, a] of life.actors) {
    if (["stale", "unavailable"].includes(a.record.presence) && !a.pendingExit) continue;
    a.clock += dt;
    a.trafficCooldown = Math.max(0, (a.trafficCooldown || 0) - dt);
    if (a.candidateRoom && !a.pendingExit) {
      a.roomDwell += dt;
      moving = true;
      if (a.roomDwell >= ROOM_STABILITY_SECONDS && commitRoom(life, a, a.candidateRoom))
        reconcileJourney(life, a);
    }
    if (a.entryDelay > 0 && !reducedMotion) {
      a.entryDelay = Math.max(0, a.entryDelay - dt);
      moving = true;
      continue;
    }
    if (reducedMotion) a.entryDelay = 0;
    if (["working", "resting", "relaxing", "sleeping"].includes(a.phase) || (a.blocked && !a.departureStage))
      continue;
    if (reducedMotion) {
      a.propDelay = 0;
      a.departureStage = null;
      a.chairPull = 0;
      a.chairDeskId = null;
      a.seatWorkstation = null;
      a.seatBase = null;
      a.seatFacility = null;
      a.recline = 0;
    }
    if (a.propDelay > 0) {
      a.propDelay = Math.max(0, a.propDelay - dt);
      a.posture =
        a.chairDeskId ||
        (a.seatFacility?.room === "relax" && [1, 3, 5].includes(Number(a.seatFacility.id.split(":")[1])))
          ? "putting-item-down"
          : "putting-cup-down";
      moving = true;
      continue;
    }
    if (a.departureStage) {
      moving = true;
      if (a.departureStage === "wake") {
        if ((a.recline || 0) > 0) {
          a.posture = "waking-up";
          a.recline = Math.max(0, a.recline - dt * 0.8);
          continue;
        }
        if (a.sitAmount > 0) {
          a.posture = "standing-up";
          a.sitAmount = Math.max(0, a.sitAmount - dt * 1.5);
          continue;
        }
        const exit = facilityApproach(a.seatFacility),
          d = distance(a.position, exit),
          fraction = Math.min(1, (dt * 1.2) / (d || 1));
        const next = {
          x: a.position.x + (exit.x - a.position.x) * fraction,
          z: a.position.z + (exit.z - a.position.z) * fraction,
        };
        if (trafficBlocker(life, a, next)) {
          a.posture = "giving-way";
          continue;
        }
        a.posture = "stepping-away";
        a.position = next;
        if (d < 0.03) {
          a.seatFacility = null;
          a.departureStage = null;
          a.path = findPath(a.position, approach(a), life.grid);
          a.blocked = !a.path.length && distance(a.position, approach(a)) > 0.05;
        }
        continue;
      } else if (a.departureStage === "roll-out") {
        const pull = Math.min(1, a.chairPull + dt * 2),
          next = { x: a.seatBase.x, z: a.seatBase.z + chairTravel(a.seatWorkstation) * pull };
        if (trafficBlocker(life, a, next)) {
          a.posture = "giving-way";
          continue;
        }
        a.posture = "rolling-out";
        a.chairPull = pull;
        a.position = next;
        if (a.chairPull >= 1) a.departureStage = "stand";
      } else if (a.departureStage === "stand") {
        a.posture = "standing-up";
        a.sitAmount = Math.max(0, a.sitAmount - dt * 2);
        if (a.sitAmount <= 0) a.departureStage = "push";
      } else {
        a.posture = "pushing-chair";
        a.chairPull = Math.max(0, a.chairPull - dt * 2);
        if (a.chairPull <= 0) {
          a.departureStage = null;
          a.chairDeskId = null;
          a.seatWorkstation = null;
          a.seatBase = null;
          a.path = findPath(a.position, approach(a), life.grid);
          a.blocked = !a.path.length && distance(a.position, approach(a)) > 0.05;
        }
      }
      continue;
    }
    if (a.path.length && a.sitAmount > 0 && !reducedMotion) {
      a.sitAmount = Math.max(0, a.sitAmount - dt * 2.5);
      a.posture = "standing-up";
      moving = true;
      continue;
    }
    if (a.path.length) {
      a.sitAmount = 0;
      a.posture = "walking";
    }
    if (reducedMotion) {
      a.position = { ...a.target };
      a.path = [];
      a.blocked = false;
    }
    let remaining = dt * (a.speed = Math.min(walkSpeed(a), a.speed + dt * 4));
    while (a.path.length && remaining > 0) {
      const next = a.path[0],
        d = distance(a.position, next);
      if (d < 0.001) {
        a.path.shift();
        continue;
      }
      const step = Math.min(d, remaining);
      const dx = next.x - a.position.x,
        dz = next.z - a.position.z;
      let candidate = { x: a.position.x + (dx / d) * step, z: a.position.z + (dz / d) * step };
      const blocker = trafficBlocker(life, a, candidate);
      if (blocker) {
        const passing =
          a.position.z < 14.4 ? passingStep(life, a, blocker, { x: dx / d, z: dz / d }, step) : null;
        if (passing) {
          a.heading = Math.atan2(passing.x - a.position.x, passing.z - a.position.z);
          a.position = passing;
          remaining = 0;
          giveWay(life, a, dt);
          a.posture = "walking";
          break;
        }
        // Do not deadlock on a tiny grid alignment step when the next segment is clear.
        if (d < 0.3 && a.path[1] && clearSegment(life, a.position, a.path[1])) {
          a.path.shift();
          continue;
        }
        giveWay(life, a, dt);
        break;
      }
      a.heading = Math.atan2(dx, dz);
      a.position = candidate;
      remaining -= step;
      if (step === d) {
        a.path.shift();
        a.trafficWait = 0;
      }
    }
    if (!a.path.length) {
      a.speed = 0;
      a.arrival += dt;
      if (a.phase === "leaving") {
        if (a.arrival >= 0.6 || reducedMotion) life.actors.delete(id);
        else moving = true;
      } else {
        if (a.facilitySeat) {
          a.heading = Math.PI;
          a.seatFacility = { ...a.facilitySeat };
          const start = facilityApproach(a.facilitySeat),
            sit = reducedMotion ? 1 : Math.min(1, a.sitAmount + dt * 1.2);
          const next = {
            x: start.x + (a.target.x - start.x) * sit,
            z: start.z + (a.target.z - start.z) * sit,
          };
          if (!reducedMotion && trafficBlocker(life, a, next)) {
            a.posture = "giving-way";
            moving = true;
            continue;
          }
          a.position = next;
          a.sitAmount = sit;
          a.posture = "sitting-down";
          if (sit < 1) {
            moving = true;
            continue;
          }
          if (a.room === "nap") {
            a.recline = reducedMotion ? 1 : Math.min(1, (a.recline || 0) + dt * 0.65);
            a.posture = a.recline < 1 ? "lying-down" : "asleep";
            if (a.recline < 1) {
              moving = true;
              continue;
            }
            a.phase = "sleeping";
          } else {
            a.phase = "relaxing";
            a.posture = "seated";
          }
          continue;
        }
        const working = a.room !== "canteen";
        a.heading = working ? Math.PI : diningHeading(a.seat);
        if (working && !reducedMotion) {
          a.chairDeskId = a.workstation.id;
          a.seatWorkstation = { ...a.workstation };
          a.seatBase = { ...a.target };
          if (a.arrival < 0.3) {
            a.posture = "aligning-chair";
            moving = true;
            continue;
          }
          if (a.arrival < 0.8) {
            a.posture = "pulling-chair";
            a.chairPull = Math.min(1, (a.arrival - 0.3) / 0.5);
            moving = true;
            continue;
          }
          if (a.sitAmount < 1) {
            a.chairPull = 1;
            a.sitAmount = Math.min(1, a.sitAmount + dt * 1.8);
            a.posture = "sitting-down";
            moving = true;
            continue;
          }
          const pull = Math.max(0, a.chairPull - dt * 1.8),
            next = { x: a.target.x, z: a.target.z + chairTravel(a.seatWorkstation) * pull };
          if (trafficBlocker(life, a, next)) {
            a.posture = "giving-way";
            moving = true;
            continue;
          }
          a.chairPull = pull;
          a.position = next;
          a.posture = a.chairPull > 0 ? "rolling-in" : "seated";
          if (a.chairPull > 0) {
            moving = true;
            continue;
          }
        } else {
          a.sitAmount = reducedMotion ? 1 : Math.min(1, a.sitAmount + dt * 2);
          a.posture = a.sitAmount >= 1 ? "seated" : "sitting-down";
          if (working) {
            a.chairDeskId = a.workstation.id;
            a.seatWorkstation = { ...a.workstation };
            a.seatBase = { ...a.target };
          }
        }
        if (a.sitAmount >= 1) a.phase = working ? "working" : "resting";
        else moving = true;
      }
    } else moving = true;
  }
  return moving;
}

export function describeJourney(actor) {
  if (!actor) return "";
  const names = {
    testing: "Test lab",
    office: "Work hall",
    reviewRoom: "Review room",
    inputRoom: "Input lounge",
    canteen: "Shokudo",
    relax: "Relax lounge",
    nap: "Nap room · symbolic rest",
  };
  const destination = names[actor.room] || "Office";
  const position =
    actor.phase === "leaving"
      ? "Heading to exit"
      : ["working", "resting", "relaxing", "sleeping"].includes(actor.phase)
        ? destination
        : `Heading to ${destination.toLowerCase()}`;
  return `${position}${actor.roomFull ? " · Destination full, staying at current seat" : actor.candidateRoom ? " · Room move waits for stable activity" : ""}`;
}

export function stepRoomDoor(door, actors, dt, { connected = true, reducedMotion = false } = {}) {
  if (!connected) return false;
  const target = actors.some((a) => distance(a.position, door) < 4) ? 1 : 0;
  door.opening += (target - door.opening) * (reducedMotion ? 1 : 1 - Math.exp(-Math.max(0, dt) * 7));
  return Math.abs(target - door.opening) > 0.005;
}
