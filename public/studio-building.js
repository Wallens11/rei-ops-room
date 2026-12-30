import { studioFloor } from "./studio-art.js";
import {
  DINING_TABLES,
  diningSeat,
  diningHeading,
  OFFICE_DOOR,
  ROOM_WALLS,
  ROOM_DOORS,
  CAMPUS_SEATS,
} from "./studio-layout.js";

export function buildOffice({ box, cylinder, plant, label, group, glass, sphere, windows, screenSurface }) {
  // Continuous floor plate: a work hall, shokudo, lobby and covered exit.
  box(24, 0.45, 16, 0, -0.25, 0, "#343d34");
  const floor = box(24, 16, 0.1, 0, 0.05, 0, "#483040");
  floor.rotation.x = -Math.PI / 2;
  screenSurface(floor, 1536, 1024).paint("walnut", studioFloor);
  box(9.2, 0.45, 10.2, 16.5, -0.25, 3, "#343d34");
  box(9, 0.1, 10, 16.5, 0.03, 3, "#bdbba5");
  for (let z = -1.5; z < 8; z += 1)
    for (let x = 12.5; x < 21; x += 1)
      box(0.97, 0.018, 0.97, x, 0.1, z, Math.round(x + z) % 2 ? "#b6b2ad" : "#aaa6a1");
  box(17.2, 0.45, 5.2, 12.5, -0.25, 10.5, "#343d34");
  box(17, 0.1, 5, 12.5, 0.02, 10.5, "#a6aaa0");
  // Full-height glazing, bronze reveals and the clock column on level 03.
  box(24, 4.2, 0.2, 0, 2.1, -8, "#182039");
  box(24.2, 0.19, 0.56, 0, 4.24, -8, "#343e59");
  box(24, 0.085, 0.14, 0, 4.07, -7.72, "#ffcd8c");
  for (const [x, w] of [
    [-8.6, 5.7],
    [-2.75, 5.2],
    [4.25, 4.55],
    [9.15, 4.65],
  ]) {
    windows.push(box(w, 3.35, 0.05, x, 2.1, -7.84, "#394161"));
    for (const t of [-0.5, 0, 0.5]) box(t === 0 ? 0.065 : 0.13, 3.6, 0.19, x + t * w, 2.04, -7.73, "#414764");
    box(w, 0.075, 0.14, x, 3.26, -7.76, "#242b42");
    box(w, 0.35, 0.54, x, 0.32, -7.59, "#303b51");
    box(w, 0.07, 0.53, x, 0.52, -7.57, "#b58257");
    plant(x + w * 0.34, -7.49, 0.88, undefined, 0.56);
  }
  for (let i = 0; i < 9; i++) box(0.118, 4, 0.16, 0.17 + i * 0.2, 2.05, -7.88, "#a77853");
  label("TEST LAB", 3, 0.59, -1.95, 3.67, -7.57, undefined, "#a5f8fb", "#172741");
  box(6.28, 0.021, 3.0, 0, 0.115, -5.85, "#90b2bd");
  box(6.14, 0.015, 2.86, 0, 0.134, -5.85, "#344758");
  label("03   /   ENGINEERING", 5.15, 0.59, -8.55, 3.67, -7.57, undefined, "#fff0d9", "#1b243d");
  // Storage and a quiet collaboration area stay out of the walking aisles.
  for (const z of [-5, -1, 3]) {
    box(0.65, 2.3, 1.9, -11.48, 1.2, z, "#535544");
    for (let r = 0; r < 3; r++) {
      box(0.76, 0.08, 2, -11.42, 0.45 + r * 0.68, z, "#c1a17c");
      for (let b = 0; b < 6; b++)
        box(
          0.56,
          0.37,
          0.14,
          -11.4,
          0.68 + r * 0.68,
          z - 0.7 + b * 0.25,
          ["#a5ad93", "#b68169", "#bdb096"][b % 3],
        );
    }
  }
  plant(-10.8, 7, 0.95);
  plant(10.7, -6.8, 1.25);
  // A connected west wing. Low partitions keep seated people visible from above.
  box(18, 0.45, 20, -21, -0.25, 2, "#343d34");
  box(4, 0.1, 20, -14, 0.02, 2, "#687687");
  box(14, 0.1, 10, -23, 0.02, -3, "#566c79");
  box(14, 0.1, 10, -23, 0.02, 7, "#98816a");
  for (let z = -7.5; z < 12; z += 1) box(0.09, 0.015, 0.48, -14, 0.085, z, "#d3cdb6");
  box(18, 4.2, 0.2, -21, 2.1, -8, "#222c44");
  box(18.1, 0.19, 0.56, -21, 4.24, -8, "#343e59");
  for (const x of [-27, -19, -14]) {
    windows.push(box(x === -14 ? 3.6 : 4.5, 3.32, 0.05, x, 2.1, -7.84, "#394161"));
    box(0.07, 3.4, 0.18, x, 2.1, -7.73, "#414764");
  }
  for (let i = 0; i < 9; i++) box(0.14, 4, 0.25, -24.6 + i * 0.45, 2.07, -7.82, "#9b745a");
  box(0.2, 1.1, 20, -30, 0.55, 2, "#64776a");
  box(18, 1.1, 0.2, -21, 0.55, 12, "#434b66");
  label("REVIEW / 読む", 4.75, 0.85, -23, 2.75, -7.58);
  // Room names on low signboards face the overview camera.
  box(5, 1, 0.12, -23, 1.65, 2.02, "#776d51");
  label("INPUT / 返答待ち", 4.8, 0.55, -23, 1.7, 2.1);
  for (const w of ROOM_WALLS) {
    const height = w.glazed ? 2.5 : w.id.startsWith("hall-west") ? 3.5 : 1.1;
    if (w.glazed) {
      box(w.width, 0.3, w.depth, w.x, 0.15, w.z, "#424f61");
      glass(w.width, 2.15, 0.06, w.x, 1.375, w.z);
      for (const x of [w.x - w.width / 2, w.x, w.x + w.width / 2])
        box(0.055, 2.5, 0.1, x, 1.25, w.z, "#a8b6a7");
    } else box(w.width, height, w.depth, w.x, height / 2, w.z, "#424f61");
    box(w.width + 0.06, 0.09, w.depth + 0.04, w.x, height + 0.04, w.z, "#c1baa1");
  }
  const roomDoors = ROOM_DOORS.map((d) => {
    const frame = group();
    frame.position.set(d.x, 0, d.z);
    frame.rotation.y = d.axis === "x" ? Math.PI / 2 : 0;
    for (const z of [-1.1, 1.1]) box(0.16, 2.5, 0.12, 0, 1.25, z, "#d0bea0", frame);
    box(0.18, 0.12, 2.3, 0, 2.54, 0, "#d0bea0", frame);
    const panel = group();
    frame.add(panel);
    if (d.id === "hall-lobby") {
      box(2.4, 0.12, 0.5, d.x, 0.09, d.z, "#b8ac89");
      label(d.title, 2.65, 0.38, d.x, 2.9, d.z + 0.12);
    }
    glass(0.055, 2.3, 2.08, 0, 1.2, 0, panel);
    box(0.08, 2.3, 0.045, 0, 1.2, -1.02, "#9cb3a4", panel);
    box(0.08, 0.06, 2.08, 0, 2.33, 0, "#9cb3a4", panel);
    box(0.08, 0.35, 0.055, 0.05, 1.1, -0.7, "#e6d6b6", panel);
    return { ...d, panel, opening: 0 };
  });
  // A compact daylit rest wing; facilities correspond to observed idle states only.
  box(15, 0.45, 15, 28.5, -0.25, 5.5, "#343d34");
  box(3, 0.1, 15, 22.5, 0.03, 5.5, "#858892");
  box(12, 0.1, 8, 30, 0.03, 2, "#d4c4a5");
  box(12, 0.1, 7, 30, 0.03, 9.5, "#a7b7ae");
  box(15, 2.8, 0.2, 28.5, 1.4, -2, "#36485e");
  box(0.2, 1.1, 15, 36, 0.55, 5.5, "#434b66");
  box(15, 1.1, 0.2, 28.5, 0.55, 13, "#434b66");
  for (const x of [27, 31, 34.5]) {
    glass(2.6, 1.75, 0.07, x, 1.65, -1.87);
    box(2.7, 0.1, 0.3, x, 0.77, -1.78, "#e0ca9e");
  }
  label("REI / RELAX", 4, 0.55, 29.5, 2.45, -1.84);
  label("QUIET / NAP", 3.2, 0.5, 29.5, 1.65, 6.1);
  box(2, 1.5, 0.5, 25, 0.85, -1.5, "#b9976c");
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 7; i++)
      box(0.14, 0.42, 0.35, 24.2 + i * 0.25, 0.55 + r * 0.62, -1.4, ["#c28570", "#80a8b0", "#dbc079"][i % 3]);
  box(2.4, 0.9, 0.65, 33.8, 0.53, -1.5, "#b9976c");
  box(0.5, 0.7, 0.4, 34.25, 1.32, -1.45, "#788f94");
  label("WATER / TEA", 1.4, 0.2, 33.7, 1.05, -1.13);
  for (const [x, z] of [
    [35, 4.7],
    [22.4, -0.6],
    [35.1, 12],
  ])
    plant(x, z, 0.85);
  const loungeMugs = [];
  for (const s of CAMPUS_SEATS) {
    if (s.room === "nap") {
      box(1.6, 0.48, 2.4, s.x, 0.35, s.z + 1, "#b89d77");
      box(1.55, 0.18, 2.35, s.x, 0.67, s.z + 1, "#d7dfd0");
      box(1.15, 0.13, 0.5, s.x, 0.82, s.z + 1.6, "#edf0dc");
      box(1.5, 0.06, 1.05, s.x, 0.79, s.z + 0.5, "#91aaa9");
      box(0.12, 1.2, 0.8, s.x + 0.94, 0.6, s.z + 1.75, "#718579");
    } else {
      const color = ["#bd7f6a", "#87aaae", "#d1b86f", "#8ba47e", "#c48f76", "#8baaaa"][
        Number(s.id.split(":")[1])
      ];
      if (s.kind === "beanbag") {
        const cushion = sphere(0.6, s.x, 0.42, s.z, color);
        cushion.scale.set(0.88, 0.75, 0.9);
        box(0.58, 0.1, 0.48, s.x, 0.66, s.z, color);
      } else {
        box(1.05, 0.48, 0.75, s.x, 0.4, s.z, color);
        box(1.05, 0.42, 0.15, s.x, 0.88, s.z + 0.34, color);
        box(0.95, 0.12, 0.65, s.x, 0.67, s.z, "#d6c6a3");
      }
      box(0.8, 0.1, 0.35, s.x, 0.85, s.z - 0.65, "#b9976c");
      cylinder(0.07, 0.07, 0.8, s.x, 0.42, s.z - 0.65, "#7a8067");
      const home = { x: s.x - 0.27, y: 0.98, z: s.z - 0.55 };
      const mug = cylinder(0.075, 0.06, 0.14, home.x, home.y, home.z, "#d1a66e");
      loungeMugs.push({ seatId: s.id, mesh: mug, home });
    }
  }
  // Shokudo: tables, chairs, serving counter, trays, drinks and warm pendants.
  box(9.2, 3.2, 0.2, 16.5, 1.6, -2, "#303e54");
  box(9.3, 0.1, 0.3, 16.5, 3.25, -2, "#c3af8c");
  label("食堂  /  SHOKUDO", 5, 0.62, 16.5, 2.65, -1.86);
  box(8, 0.94, 0.55, 16.5, 0.57, -1.56, "#776b50");
  box(8.2, 0.1, 0.69, 16.5, 1.07, -1.56, "#d0b78e");
  for (const x of [13.4, 15.0, 16.6, 18.2]) {
    box(0.9, 0.025, 0.36, x, 1.14, -1.52, "#a4ac9c");
    for (let i = 0; i < 3; i++) cylinder(0.12, 0.1, 0.07, x - 0.25 + i * 0.25, 1.19, -1.5, "#ece4cf");
  }
  box(0.7, 0.75, 0.5, 20, 1.45, -1.5, "#353f3a");
  box(0.46, 0.27, 0.025, 20, 1.6, -1.235, "#9db8a7");
  const pendants = [],
    mugs = [];
  for (const t of DINING_TABLES) {
    box(t.width, 0.12, t.depth, t.x, 0.83, t.z, "#c2a47b");
    for (const x of [-1, 1])
      for (const z of [-0.32, 0.32]) box(0.07, 0.73, 0.07, t.x + x, 0.4, t.z + z, "#535c49");
    for (const x of [-0.58, 0.58]) cylinder(0.16, 0.16, 0.025, t.x + x, 0.91, t.z, "#e2dac6");
    pendants.push(cylinder(0.4, 0.58, 0.2, t.x, 2.65, t.z, "#c4ab74"));
    cylinder(0.015, 0.015, 0.45, t.x, 3, t.z, "#474d3d");
  }
  for (let i = 0; i < 24; i++) {
    const p = diningSeat(i),
      table = DINING_TABLES[Math.floor(i / 4)],
      home = { x: p.x + Math.cos(diningHeading(i)) * 0.27, y: 0.98, z: table.z + (i % 4 < 2 ? 0.4 : -0.4) };
    const mug = cylinder(0.075, 0.06, 0.14, home.x, home.y, home.z, "#d1a66e");
    mugs.push({ mesh: mug, home });
    const seat = group();
    seat.position.set(p.x, 0, p.z);
    seat.rotation.y = diningHeading(i);
    box(0.55, 0.12, 0.5, 0, 0.61, 0, "#929f7f", seat);
    box(0.55, 0.47, 0.1, 0, 0.9, -0.25, "#929f7f", seat);
    for (const x of [-0.21, 0.21])
      for (const z of [-0.18, 0.18]) box(0.045, 0.57, 0.045, x, 0.3, z, "#545c49", seat);
  }
  plant(20.35, 7.15, 1.3);
  // Lobby reception and bench sit behind the glazed hall entrance.
  for (const x of [6.2, 9.8]) box(0.06, 2.35, 0.06, x, 1.18, 8.3, "#485b48");
  box(4, 1.35, 0.16, 8, 2.22, 8.3, "#465744");
  const board = box(3.8, 1.19, 0.02, 8, 2.22, 8.395, "#293e32");
  box(4, 0.95, 1.05, 8, 0.57, 9, "#242c42");
  for (let i = 0; i < 21; i++) box(0.092, 0.82, 0.07, 6.1 + i * 0.19, 0.61, 9.55, "#b67c55");
  box(4, 0.045, 0.08, 8, 0.19, 9.57, "#ffca88");
  box(4.2, 0.1, 1.2, 8, 1.1, 9, "#d0b78e");
  box(0.8, 0.5, 0.07, 8.6, 1.42, 8.8, "#303e36");
  plant(6.8, 8.95, 0.55, undefined, 1.16);
  box(3.4, 0.22, 0.85, 13, 0.6, 11.6, "#7e927f");
  box(3.4, 0.65, 0.18, 13, 0.95, 11.98, "#7e927f");
  for (const x of [11.5, 14.5]) box(0.08, 0.5, 0.65, x, 0.3, 11.6, "#414d40");
  box(1.45, 0.4, 0.7, 13, 0.3, 10.2, "#b99a72");
  plant(16.0, 11.4, 1.15);
  // The exit is physically concealed by a roof plus its front/right walls.
  box(2.2, 0.45, 4.4, 19, -0.25, 15.1, "#343d34");
  box(2, 0.1, 4.3, 19, 0.03, 15.1, "#9ba092");
  box(2.25, 0.16, 3.1, 19, 2.75, 15.85, "#465647");
  box(2.2, 2.8, 0.16, 19, 1.4, 17.35, "#3b455c");
  box(0.16, 2.8, 3.2, 20.05, 1.4, 15.8, "#3b455c");
  box(2.3, 0.12, 3.2, 19, 2.86, 15.85, "#50586f");
  box(1.4, 2.15, 0.08, 19, 1.12, 17.46, "#35493d");
  for (const x of [18.27, 19.73]) box(0.08, 2.3, 0.12, x, 1.16, 17.49, "#b3b79e");
  box(1.5, 0.08, 0.12, 19, 2.28, 17.49, "#b3b79e");
  box(0.055, 0.24, 0.08, 19.5, 1.1, 17.53, "#b3b79e");
  label("STAIR / OUT", 1.6, 0.25, 19, 2.5, 17.46);
  for (const x of [18.15, 19.85]) box(0.13, 2.6, 0.18, x, 1.3, OFFICE_DOOR.z, "#bba783");
  box(1.83, 0.15, 0.2, 19, 2.65, 13, "#bba783");
  label("EXIT  /  入口", 1.65, 0.3, 19, 2.37, 13.12);
  const left = group(),
    right = group();
  left.position.set(18.58, 0, 13);
  right.position.set(19.42, 0, 13);
  for (const panel of [left, right]) {
    glass(0.77, 2.12, 0.06, 0, 1.14, 0, panel);
    box(0.025, 2.16, 0.075, 0.39, 1.14, 0, "#99a99c", panel);
  }
  return { left, right, board, pendants, mugs, roomDoors, loungeMugs };
}
