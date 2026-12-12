// Maze generation and route-finding.
// A recursive-backtracker carves the maze, a braid pass knocks extra loops
// into it (so a wrong turn is a choice, not a dead sentence), and breadth
// first search measures every corridor for placement and click-to-walk.

import { shuffleWith } from "./rng.js";

export const DIRECTIONS = [
  { name: "up", dx: 0, dy: -1 },
  { name: "right", dx: 1, dy: 0 },
  { name: "down", dx: 0, dy: 1 },
  { name: "left", dx: -1, dy: 0 },
];

export function tileKey(x, y) {
  return x + "," + y;
}

export function generateMaze(rng, width, height, braid) {
  const walls = Array.from({ length: height }, () => new Array(width).fill(true));
  const stack = [{ x: 1, y: 1 }];
  walls[1][1] = false;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = shuffleWith(rng, DIRECTIONS).filter((d) => {
      const nx = cell.x + d.dx * 2;
      const ny = cell.y + d.dy * 2;
      return nx > 0 && ny > 0 && nx < width - 1 && ny < height - 1 && walls[ny][nx];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const step = options[0];
    walls[cell.y + step.dy][cell.x + step.dx] = false;
    walls[cell.y + step.dy * 2][cell.x + step.dx * 2] = false;
    stack.push({ x: cell.x + step.dx * 2, y: cell.y + step.dy * 2 });
  }
  braidLoops(rng, walls, width, height, braid);
  return walls;
}

function braidLoops(rng, walls, width, height, braid) {
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (!walls[y][x]) continue;
      const horizontal = !walls[y][x - 1] && !walls[y][x + 1] && walls[y - 1][x] && walls[y + 1][x];
      const vertical = !walls[y - 1][x] && !walls[y + 1][x] && walls[y][x - 1] && walls[y][x + 1];
      if ((horizontal || vertical) && rng() < braid) walls[y][x] = false;
    }
  }
}

export function isOpen(walls, x, y) {
  return y >= 0 && y < walls.length && x >= 0 && x < walls[0].length && !walls[y][x];
}

export function openNeighbours(walls, x, y) {
  return DIRECTIONS
    .map((d) => ({ x: x + d.dx, y: y + d.dy, name: d.name }))
    .filter((n) => isOpen(walls, n.x, n.y));
}

export function corridorDegree(walls, x, y) {
  return openNeighbours(walls, x, y).length;
}

export function distanceField(walls, start) {
  const dist = new Map([[tileKey(start.x, start.y), 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(tileKey(cell.x, cell.y));
    for (const next of openNeighbours(walls, cell.x, cell.y)) {
      const key = tileKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function findPath(walls, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map([[tileKey(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of openNeighbours(walls, cell.x, cell.y)) {
      const key = tileKey(next.x, next.y);
      if (cameFrom.has(key)) continue;
      cameFrom.set(key, cell);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [];
        let cursor = next;
        while (cursor && !(cursor.x === start.x && cursor.y === start.y)) {
          path.unshift({ x: cursor.x, y: cursor.y });
          cursor = cameFrom.get(tileKey(cursor.x, cursor.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

// Pathfinding restricted to tiles the player has actually mapped, so
// click-to-walk never leaks a route through unexplored dark.
export function findPathThrough(walls, start, goal, allowed) {
  if (!allowed.has(tileKey(goal.x, goal.y))) return null;
  const cameFrom = new Map([[tileKey(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === goal.x && cell.y === goal.y) break;
    for (const next of openNeighbours(walls, cell.x, cell.y)) {
      const key = tileKey(next.x, next.y);
      if (cameFrom.has(key) || !allowed.has(key)) continue;
      cameFrom.set(key, cell);
      queue.push(next);
    }
  }
  if (!cameFrom.has(tileKey(goal.x, goal.y))) return null;
  const path = [];
  let cursor = goal;
  while (cursor && !(cursor.x === start.x && cursor.y === start.y)) {
    path.unshift({ x: cursor.x, y: cursor.y });
    cursor = cameFrom.get(tileKey(cursor.x, cursor.y));
  }
  return path;
}

export function farthestTile(walls, start, taken) {
  const dist = distanceField(walls, start);
  let best = start;
  let bestDist = -1;
  for (const [key, d] of dist) {
    if (taken.has(key)) continue;
    const [x, y] = key.split(",").map(Number);
    if (d > bestDist) {
      bestDist = d;
      best = { x, y };
    }
  }
  return best;
}

export function deadEndsByDistance(walls, start, taken) {
  const dist = distanceField(walls, start);
  const ends = [];
  for (let y = 1; y < walls.length - 1; y++) {
    for (let x = 1; x < walls[0].length - 1; x++) {
      if (walls[y][x] || taken.has(tileKey(x, y))) continue;
      if (corridorDegree(walls, x, y) === 1) {
        ends.push({ x, y, dist: dist.get(tileKey(x, y)) || 0 });
      }
    }
  }
  return ends.sort((a, b) => b.dist - a.dist);
}

export function openTiles(walls) {
  const tiles = [];
  for (let y = 0; y < walls.length; y++) {
    for (let x = 0; x < walls[0].length; x++) {
      if (!walls[y][x]) tiles.push({ x, y });
    }
  }
  return tiles;
}
