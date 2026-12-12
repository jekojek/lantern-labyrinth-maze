// The map that fills as you go: unexplored tiles stay blank parchment-dark,
// explored corridors ink in, and the key, exit, traps and sentries appear
// only once your lantern has actually seen them.

import { tileKey } from "./maze-gen.js";

export function drawMinimap(ctx, canvas, campaign, now) {
  const level = campaign.level;
  const tile = Math.min(canvas.width / level.width, canvas.height / level.height);
  const originX = (canvas.width - tile * level.width) / 2;
  const originY = (canvas.height - tile * level.height) / 2;
  const px = (x) => originX + x * tile;
  const py = (y) => originY + y * tile;

  ctx.fillStyle = "#0a0d17";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      if (!level.explored.has(tileKey(x, y))) continue;
      ctx.fillStyle = level.walls[y][x] ? "#39406e" : "#cbbd93";
      ctx.fillRect(px(x), py(y), Math.ceil(tile), Math.ceil(tile));
    }
  }
  // Chalked dead ends stay on the map as red crosses.
  ctx.strokeStyle = "#ff6b6b";
  ctx.lineWidth = Math.max(1.4, tile * 0.14);
  for (const key of level.chalked) {
    const [x, y] = key.split(",").map(Number);
    ctx.beginPath();
    ctx.moveTo(px(x) + 1, py(y) + 1);
    ctx.lineTo(px(x) + tile - 1, py(y) + tile - 1);
    ctx.moveTo(px(x) + tile - 1, py(y) + 1);
    ctx.lineTo(px(x) + 1, py(y) + tile - 1);
    ctx.stroke();
  }

  const dot = (x, y, colour, scale) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(px(x) + tile / 2, py(y) + tile / 2,
      Math.max(2.4, tile * (scale || 0.34)), 0, Math.PI * 2);
    ctx.fill();
  };
  const seen = (x, y) => level.explored.has(tileKey(x, y));

  for (const trap of level.traps) if (seen(trap.x, trap.y)) dot(trap.x, trap.y, "#ff6b6b", 0.26);
  for (const gem of level.gems) if (!gem.taken && seen(gem.x, gem.y)) dot(gem.x, gem.y, "#5fd4ff", 0.26);
  for (const portal of level.portals) {
    if (seen(portal.a.x, portal.a.y)) dot(portal.a.x, portal.a.y, "#c792ff", 0.38);
    if (seen(portal.b.x, portal.b.y)) dot(portal.b.x, portal.b.y, "#c792ff", 0.38);
  }
  for (const sentry of level.sentries) {
    if (seen(sentry.x, sentry.y)) dot(sentry.x, sentry.y, "#c792ff", 0.4);
  }
  for (const brassKey of level.keys) {
    if (!brassKey.taken) {
      // The key glints on the map even in the dark: it is worth finding.
      dot(brassKey.x, brassKey.y, "#ffc94d", 0.42 + 0.08 * Math.sin(now * 4));
    }
  }
  dot(level.exit.x, level.exit.y,
    level.keysHeld >= level.keys.length ? "#52e39a" : "#2f9d63",
    0.46 + 0.08 * Math.sin(now * 4));
  dot(level.start.x, level.start.y, "#8d99c9", 0.3);

  // You, with a white ring so the eye lands here first.
  const player = level.player;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(px(player.x) + tile / 2, py(player.y) + tile / 2,
    Math.max(4, tile * 0.52), 0, Math.PI * 2);
  ctx.stroke();
  dot(player.x, player.y, "#ffffff", 0.34);
}
