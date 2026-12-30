// Static, locally painted surfaces keep soft lighting out of the frame loop.
function randomSequence() {
  let seed = 204;
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

function haze(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + "00");
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function skyline(ctx, moon = false) {
  const random = randomSequence();
  const sky = ctx.createLinearGradient(0, 0, 0, 360);
  sky.addColorStop(0, "#181a50");
  sky.addColorStop(0.52, "#614798");
  sky.addColorStop(0.82, "#eb899a");
  sky.addColorStop(1, "#ffb66c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 360);
  for (let i = 0; i < 190; i++) {
    ctx.fillStyle = i % 4 ? "#fff2df99" : "#fff8dc";
    const x = random() * 1200,
      y = random() * 210;
    ctx.fillRect(x, y, 2, 2);
    if (i % 14 === 0) {
      ctx.fillRect(x - 4, y, 10, 2);
      ctx.fillRect(x, y - 4, 2, 10);
    }
  }
  if (moon) {
    haze(ctx, 771, 88, 190, 175, "#ffceb08c");
    ctx.fillStyle = "#fff2bd";
    ctx.beginPath();
    ctx.ellipse(771, 88, 90, 38, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    ctx.fillStyle = "#ffc3db2e";
    ctx.fillRect(random() * 1200, 86 + random() * 135, random() * 130 + 20, random() * 6 + 2);
  }
  ["#674d84", "#44356b", "#262349"].forEach((color, layer) => {
    for (let x = 0; x < 1200; ) {
      const w = 18 + Math.floor(random() * 52),
        y = 180 + layer * 44 + random() * 68 - random() * 70;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, 360 - y);
      ctx.fillRect(x + 6, y - 8, w * 0.4, 10);
      if (random() > 0.72) {
        ctx.fillRect(x + 8, y - 37, 3, 35);
        ctx.fillStyle = "#ff9a83";
        ctx.fillRect(x + 7, y - 39, 5, 5);
      }
      for (let j = x + 5; j < x + w - 4; j += 9) {
        for (let k = y + 7; k < 360; k += 11) {
          if (random() > 0.4) continue;
          ctx.fillStyle = ["#ffe6a4", "#ec9c81", "#a2a2ed", "#a997d5"][Math.floor(random() * 4)];
          ctx.fillRect(j, k, 4, 6);
        }
      }
      x += w + 2;
    }
  });
}

// Baked pools of light, walnut planks and a wayfinding strip. One texture
// replaces the individual floor tiles and stays fixed when cameras move.
export function studioFloor(ctx) {
  const random = randomSequence();
  ctx.fillStyle = "#403137";
  ctx.fillRect(0, 0, 1536, 1024);
  for (let y = 0; y < 1024; y += 24) {
    for (let x = -144 * random(); x < 1536; x += 146) {
      ctx.fillStyle = ["#875944", "#785345", "#845849", "#795045", "#865a4a"][Math.floor(random() * 5)];
      ctx.fillRect(x, y, 145, 23);
      for (let j = 0; j < 15; j++) {
        ctx.fillStyle = j % 2 ? "#ffd9a709" : "#341e2811";
        ctx.fillRect(x + random() * 55, y + random() * 22, random() * 78, 1.2);
      }
    }
  }
  for (const x of [0, 1536]) haze(ctx, x, 512, 210, 1200, "#130f28c4");
  for (const z of [0, 1024]) haze(ctx, 768, z, 1800, 155, "#130f28ac");
  for (const x of [190, 580, 970, 1350]) haze(ctx, x, 28, 340, 275, "#ad8fff69");
  for (const x of [348, 772, 1160]) {
    for (const y of x === 772 ? [530] : [290, 779]) haze(ctx, x, y, 286, 249, "#ffc16d6e");
  }
  ctx.fillStyle = "#242541ca";
  ctx.fillRect(632, 280, 272, 473);
  ctx.fillStyle = "#c69d6d";
  for (const x of [637, 895]) ctx.fillRect(x, 280, 2, 473);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(746, 344 + i * 14);
    ctx.lineTo(768, 335 + i * 14);
    ctx.lineTo(790, 344 + i * 14);
    ctx.lineTo(790, 349 + i * 14);
    ctx.lineTo(768, 340 + i * 14);
    ctx.lineTo(746, 349 + i * 14);
    ctx.fill();
  }
  ctx.font = "700 22px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("ENGINEERING", 768, 704);
  ctx.font = "500 13px monospace";
  ctx.fillText("03   /   REI OPS", 768, 730);
}
