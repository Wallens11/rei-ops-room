// Coordinates match the cutaway floor on level 03. No invented workers or
// occupancy data on the architectural levels below the live workspace.
const ink = "#172237",
  metal = "#384865",
  brass = "#bd8552",
  stone = "#818599";
const ground = -6.7;

function wordmark(ctx) {
  ctx.fillStyle = "#151d31";
  ctx.fillRect(0, 0, 900, 180);
  ctx.save();
  ctx.transform(1, 0, -0.34, 1, 76, 33);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = ["#ffb362", "#ffce81", "#ffebba"][i];
    ctx.fillRect(38 * i, 0, 28, 114);
  }
  ctx.restore();
  ctx.fillStyle = "#fff2d6";
  ctx.font = "900 126px system-ui";
  ctx.textBaseline = "middle";
  ctx.fillText("REI OPS", 211, 96, 635);
}

// Reflections, ceiling strips and mullions share a single surface per elevation.
function glazing(ctx, count, levels, seed, distant) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = distant ? "#24263f" : "#17243b";
  ctx.fillRect(0, 0, width, height);
  const w = width / count,
    h = height / levels;
  for (let row = 0; row < levels; row++) {
    for (let col = 0; col < count; col++) {
      const phase = (col * 13 + row * 7 + seed + Math.floor(col / 3) * 5) % 11;
      const lit = phase < (distant ? 2 : 4);
      const x = col * w,
        y = row * h;
      const gradient = ctx.createLinearGradient(0, y, 0, y + h);
      gradient.addColorStop(0, lit ? "#ffce89" : "#6c8cb2");
      gradient.addColorStop(0.35, lit ? "#986854" : "#354972");
      gradient.addColorStop(1, "#192238");
      ctx.globalAlpha = distant ? 0.37 : 1;
      ctx.fillStyle = gradient;
      ctx.fillRect(x + 2, y + 3, w - 4, h * 0.87);
      ctx.fillStyle = lit ? "#fff4bb" : "#90c7ec";
      ctx.fillRect(x + w * 0.12, y + h * 0.12, w * 0.76, h * 0.043);
      ctx.fillStyle = "#131a32a0";
      ctx.fillRect(x, y + h * 0.68, w, h * 0.04);
      ctx.fillRect(x + w * (phase % 3) * 0.24, y + h * 0.56, w * 0.32, h * 0.35);
    }
  }
  ctx.globalAlpha = 1;
}

export function buildHeadquarters({ box, screenSurface, glass, group }) {
  function face(width, height, x, y, z, side = 0) {
    const wall = box(width, height, 0.04, x, y, z, ink);
    wall.rotation.y = (side * Math.PI) / 2;
    wall.castShadow = false;
    return wall;
  }
  function windows(width, levels, x, y, z, side = 0, distant = false) {
    const count = Math.round(width / (distant ? 1.1 : 1.55));
    const pane = face(width, levels * (distant ? 2 : 3), x, y, z, side);
    screenSurface(pane, count * 48, levels * 76).paint("glass", (ctx) =>
      glazing(ctx, count, levels, Math.abs(x + z) | 0, distant),
    );
    return pane;
  }
  function sign(w, x, y, z) {
    screenSurface(face(w, w / 5, x, y, z), 900, 180).paint("brand", wordmark);
  }
  function tree(x, z, size = 1, y = ground) {
    box(1.9 * size, 0.44, 1.9 * size, x, y + 0.22, z, metal);
    box(1.72 * size, 0.11, 1.72 * size, x, y + 0.47, z, "#344147");
    box(0.21, 2.6 * size, 0.21, x, y + 1.3 * size, z, "#634b40");
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const leaf = box(
        1.32 * size,
        1.46 * size,
        1.36 * size,
        x + Math.sin(a) * 0.57 * size,
        y + (2.28 + i * 0.2) * size,
        z + Math.cos(a) * 0.58 * size,
        ["#234e4b", "#295b55", "#367259", "#609168"][i % 4],
      );
      leaf.rotation.set(0.18, a, 0.28);
    }
  }

  // Two stepped office wings flank a recessed, double-height street entrance.
  for (const [left, right, front] of [
    [-30, -12, 12],
    [-12, 4, 8],
    [4, 36, 13],
  ]) {
    const w = right - left,
      x = (left + right) / 2,
      d = front + 8,
      z = front - d / 2;
    box(w, 6.45, d, x, -3.475, z, ink);
    windows(w, 2, x, -3.53, front + 0.04);
    for (let i = 0; i <= w; i += 2) box(0.12, 6.32, 0.32, left + i, -3.47, front + 0.18, metal);
    for (const y of [-6.48, -3.55, -0.34]) {
      box(w, 0.31, 0.56, x, y, front + 0.21, metal);
      box(w, 0.075, 0.58, x, y - 0.18, front + 0.23, brass);
    }
    for (const side of [-1, 1]) {
      if ((side === 1 && right === 4) || (side === -1 && left === -12)) continue;
      const external = (left === -30 && side === -1) || (right === 36 && side === 1);
      const len = external ? d : front - 8;
      windows(len, 2, x + side * (w / 2 + 0.025), -3.53, front - len / 2, side);
    }
    // Low glass parapet on the open side of the occupied floor.
    for (let i = left; i < right; i += 2) {
      if (front === 13 && (i === 18 || i === 20)) continue;
      box(0.075, 1.04, 0.09, i, 0.53, front, metal);
      box(2, 0.075, 0.1, i + 1, 1.04, front, brass);
    }
    if (front === 8) glass(w, 0.96, 0.06, x, 0.53, front);
    if (front === 13) glass(14, 0.96, 0.06, 11, 0.53, front);
  }
  windows(66, 2, 3, -3.53, -8.06, 2);
  // Stair core extends from street level to the actual sliding lobby doors.
  box(2.35, 6.55, 4.42, 19, -3.42, 15.17, metal);
  for (const x of [18, 20]) box(0.19, 6.5, 0.3, x, -3.4, 17.43, brass);
  windows(1.76, 2, 19, -3.53, 17.4);

  // Set-back mechanical penthouse over the east wing.
  box(24, 0.3, 6, 24, 0, -5, metal);
  const roof = group();
  box(9, 7, 5.7, 16.6, 3.5, -5.03, ink, roof);
  roof.add(windows(8.6, 1, 16.6, 5.2, -2.14), windows(5.5, 2, 21.14, 3.4, -5, 1));
  box(9.6, 0.28, 6.2, 16.6, 7, -5, metal, roof);
  for (const x of [14, 17, 19]) box(1.55, 0.65, 2.2, x, 7.41, -5, stone, roof);
  for (const x of [23, 27, 31, 35]) tree(x, -5, 1.1, 0.18);
  // Deep portico, bronze fins and sliding doors. Keep the silhouette below
  // the playable floor so even the nearest workstation remains visible.
  box(11, 5.74, 0.58, -2, -3.2, 8.73, ink);
  for (const side of [-1, 1]) {
    const x = -2 + side * 4.55;
    box(1.95, 5.87, 1.8, x, -3.24, 9.2, metal);
    for (let i = -2; i <= 2; i++) box(0.18, 5.86, 0.25, x + i * 0.375, -3.24, 10.21, brass);
    box(0.25, 3.55, 0.25, x - side * 1.15, -4.33, 11.32, brass);
    box(1.68, 3.5, 0.24, -2 + side * 2.55, -4.32, 9.05, brass);
    const light = face(1.5, 3.22, -2 + side * 2.55, -4.32, 9.24);
    screenSurface(light, 96, 150).paint("foyer", (ctx) => {
      const glow = ctx.createLinearGradient(0, 0, 0, 150);
      glow.addColorStop(0, "#da9063");
      glow.addColorStop(0.55, "#ffcc82");
      glow.addColorStop(1, "#946157");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 96, 150);
      ctx.fillStyle = "#704b4966";
      for (let i = 0; i < 6; i++) ctx.fillRect(i * 16, 0, 5, 150);
    });
    windows(1.53, 1, -2 + side * 0.82, -4.55, 9.24);
    box(0.065, 3.4, 0.18, -2 + side * 1.62, -4.28, 9.37, metal);
    box(0.075, 0.94, 0.12, -2 + side * 0.18, -4.6, 9.43, "#ffcf80");
    tree(-2 + side * 6.6, 12, 1.07);
  }
  box(7.38, 0.24, 2.85, -2, -2.43, 10.29, metal);
  box(7.42, 0.1, 2.94, -2, -2.57, 10.32, "#ffc877");
  box(7.25, 2.12, 1.25, -2, -1.31, 9.67, ink);
  sign(7.18, -2, -1.33, 10.325);
  for (const x of [-9.5, 1.55]) {
    box(4.8, 0.48, 0.67, x, 0.32, 8.27, metal);
    for (let i = 0; i < 14; i++)
      box(
        0.4,
        0.36 + (i % 3) * 0.08,
        0.48,
        x - 2.18 + i * 0.334,
        0.69,
        8.27,
        ["#44775b", "#377154", "#76a265"][i % 3],
      ).rotation.z = i % 2 ? 0.17 : -0.14;
  }
  for (let i = 0; i < 4; i++)
    box(8.4 + i * 0.54, 0.18, 4.1 + i * 0.68, -2, -6.09 - i * 0.174, 10.86 + i * 0.34, stone);

  // Ground, perimeter planting and roads frame the entire building at wide zoom.
  box(270, 0.2, 270, 0, ground - 0.2, 0, "#202239");
  box(76, 0.15, 32, 3, ground - 0.08, 3, "#535a72");
  for (const x of [-32, -28, -23, -18, -14, 9, 14, 24, 29, 34, 39]) tree(x, 16, 0.88 + (x % 3) * 0.09);
  for (const x of [-10, 6, 12, 26, -26, 32]) {
    box(0.12, 3.55, 0.12, x, ground + 1.78, 17, ink);
    box(0.8, 0.15, 0.47, x, ground + 3.56, 17, ink);
    box(0.64, 0.22, 0.35, x, ground + 3.4, 17, "#ffda89");
  }
  for (const z of [-17, 23]) {
    for (let i = -54; i <= 54; i += 4) box(2.2, 0.02, 0.13, i, ground - 0.08, z, "#8886a2");
    for (const dz of [-3.6, 3.6]) box(120, 0.02, 0.12, 0, ground - 0.08, z + dz, "#736576");
    for (let i = 0; i < 9; i++) box(0.52, 0.02, 6.3, i - 6, ground - 0.07, z, "#8785a0");
  }
  for (let i = 0; i < 15; i++) {
    const x = i * 9 - 62,
      z = -29 - (i % 3) * 3,
      levels = 3 + ((7 * i) % 6),
      y = ground + levels;
    box(8, levels * 2, 8, x, y, z, "#292c46");
    box(5, 0.75, 4, x, y + levels + 0.3, z, "#343653");
    windows(8, levels, x, y, z + 4.04, 0, true);
    windows(8, levels, x + 4.04, y, z, 1, true);
  }
  return roof;
}
