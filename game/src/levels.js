// The five depths. Each one is harder for a named reason: a bigger maze,
// a second key, traps on the floor, a patrolling sentry, then portals
// that shortcut the route if you dare to trust them.

export const LEVELS = [
  {
    name: "The Gatehouse",
    width: 17, height: 13, keys: 1, gems: 5, oil: 2,
    traps: 0, sentries: 0, portals: 0, braid: 0.10, parSeconds: 45,
    lesson: "Learn the lantern: map, key, exit.",
  },
  {
    name: "Trap Corridors",
    width: 21, height: 15, keys: 1, gems: 7, oil: 2,
    traps: 5, sentries: 0, portals: 0, braid: 0.12, parSeconds: 65,
    lesson: "Spike traps add 3 seconds. Route around them.",
  },
  {
    name: "The Sentry's Round",
    width: 25, height: 17, keys: 2, gems: 8, oil: 3,
    traps: 6, sentries: 1, portals: 0, braid: 0.14, parSeconds: 95,
    lesson: "Two keys, and a sentry walks the long corridors.",
  },
  {
    name: "Portal Vaults",
    width: 29, height: 19, keys: 2, gems: 10, oil: 3,
    traps: 8, sentries: 1, portals: 1, braid: 0.16, parSeconds: 120,
    lesson: "A portal pair can halve the route — or waste it.",
  },
  {
    name: "The Lantern Deep",
    width: 33, height: 21, keys: 3, gems: 12, oil: 4,
    traps: 11, sentries: 2, portals: 1, braid: 0.18, parSeconds: 155,
    lesson: "Three keys, two sentries, one way out.",
  },
];

export function levelAt(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}
