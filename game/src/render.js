// Board rendering: stone walls that read instantly, corridors lit by the
// lantern, unexplored dark that still hints at the maze's shape, and every
// objective drawn big enough to name at a glance in a screenshot.

import { tileKey } from "./maze-gen.js";

export function boardGeometry(canvas, level) {
  const tile = Math.min(canvas.width / level.width, canvas.height / level.height);
  return {
    tile,
    originX: (canvas.width - tile * level.width) / 2,
    originY: (canvas.height - tile * level.height) / 2,
  };
}

export function drawBoard(ctx, canvas, campaign, now) {
  const level = campaign.level;
  const { tile, originX, originY } = boardGeometry(canvas, level);
  const px = (x) => originX + x * tile;
  const py = (y) => originY + y * tile;

  ctx.fillStyle = "#0b0e18";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawFloorAndWalls(ctx, level, tile, px, py, now);
  drawTrailAndChalk(ctx, level, tile, px, py);
  drawPortals(ctx, level, tile, px, py, now);
  drawTraps(ctx, level, tile, px, py, now);
  drawPickups(ctx, level, tile, px, py, now);
  drawExit(ctx, level, tile, px, py, now);
  drawSentries(ctx, level, tile, px, py, now);
  drawPlayer(ctx, level, tile, px, py, now);
  drawParticles(ctx, level, tile, px, py);
  drawLanternGlow(ctx, canvas, level, tile, px, py, now);
  if (now < level.caughtFlashUntil) {
    ctx.fillStyle = "rgba(255, 80, 80, 0.16)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function shadeFor(level, x, y) {
  // 0 = unseen dark, 1 = mapped memory, 2 = in the lantern light now.
  const player = level.player;
  const distance = Math.abs(x - player.x) + Math.abs(y - player.y);
  const litRadius = level.elapsed < level.flareUntil ? 6 : 3;
  if (distance <= litRadius) return 2;
  if (level.explored.has(tileKey(x, y))) return 1;
  return 0;
}

function drawFloorAndWalls(ctx, level, tile, px, py, now) {
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const shade = shadeFor(level, x, y);
      const left = px(x);
      const top = py(y);
      if (level.walls[y][x]) {
        // Dark stone blocks: the walls are the dark, the way through is light.
        ctx.fillStyle = shade === 2 ? "#2e3560" : shade === 1 ? "#232945" : "#141830";
        roundRect(ctx, left + 1, top + 1, tile - 2, tile - 2, Math.min(6, tile / 4));
        ctx.fill();
        ctx.strokeStyle = shade === 2 ? "rgba(160, 175, 255, 0.35)" : "rgba(120, 135, 200, 0.16)";
        ctx.lineWidth = 1;
        ctx.stroke();
        if (shade === 2) {
          ctx.fillStyle = "rgba(255, 233, 168, 0.16)";
          roundRect(ctx, left + 1, top + 1, tile - 2, Math.max(3, tile * 0.22), 5);
          ctx.fill();
        }
      } else {
        // Parchment corridors: bright in the lantern, inked tan once mapped,
        // near-black where you have never been. The maze reads at a glance.
        const checker = (x + y) % 2 === 0;
        ctx.fillStyle = shade === 2
          ? (checker ? "#e8d5a3" : "#ddc68f")
          : shade === 1 ? (checker ? "#a2936f" : "#968763") : "#171b2a";
        ctx.fillRect(left, top, tile, tile);
      }
    }
  }
  // A breathing rim around the whole maze so the board reads as one place.
  ctx.strokeStyle = "rgba(255, 201, 77," + (0.35 + 0.15 * Math.sin(now * 2)) + ")";
  ctx.lineWidth = 3;
  ctx.strokeRect(px(0) - 2, py(0) - 2, tile * level.width + 4, tile * level.height + 4);
}

function drawTrailAndChalk(ctx, level, tile, px, py) {
  ctx.fillStyle = "rgba(90, 70, 30, 0.45)";
  for (const key of level.visited) {
    const [x, y] = key.split(",").map(Number);
    ctx.beginPath();
    ctx.arc(px(x) + tile / 2, py(y) + tile / 2, Math.max(2, tile * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#ff8f8f";
  ctx.lineWidth = Math.max(2, tile * 0.1);
  ctx.lineCap = "round";
  for (const key of level.chalked) {
    const [x, y] = key.split(",").map(Number);
    const inset = tile * 0.28;
    ctx.beginPath();
    ctx.moveTo(px(x) + inset, py(y) + inset);
    ctx.lineTo(px(x) + tile - inset, py(y) + tile - inset);
    ctx.moveTo(px(x) + tile - inset, py(y) + inset);
    ctx.lineTo(px(x) + inset, py(y) + tile - inset);
    ctx.stroke();
  }
  // Entrance marker.
  ctx.fillStyle = "#f4ecd8";
  ctx.font = "700 " + Math.round(tile * 0.62) + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("⌂", px(level.start.x) + tile / 2, py(level.start.y) + tile / 2 + 1);
}

function drawPortals(ctx, level, tile, px, py, now) {
  for (const portal of level.portals) {
    for (const end of [portal.a, portal.b]) {
      if (shadeFor(level, end.x, end.y) === 0) continue;
      const cx = px(end.x) + tile / 2;
      const cy = py(end.y) + tile / 2;
      for (let ring = 0; ring < 3; ring++) {
        ctx.strokeStyle = "rgba(199, 146, 255," + (0.85 - ring * 0.25) + ")";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, tile * (0.16 + ring * 0.11) + Math.sin(now * 4 + ring) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      label(ctx, "PORTAL", cx, py(end.y) - 4, "#c792ff", Math.max(9, tile * 0.3));
    }
  }
}

function drawTraps(ctx, level, tile, px, py, now) {
  for (const trap of level.traps) {
    if (shadeFor(level, trap.x, trap.y) === 0) continue;
    const left = px(trap.x);
    const top = py(trap.y);
    const sprung = now - trap.sprungAt < 0.8;
    ctx.fillStyle = sprung ? "#ff6b6b" : "rgba(255, 107, 107, 0.75)";
    const spikes = 4;
    for (let i = 0; i < spikes; i++) {
      const baseX = left + (i + 0.5) * (tile / spikes);
      ctx.beginPath();
      ctx.moveTo(baseX - tile * 0.09, top + tile * 0.82);
      ctx.lineTo(baseX, top + tile * (sprung ? 0.18 : 0.34));
      ctx.lineTo(baseX + tile * 0.09, top + tile * 0.82);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawPickups(ctx, level, tile, px, py, now) {
  const bob = Math.sin(now * 3.2) * tile * 0.05;
  for (const gem of level.gems) {
    if (gem.taken || shadeFor(level, gem.x, gem.y) === 0) continue;
    const cx = px(gem.x) + tile / 2;
    const cy = py(gem.y) + tile / 2 + bob;
    ctx.fillStyle = "#5fd4ff";
    ctx.beginPath();
    ctx.moveTo(cx, cy - tile * 0.3);
    ctx.lineTo(cx + tile * 0.22, cy);
    ctx.lineTo(cx, cy + tile * 0.3);
    ctx.lineTo(cx - tile * 0.22, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.arc(cx - tile * 0.07, cy - tile * 0.1, tile * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const flask of level.oilFlasks) {
    if (flask.taken || shadeFor(level, flask.x, flask.y) === 0) continue;
    const cx = px(flask.x) + tile / 2;
    const cy = py(flask.y) + tile / 2 + bob;
    ctx.fillStyle = "#ffb35c";
    roundRect(ctx, cx - tile * 0.16, cy - tile * 0.12, tile * 0.32, tile * 0.4, 5);
    ctx.fill();
    ctx.fillRect(cx - tile * 0.07, cy - tile * 0.3, tile * 0.14, tile * 0.2);
    label(ctx, "OIL", cx, py(flask.y) - 3, "#ffb35c", Math.max(9, tile * 0.3));
  }
  for (const brassKey of level.keys) {
    if (brassKey.taken) continue;
    const cx = px(brassKey.x) + tile / 2;
    const cy = py(brassKey.y) + tile / 2 + bob;
    const seen = shadeFor(level, brassKey.x, brassKey.y) > 0;
    ctx.save();
    ctx.globalAlpha = seen ? 1 : 0.55;
    ctx.strokeStyle = "#ffc94d";
    ctx.lineWidth = Math.max(3, tile * 0.13);
    ctx.beginPath();
    ctx.arc(cx - tile * 0.14, cy, tile * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + tile * 0.34, cy);
    ctx.moveTo(cx + tile * 0.24, cy);
    ctx.lineTo(cx + tile * 0.24, cy + tile * 0.18);
    ctx.moveTo(cx + tile * 0.34, cy);
    ctx.lineTo(cx + tile * 0.34, cy + tile * 0.14);
    ctx.stroke();
    ctx.restore();
    label(ctx, "KEY", cx, py(brassKey.y) - 4, "#ffc94d", Math.max(10, tile * 0.34));
  }
}

function drawExit(ctx, level, tile, px, py, now) {
  const { exit } = level;
  const left = px(exit.x);
  const top = py(exit.y);
  const unlocked = level.keysHeld >= level.keys.length;
  const pulse = 0.5 + 0.5 * Math.sin(now * 3.4);
  ctx.save();
  ctx.shadowColor = unlocked ? "#52e39a" : "#ffc94d";
  ctx.shadowBlur = 14 + pulse * 14;
  ctx.fillStyle = unlocked ? "#14532d" : "#3a2c10";
  roundRect(ctx, left + 2, top + 2, tile - 4, tile - 4, 6);
  ctx.fill();
  ctx.strokeStyle = unlocked ? "#52e39a" : "#ffc94d";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = unlocked ? "#a7f3c9" : "#ffe9a8";
  ctx.font = "800 " + Math.round(tile * 0.66) + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(unlocked ? "★" : "🔒".slice(0, 2), left + tile / 2, top + tile / 2 + 1);
  label(ctx, unlocked ? "EXIT — OPEN" : "EXIT — LOCKED",
    left + tile / 2, top - 6, unlocked ? "#52e39a" : "#ffc94d", Math.max(11, tile * 0.38));
}

function drawSentries(ctx, level, tile, px, py, now) {
  for (const sentry of level.sentries) {
    if (shadeFor(level, sentry.x, sentry.y) === 0) continue;
    const cx = px(sentry.renderX) + tile / 2;
    const cy = py(sentry.renderY) + tile / 2 + Math.sin(now * 5) * 1.5;
    ctx.fillStyle = "#7c4dff";
    ctx.beginPath();
    ctx.arc(cx, cy - tile * 0.08, tile * 0.3, Math.PI, 0);
    ctx.lineTo(cx + tile * 0.3, cy + tile * 0.32);
    ctx.lineTo(cx + tile * 0.15, cy + tile * 0.2);
    ctx.lineTo(cx, cy + tile * 0.32);
    ctx.lineTo(cx - tile * 0.15, cy + tile * 0.2);
    ctx.lineTo(cx - tile * 0.3, cy + tile * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(cx - tile * 0.11, cy - tile * 0.1, tile * 0.055, 0, Math.PI * 2);
    ctx.arc(cx + tile * 0.11, cy - tile * 0.1, tile * 0.055, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, "SENTRY", cx, py(sentry.y) - 4, "#c792ff", Math.max(9, tile * 0.3));
  }
}

function drawPlayer(ctx, level, tile, px, py, now) {
  const player = level.player;
  const cx = px(player.renderX) + tile / 2;
  const cy = py(player.renderY) + tile / 2;
  const bob = Math.sin(now * 6) * tile * 0.03;
  ctx.save();
  ctx.shadowColor = "#ffc94d";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#fff7dd";
  ctx.beginPath();
  ctx.arc(cx, cy + bob, tile * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Hooded cloak in deep teal, face toward the last step taken.
  ctx.fillStyle = "#0e7c86";
  ctx.beginPath();
  ctx.arc(cx, cy + bob + tile * 0.06, tile * 0.26, Math.PI * 0.05, Math.PI * 0.95);
  ctx.closePath();
  ctx.fill();
  const look = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }[player.facing];
  ctx.fillStyle = "#1c1607";
  ctx.beginPath();
  ctx.arc(cx + look[0] * tile * 0.1 - tile * 0.08, cy + bob + look[1] * tile * 0.08 - tile * 0.05, tile * 0.045, 0, Math.PI * 2);
  ctx.arc(cx + look[0] * tile * 0.1 + tile * 0.08, cy + bob + look[1] * tile * 0.08 - tile * 0.05, tile * 0.045, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, held on the facing side.
  const lx = cx + look[0] * tile * 0.42;
  const ly = cy + bob + look[1] * tile * 0.3 + tile * 0.12;
  ctx.fillStyle = "#ffc94d";
  roundRect(ctx, lx - tile * 0.11, ly - tile * 0.14, tile * 0.22, tile * 0.28, 4);
  ctx.fill();
  ctx.strokeStyle = "#8a5a10";
  ctx.lineWidth = 2;
  ctx.stroke();
  label(ctx, "YOU", cx, py(player.y) - 5, "#ffffff", Math.max(10, tile * 0.34));
}

function drawParticles(ctx, level, tile, px, py) {
  level.particles = level.particles.filter((p) => level.elapsed - p.born < 0.7);
  for (const particle of level.particles) {
    const age = level.elapsed - particle.born;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 0.7);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(
      px(particle.x + particle.vx * age) + tile / 2,
      py(particle.y + particle.vy * age + age * age * 2) + tile / 2,
      Math.max(2, tile * 0.07), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawLanternGlow(ctx, canvas, level, tile, px, py, now) {
  const player = level.player;
  const cx = px(player.renderX) + tile / 2;
  const cy = py(player.renderY) + tile / 2;
  const flaring = now < level.flareUntil;
  const radius = tile * (flaring ? 7.5 : 4.6) * (1 + 0.03 * Math.sin(now * 7));
  const glow = ctx.createRadialGradient(cx, cy, tile * 0.4, cx, cy, radius);
  glow.addColorStop(0, "rgba(255, 214, 110, 0.30)");
  glow.addColorStop(0.55, "rgba(255, 180, 70, 0.10)");
  glow.addColorStop(1, "rgba(255, 180, 70, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Compass needle: points at the nearest unclaimed key, then the exit.
  const target = level.keys.find((k) => !k.taken) || level.exit;
  const angle = Math.atan2(target.y - player.y, target.x - player.x);
  const nx = cx + Math.cos(angle) * tile * 0.85;
  const ny = cy + Math.sin(angle) * tile * 0.85;
  ctx.save();
  ctx.translate(nx, ny);
  ctx.rotate(angle);
  ctx.fillStyle = level.keys.some((k) => !k.taken) ? "#ffc94d" : "#52e39a";
  ctx.beginPath();
  ctx.moveTo(tile * 0.2, 0);
  ctx.lineTo(-tile * 0.12, -tile * 0.11);
  ctx.lineTo(-tile * 0.12, tile * 0.11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function label(ctx, text, cx, top, colour, size) {
  ctx.save();
  ctx.font = "800 " + Math.round(size) + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const width = ctx.measureText(text).width + 10;
  ctx.fillStyle = "rgba(9, 11, 20, 0.82)";
  roundRect(ctx, cx - width / 2, top - size - 4, width, size + 7, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.fillText(text, cx, top + 1);
  ctx.restore();
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
