// Deterministic screenshot states (?shot=play|start|deep|end).
// Each one is reached by really walking the maze with the game's own step
// function, so a screenshot shows a state a player can actually be in:
// the map half-inked, a key in hand, wrong turns chalked, clock running.

import { findPath } from "./maze-gen.js";
import {
  startLevel, stepPlayer, revealAround, burnFlare, finishLevel, moveSentries,
} from "./state.js";

function walkPath(campaign, goal, stopAfter) {
  // Recompute the route after every step: a portal can teleport the walker,
  // and a stale path would strand the screenshot state mid-maze.
  const level = campaign.level;
  let taken = 0;
  while (taken < (stopAfter == null ? 600 : stopAfter)) {
    if (level.player.x === goal.x && level.player.y === goal.y) break;
    // Route around sentries: stepping on one is a catch, not a shortcut.
    const blocked = level.walls.map((row) => row.slice());
    for (const sentry of level.sentries) {
      if (!(sentry.x === goal.x && sentry.y === goal.y)) {
        blocked[sentry.y][sentry.x] = true;
      }
    }
    // Portals are optional shortcuts; routing through one ping-pongs.
    for (const portal of level.portals) {
      for (const end of [portal.a, portal.b]) {
        if (!(end.x === goal.x && end.y === goal.y)) blocked[end.y][end.x] = true;
      }
    }
    const path = findPath(blocked, level.player, goal)
      || findPath(level.walls, level.player, goal) || [];
    if (!path.length) break;
    const tile = path[0];
    level.elapsed += 0.55;
    stepPlayer(campaign, tile.x - level.player.x, tile.y - level.player.y, level.elapsed);
    moveSentries(campaign, 0.55, level.elapsed);
    for (const sentry of level.sentries) {
      sentry.renderX = sentry.x;
      sentry.renderY = sentry.y;
    }
    level.player.renderX = level.player.x;
    level.player.renderY = level.player.y;
    taken += 1;
  }
}

function detourToDeadEnd(campaign) {
  // One honest wrong turn: the nearest real dead end, walked once.
  const level = campaign.level;
  let nearest = null;
  for (let y = 1; y < level.height - 1; y++) {
    for (let x = 1; x < level.width - 1; x++) {
      if (level.walls[y][x]) continue;
      if (x === level.exit.x && y === level.exit.y) continue;
      if (level.keys.some((k) => k.x === x && k.y === y)) continue;
      const path = findPath(level.walls, level.player, { x, y });
      if (!path || path.length < 4) continue;
      const degree = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .filter(([dx, dy]) => !level.walls[y + dy][x + dx]).length;
      if (degree === 1 && (!nearest || path.length < nearest.path.length)) {
        nearest = { x, y, path };
      }
    }
  }
  if (nearest) walkPath(campaign, nearest);
}

export function applyShotMode(campaign, shot) {
  if (shot === "start") {
    startLevel(campaign, 0);
    campaign.phase = "title";
    return;
  }
  if (shot === "early") {
    // The same depth as the cover, minutes earlier: the map is nearly blank,
    // so the pair of screenshots proves the map fills as you go.
    startLevel(campaign, 1);
    campaign.phase = "playing";
    const level = campaign.level;
    walkPath(campaign, level.keys[0], 7);
    level.elapsed = level.steps * 0.62 + 2;
    level.message = "First steps — the map is nearly blank";
    level.messageUntil = level.elapsed + 99;
    return;
  }
  if (shot === "play") {
    // Depth 2 mid-run: key fetched, one dead end chalked, flare burning,
    // map well over half inked, exit open and glowing.
    startLevel(campaign, 1);
    campaign.phase = "playing";
    const level = campaign.level;
    detourToDeadEnd(campaign);
    walkPath(campaign, level.keys[0]);
    const towardExit = findPath(level.walls, level.player, level.exit) || [];
    walkPath(campaign, level.exit, Math.max(3, Math.floor(towardExit.length * 0.45)));
    level.elapsed = level.steps * 0.62 + 6;
    burnFlare(campaign, level.elapsed);
    level.message = "Key in hand — exit open, map inking in ✦";
    level.messageUntil = level.elapsed + 99;
    return;
  }
  if (shot === "deep") {
    // Depth 4: portals, a sentry on patrol, two keys to hunt.
    startLevel(campaign, 3);
    campaign.phase = "playing";
    const level = campaign.level;
    walkPath(campaign, level.keys[0]);
    const towardSecond = findPath(level.walls, level.player, level.keys[1]) || [];
    walkPath(campaign, level.keys[1], Math.floor(towardSecond.length * 0.5));
    if (level.portals.length) {
      revealAround(level, level.portals[0].a.x, level.portals[0].a.y, 3);
      revealAround(level, level.portals[0].b.x, level.portals[0].b.y, 3);
    }
    if (level.sentries.length) {
      revealAround(level, level.sentries[0].x, level.sentries[0].y, 3);
    }
    level.elapsed = level.steps * 0.62 + 9;
    level.message = "Portal vault — one key held, sentry on patrol";
    level.messageUntil = level.elapsed + 99;
    return;
  }
  if (shot === "end") {
    // Campaign complete, earned honestly: walk every depth key-to-exit
    // with the real step function and let finishLevel total the score.
    for (let index = 0; index < 5; index++) {
      startLevel(campaign, index);
      campaign.phase = "playing";
      const level = campaign.level;
      for (const brassKey of level.keys) walkPath(campaign, brassKey);
      walkPath(campaign, level.exit);
      const escaped = level.player.x === level.exit.x
        && level.player.y === level.exit.y
        && level.keysHeld >= level.keys.length;
      if (!escaped) break;
      finishLevel(campaign);
    }
    if (campaign.finishedLevels.length < 5) campaign.phase = "playing";
  }
}
