// Shared physical anchors for navigation, furniture and camera framing.
export const OFFICE_DOOR = Object.freeze({ x: 19, z: 13 });
export const COVERED_EXIT = Object.freeze({ x: 19, z: 16.5 });
export const CHAIR_OFFSET = 0.91;
export const DINING_TABLES = Array.from({ length: 6 }, (_, i) => ({
  id: `dining:${i}`,
  x: 14.25 + (i % 2) * 4,
  z: 0.0 + Math.floor(i / 2) * 2.8,
  width: 2.55,
  depth: 1,
}));
export function diningSeat(slot) {
  const table = DINING_TABLES[Math.floor(slot / 4) % 6];
  return { x: table.x + (slot % 2 ? 0.58 : -0.58), z: table.z + (slot % 4 < 2 ? 0.96 : -0.96) };
}
export const diningHeading = (slot) => (slot % 4 < 2 ? Math.PI : 0);
export function onOfficeFloor(p) {
  return (
    (p.x >= 20.7 && p.x <= 35.7 && p.z >= -1.7 && p.z <= 12.7) ||
    (p.x >= -29.7 && p.x <= -11.5 && p.z >= -7.7 && p.z <= 11.7) ||
    (p.x >= -11.7 && p.x <= 11.7 && p.z >= -7.7 && p.z <= 7.8) ||
    (p.x >= 11.5 && p.x <= 21 && p.z >= -1.8 && p.z <= 8) ||
    (p.x >= 4 && p.x <= 21 && p.z >= 7.5 && p.z <= 13) ||
    (p.x >= 18.3 && p.x <= 19.7 && p.z >= 12.5 && p.z <= 17)
  );
}
export const CAMERA_AREAS = {
  hq: { x: -0.5, y: -0.85, z: 2.2, span: 14, halfHeight: 11.45, slope: 0.62, angle: 0.35 },
  testing: { x: 0, z: -5.5, span: 5 },
  office: { x: 0, z: 0, span: 14 },
  canteen: { x: 16.5, z: 3, span: 7 },
  lobby: { x: 14, z: 11, span: 9 },
  reviewRoom: { x: -23, z: -3, span: 10 },
  inputRoom: { x: -23, z: 7, span: 10 },
  relax: { x: 30, z: 2, span: 9 },
  nap: { x: 30, z: 9.5, span: 8 },
  overview: { x: 3, y: -1.1, z: 3.8, span: 37, halfHeight: 17.5, angle: 0.24 },
};
export const FIXED_FURNITURE = [
  { id: "reception", x: 8, z: 9, width: 4.2, depth: 1.2 },
  { id: "lobby-bench", x: 13, z: 11.6, width: 3.4, depth: 0.95 },
  { id: "coffee-table", x: 13, z: 10.2, width: 1.45, depth: 0.7 },
  { id: "serving-counter", x: 16.5, z: -1.56, width: 8.2, depth: 0.69 },
  ...[-5, -1, 3].map((z) => ({ id: `shelf:${z}`, x: -11.45, z, width: 0.8, depth: 2 })),
  { id: "lobby-plant", x: 16, z: 11.4, width: 0.8, depth: 0.8 },
  { id: "canteen-plant", x: 20.35, z: 7.15, width: 0.9, depth: 0.9 },
];
export const AGENT_RIG = Object.freeze({
  scale: 1.12,
  hip: 0.56,
  thigh: 0.3,
  shin: 0.48,
  foot: 0.1,
  standingRoot: 0.39,
  seatedRoot: 0.085,
  shoulder: 0.88,
  arm: 0.4,
  typingAngle: -1.7,
});

// Door openings and solid partitions share geometry with the route planner.
export const ROOM_DOORS = [
  { id: "campus-entry", x: 21, z: 4.5, title: "RELAX WING" },
  { id: "relax-entry", x: 24, z: 2, title: "RELAX" },
  { id: "nap-entry", x: 24, z: 9, title: "QUIET" },
  { id: "hall-lobby", x: 11, z: 8, axis: "x", title: "WORK HALL / LOBBY" },
  { id: "west-hall", x: -12, z: 6.3, title: "WEST WING" },
  { id: "review-entry", x: -16, z: -3, title: "REVIEW" },
  { id: "input-entry", x: -16, z: 7, title: "INPUT" },
];
export const ROOM_WALLS = [
  { id: "campus-west-north", x: 21, z: 0.7, width: 0.2, depth: 5.4 },
  { id: "campus-west-south", x: 21, z: 9.3, width: 0.2, depth: 7.4 },
  { id: "campus-east-north", x: 24, z: -0.55, width: 0.2, depth: 2.9 },
  { id: "campus-east-middle", x: 24, z: 5.5, width: 0.2, depth: 4.8 },
  { id: "campus-east-south", x: 24, z: 11.55, width: 0.2, depth: 2.9 },
  { id: "campus-divider", x: 30, z: 6, width: 12, depth: 0.2 },
  { id: "lobby-partition-left", x: 6.95, z: 8, width: 5.9, depth: 0.2, glazed: true },
  { id: "lobby-partition-right", x: 16.55, z: 8, width: 8.9, depth: 0.2, glazed: true },
  { id: "hall-west-north", x: -12, z: -1.4, width: 0.2, depth: 13.2 },
  { id: "hall-west-south", x: -12, z: 7.8, width: 0.2, depth: 0.4 },
  { id: "wing-east-north", x: -16, z: -6.05, width: 0.2, depth: 3.9 },
  { id: "wing-east-middle", x: -16, z: 2, width: 0.2, depth: 7.8 },
  { id: "wing-east-south", x: -16, z: 10.05, width: 0.2, depth: 3.9 },
  { id: "wing-divider", x: -23, z: 2, width: 14, depth: 0.2 },
  // The corridor ends beside the hall; this boundary prevents routes across thin air.
  { id: "hall-extension-edge", x: -12, z: 10, width: 0.2, depth: 4 },
];
export const ROOM_STATIONS = ["reviewRoom", "inputRoom"]
  .flatMap((room) =>
    Array.from({ length: 12 }, (_, i) => ({
      id: `${room}:${i}`,
      room,
      x: -28 + (i % 4) * 3.2,
      z: (room === "reviewRoom" ? -6.2 : 3.8) + Math.floor(i / 4) * 2.8,
      color: room === "reviewRoom" ? "#789ba2" : "#b8a06a",
      title: room === "reviewRoom" ? "Review seat" : "Input seat",
    })),
  )
  .concat(
    [-1.65, 1.65].map((x, i) => ({
      id: "testing:" + i,
      room: "testing",
      x,
      z: -6.4,
      color: "#75bbe5",
      title: "Test lab",
    })),
  );

export const CAMPUS_SEATS = [
  ...[26, 28.2, 31.2, 33.4].map((x, i) => ({
    id: `relax:${i}`,
    room: "relax",
    x,
    z: 1.8,
    kind: "sofa",
    width: 1.05,
    depth: 0.75,
  })),
  ...[26.5, 30].map((x, i) => ({
    id: `relax:${i + 4}`,
    room: "relax",
    x,
    z: 4.7,
    kind: "beanbag",
    width: 1.05,
    depth: 0.85,
  })),
  ...[25.8, 28.4, 31, 33.6].map((x, i) => ({
    id: `nap:${i}`,
    room: "nap",
    x,
    z: 9.6,
    kind: "bed",
    width: 1.6,
    depth: 2.4,
  })),
];
export const facilityApproach = (s) =>
  s.room === "nap" ? { x: s.x, z: s.z - 0.95 } : { x: s.x - 0.85, z: s.z };
export const CAMPUS_FURNITURE = [
  ...CAMPUS_SEATS.map((s) => ({ ...s, z: s.room === "nap" ? s.z + 1 : s.z })),
  ...CAMPUS_SEATS.filter((s) => s.room === "relax").map((s) => ({
    id: `side-table:${s.id}`,
    x: s.x,
    z: s.z - 0.65,
    width: 0.8,
    depth: 0.35,
  })),
  { id: "relax-books", x: 25, z: -1.5, width: 2, depth: 0.6 },
  { id: "relax-drinks", x: 33.8, z: -1.5, width: 2.4, depth: 0.7 },
  ...[
    { x: 35, z: 4.7 },
    { x: 22.4, z: -0.6 },
    { x: 35.1, z: 12 },
  ].map((p, i) => ({ id: `campus-plant:${i}`, ...p, width: 0.85, depth: 0.85 })),
];
