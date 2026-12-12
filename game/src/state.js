// Run state: one campaign of five depths, each with its own maze, clock,
// step counter, wrong-turn counter, keys, gems, traps and sentries.
// Everything the HUD shows is counted here, never faked in the renderer.

import { makeRng, shuffleWith } from "./rng.js";
import { LEVELS, levelAt } from "./levels.js";
import {
  generateMaze, isOpen, tileKey, farthestTile, deadEndsByDistance,
  distanceField, findPath, corridorDegree, openTiles,
} from "./maze-gen.js";

export function createCampaign(seed) {
  return {
    seed,
    levelIndex: 0,
    phase: "title", // title | playing | paused | level-done | campaign-done
    totalScore: 0,
    totalTime: 0,
    totalSteps: 0,
    totalWrong: 0,
    totalGems: 0,
    finishedLevels: [],
    level: null,
  };
}

export function startLevel(campaign, levelIndex) {
  const spec = levelAt(levelIndex);
  const rng = makeRng(campaign.seed + ":level:" + (levelIndex + 1));
  const walls = generateMaze(rng, spec.width, spec.height, spec.braid);
  const start = { x: 1, y: 1 };
  const taken = new Set([tileKey(start.x, start.y)]);
  const exit = farthestTile(walls, start, taken);
  taken.add(tileKey(exit.x, exit.y));

  const keys = placeKeys(walls, start, exit, spec.keys, taken);
  const gems = placeScatter(rng, walls, start, spec.gems, taken, 6);
  const oilFlasks = placeScatter(rng, walls, start, spec.oil, taken, 8);
  const traps = placeTraps(rng, walls, start, exit, keys, spec.traps, taken);
  const portals = placePortals(rng, walls, start, spec.portals, taken);
  const sentries = placeSentries(rng, walls, start, exit, spec.sentries);

  campaign.levelIndex = levelIndex;
  campaign.level = {
    spec,
    walls,
    width: spec.width,
    height: spec.height,
    start,
    exit,
    keys,
    gems,
    oilFlasks,
    traps,
    portals,
    sentries,
    player: { x: start.x, y: start.y, renderX: start.x, renderY: start.y, facing: "right" },
    explored: new Set(),
    chalked: new Set(),
    visited: new Set([tileKey(start.x, start.y)]),
    keysHeld: 0,
    gemsHeld: 0,
    oil: 3,
    steps: 0,
    wrongTurns: 0,
    elapsed: 0,
    penaltySeconds: 0,
    flareUntil: 0,
    walkQueue: [],
    particles: [],
    message: "",
    messageUntil: 0,
    routeLength: 0,
    routeSuffix: [],
    bestRouteSeen: 0,
    portalCooldownUntil: 0,
    caughtFlashUntil: 0,
  };
  // The honest route: entrance -> each key in turn -> exit. Route percent
  // is progress along that whole journey, not just distance to the door.
  const waypoints = [start, ...keys, exit];
  const legs = [];
  for (let i = 0; i + 1 < waypoints.length; i++) {
    legs.push((findPath(walls, waypoints[i], waypoints[i + 1]) || []).length);
  }
  campaign.level.routeLength = legs.reduce((sum, leg) => sum + leg, 0);
  campaign.level.routeSuffix = legs.map((leg, i) =>
    legs.slice(i + 1).reduce((sum, rest) => sum + rest, 0));
  revealAround(campaign.level, start.x, start.y, 2);
  return campaign.level;
}

function placeKeys(walls, start, exit, count, taken) {
  // Keys live in far dead ends: worth a detour, and the detour is the game.
  const ends = deadEndsByDistance(walls, start, taken)
    .filter((end) => !(end.x === exit.x && end.y === exit.y));
  const keys = [];
  const spaced = [];
  for (const end of ends) {
    if (spaced.every((k) => Math.abs(k.x - end.x) + Math.abs(k.y - end.y) >= 8)) {
      spaced.push(end);
    }
    if (spaced.length >= count) break;
  }
  for (const end of ends) {
    if (spaced.length >= count) break;
    if (!spaced.includes(end)) spaced.push(end);
  }
  for (const spot of spaced.slice(0, count)) {
    keys.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(tileKey(spot.x, spot.y));
  }
  return keys;
}

function placeScatter(rng, walls, start, count, taken, minDistance) {
  const dist = distanceField(walls, start);
  const spots = shuffleWith(rng, openTiles(walls).filter((tile) => {
    const key = tileKey(tile.x, tile.y);
    return !taken.has(key) && (dist.get(key) || 0) >= minDistance;
  }));
  const placed = [];
  for (const spot of spots) {
    if (placed.length >= count) break;
    if (placed.some((p) => Math.abs(p.x - spot.x) + Math.abs(p.y - spot.y) < 4)) continue;
    placed.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(tileKey(spot.x, spot.y));
  }
  return placed;
}

function placeTraps(rng, walls, start, exit, keys, count, taken) {
  // Traps sit on corridors, never on the start, exit, a key, or a dead end:
  // you can always see one coming and choose the longer way round.
  const dist = distanceField(walls, start);
  const protectedTiles = new Set(taken);
  for (const key of keys) protectedTiles.add(tileKey(key.x, key.y));
  const spots = shuffleWith(rng, openTiles(walls).filter((tile) => {
    const key = tileKey(tile.x, tile.y);
    return !protectedTiles.has(key)
      && (dist.get(key) || 0) >= 7
      && corridorDegree(walls, tile.x, tile.y) >= 2;
  }));
  const traps = [];
  for (const spot of spots) {
    if (traps.length >= count) break;
    if (traps.some((t) => Math.abs(t.x - spot.x) + Math.abs(t.y - spot.y) < 5)) continue;
    // A trap must always be avoidable: blocking its tile must still leave
    // a route from the entrance through every key to the exit.
    const blocked = walls.map((row) => row.slice());
    blocked[spot.y][spot.x] = true;
    const waypoints = [start, ...keys, exit];
    let avoidable = true;
    for (let i = 0; i + 1 < waypoints.length; i++) {
      if (!findPath(blocked, waypoints[i], waypoints[i + 1])) avoidable = false;
    }
    if (!avoidable) continue;
    traps.push({ x: spot.x, y: spot.y, sprungAt: -10 });
    taken.add(tileKey(spot.x, spot.y));
  }
  return traps;
}

function placePortals(rng, walls, start, pairs, taken) {
  const portals = [];
  for (let i = 0; i < pairs; i++) {
    const ends = placeScatter(rng, walls, start, 2, taken, 12);
    if (ends.length === 2) {
      portals.push({ a: ends[0], b: ends[1], hue: i });
    }
  }
  return portals;
}

function placeSentries(rng, walls, start, exit, count) {
  const sentries = [];
  const dist = distanceField(walls, start);
  const far = openTiles(walls).filter((tile) =>
    (dist.get(tileKey(tile.x, tile.y)) || 0) >= 14
    && !(tile.x === exit.x && tile.y === exit.y));
  const shuffled = shuffleWith(rng, far);
  for (let i = 0; i < count && i < shuffled.length; i++) {
    const home = shuffled[i * 7 % shuffled.length];
    const patrolGoal = farthestTile(walls, home, new Set([tileKey(start.x, start.y)]));
    sentries.push({
      x: home.x, y: home.y, renderX: home.x, renderY: home.y,
      home, goal: patrolGoal, path: [], stepClock: i * 0.2,
    });
  }
  return sentries;
}

export function revealAround(level, cx, cy, radius) {
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= level.width || y >= level.height) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius + 1) {
        level.explored.add(tileKey(x, y));
      }
    }
  }
}

export function mappedPercent(level) {
  return Math.round((level.explored.size / (level.width * level.height)) * 100);
}

export function say(level, text, now) {
  level.message = text;
  level.messageUntil = now + 2.4;
}

export function burst(level, x, y, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    level.particles.push({
      x, y, vx: Math.cos(angle) * 2.4, vy: Math.sin(angle) * 2.4 - 0.8,
      born: level.elapsed, colour,
    });
  }
}

// One tile step. Returns an event name so main can play the right sound.
export function stepPlayer(campaign, dx, dy, now) {
  const level = campaign.level;
  const player = level.player;
  if (dx > 0) player.facing = "right";
  if (dx < 0) player.facing = "left";
  if (dy > 0) player.facing = "down";
  if (dy < 0) player.facing = "up";
  const nx = player.x + dx;
  const ny = player.y + dy;
  if (!isOpen(level.walls, nx, ny)) return "bump";

  player.x = nx;
  player.y = ny;
  level.steps += 1;
  campaign.totalSteps += 1;
  revealAround(level, nx, ny, now < level.flareUntil ? 5 : 2);
  trackRouteProgress(level);
  const event = collectAt(campaign, nx, ny, now);
  // Walking into a sentry is being caught, not a free pass through it.
  if (event !== "exit-open"
    && level.sentries.some((s) => s.x === level.player.x && s.y === level.player.y)) {
    caughtBySentry(campaign, now);
    return "caught";
  }
  return event;
}

function trackRouteProgress(level) {
  // Remaining route from here: every unclaimed key (in any order the player
  // chose) and then the exit, measured live so out-of-order keys still count.
  const remainingKeys = level.keys.filter((k) => !k.taken);
  const waypoints = [level.player, ...remainingKeys, level.exit];
  let remaining = 0;
  for (let i = 0; i + 1 < waypoints.length; i++) {
    remaining += (findPath(level.walls, waypoints[i], waypoints[i + 1]) || []).length;
  }
  const done = Math.max(0, level.routeLength - remaining);
  level.bestRouteSeen = Math.max(level.bestRouteSeen, done);
}

export function routePercent(level) {
  if (!level.routeLength) return 0;
  return Math.min(100, Math.round((level.bestRouteSeen / level.routeLength) * 100));
}

function collectAt(campaign, x, y, now) {
  const level = campaign.level;
  const key = tileKey(x, y);
  const firstVisit = !level.visited.has(key);
  level.visited.add(key);
  // A dead end is chalked and counted even when it holds a pickup:
  // the detour cost you the walk either way.
  const isDeadEnd = corridorDegree(level.walls, x, y) === 1
    && !(x === level.start.x && y === level.start.y)
    && !(x === level.exit.x && y === level.exit.y)
    && !level.keys.some((k) => k.x === x && k.y === y);
  let chalkedNow = false;
  if (isDeadEnd && firstVisit && !level.chalked.has(key)) {
    level.chalked.add(key);
    level.wrongTurns += 1;
    campaign.totalWrong += 1;
    chalkedNow = true;
  }

  for (const brassKey of level.keys) {
    if (!brassKey.taken && brassKey.x === x && brassKey.y === y) {
      brassKey.taken = true;
      level.keysHeld += 1;
      burst(level, x, y, "#ffc94d", 16);
      say(level, level.keysHeld >= level.keys.length
        ? "All keys held — the exit is open! ✦"
        : "Brass key " + level.keysHeld + " of " + level.keys.length + " ✦", now);
      return "key";
    }
  }
  for (const gem of level.gems) {
    if (!gem.taken && gem.x === x && gem.y === y) {
      gem.taken = true;
      level.gemsHeld += 1;
      campaign.totalGems += 1;
      burst(level, x, y, "#5fd4ff", 10);
      say(level, "Gem pocketed ◆  +" + (level.gemsHeld * 100) + " in gems", now);
      return "gem";
    }
  }
  for (const flask of level.oilFlasks) {
    if (!flask.taken && flask.x === x && flask.y === y) {
      flask.taken = true;
      level.oil = Math.min(5, level.oil + 2);
      burst(level, x, y, "#ffb35c", 10);
      say(level, "Lantern oil +2 — flares restocked", now);
      return "oil";
    }
  }
  for (const trap of level.traps) {
    if (trap.x === x && trap.y === y && now - trap.sprungAt > 1.2) {
      trap.sprungAt = now;
      level.penaltySeconds += 3;
      burst(level, x, y, "#ff6b6b", 12);
      say(level, "Spike trap! +3 seconds", now);
      return "trap";
    }
  }
  if (now >= level.portalCooldownUntil) {
    for (const portal of level.portals) {
      const other = portal.a.x === x && portal.a.y === y ? portal.b
        : portal.b.x === x && portal.b.y === y ? portal.a : null;
      if (other) {
        level.player.x = other.x;
        level.player.y = other.y;
        level.player.renderX = other.x;
        level.player.renderY = other.y;
        level.portalCooldownUntil = now + 1.5;
        level.walkQueue = [];
        revealAround(level, other.x, other.y, 3);
        burst(level, other.x, other.y, "#c792ff", 18);
        say(level, "Portal! The vault rearranges around you", now);
        return "portal";
      }
    }
  }
  if (x === level.exit.x && y === level.exit.y) {
    if (level.keysHeld >= level.keys.length) return "exit-open";
    say(level, "Locked. " + (level.keys.length - level.keysHeld) + " key still missing", now);
    return "exit-locked";
  }
  if (chalkedNow) {
    say(level, "Dead end — chalked ✕  (wrong turn " + level.wrongTurns + ")", now);
    return "dead-end";
  }
  return "step";
}

export function burnFlare(campaign, now) {
  const level = campaign.level;
  if (level.oil <= 0) {
    say(level, "No oil left — find a flask", now);
    return false;
  }
  level.oil -= 1;
  level.flareUntil = now + 4;
  revealAround(level, level.player.x, level.player.y, 6);
  burst(level, level.player.x, level.player.y, "#ffe9a8", 22);
  say(level, "Flare! The map drinks the light", now);
  return true;
}

export function caughtBySentry(campaign, now) {
  const level = campaign.level;
  level.player.x = level.start.x;
  level.player.y = level.start.y;
  level.player.renderX = level.start.x;
  level.player.renderY = level.start.y;
  level.walkQueue = [];
  level.penaltySeconds += 5;
  level.caughtFlashUntil = now + 0.6;
  revealAround(level, level.start.x, level.start.y, 2);
  say(level, "Caught by the sentry! Back to the entrance (+5s)", now);
}

export function moveSentries(campaign, dt, now) {
  const level = campaign.level;
  let event = null;
  for (const sentry of level.sentries) {
    sentry.stepClock += dt;
    if (sentry.stepClock < 0.42) continue;
    sentry.stepClock = 0;
    if (!sentry.path.length) {
      const target = sentry.x === sentry.goal.x && sentry.y === sentry.goal.y
        ? sentry.home : sentry.goal;
      sentry.path = findPath(level.walls, sentry, target) || [];
      sentry.goal = target;
    }
    const next = sentry.path.shift();
    if (next) {
      sentry.x = next.x;
      sentry.y = next.y;
    }
    if (sentry.x === level.player.x && sentry.y === level.player.y) {
      caughtBySentry(campaign, now);
      event = "caught";
    }
  }
  return event;
}

export function levelClock(level) {
  return level.elapsed + level.penaltySeconds;
}

export function levelScore(campaign) {
  const level = campaign.level;
  const timeBonus = Math.max(0, Math.round((level.spec.parSeconds - levelClock(level)) * 10));
  return Math.max(0,
    1000 + timeBonus
    + level.gemsHeld * 100
    + level.keysHeld * 250
    + mappedPercent(level) * 2
    - level.wrongTurns * 40
    - level.steps);
}

export function finishLevel(campaign) {
  const level = campaign.level;
  const score = levelScore(campaign);
  campaign.totalScore += score;
  campaign.totalTime += levelClock(level);
  campaign.finishedLevels.push({
    name: level.spec.name,
    time: levelClock(level),
    steps: level.steps,
    wrongTurns: level.wrongTurns,
    gems: level.gemsHeld,
    score,
  });
  // The campaign is done only when all five depths are finished, however
  // the player reached them; jumping to depth 5 alone is practice.
  const finishedNames = new Set(campaign.finishedLevels.map((row) => row.name));
  campaign.phase = finishedNames.size >= LEVELS.length
    ? "campaign-done" : "level-done";
  return score;
}

export function formatClock(seconds) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const tenths = Math.floor((seconds - whole) * 10);
  return minutes + ":" + String(rest).padStart(2, "0") + "." + tenths;
}

export function formatPar(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
