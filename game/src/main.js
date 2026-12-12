// Lantern Labyrinth — game loop, HUD wiring and screen flow.
// Movement answers at once: a key press steps immediately, holding the key
// keeps walking, and the sprite glides between tiles instead of snapping.

import { LEVELS } from "./levels.js";
import {
  createCampaign, startLevel, stepPlayer, burnFlare, moveSentries,
  finishLevel, levelClock, levelScore, mappedPercent, routePercent,
  formatClock, formatPar, say,
} from "./state.js";
import { findPathThrough, isOpen, tileKey } from "./maze-gen.js";
import { createInput, tileFromClick } from "./input.js";
import { drawBoard } from "./render.js";
import { drawMinimap } from "./minimap.js";
import { playEvent, setMuted, isMuted } from "./audio.js";
import { applyShotMode } from "./shots.js";

const params = new URLSearchParams(location.search);
const seed = params.get("seed") || "lantern-7";
const shot = params.get("shot");

const campaign = createCampaign(seed);
startLevel(campaign, 0);
if (shot) applyShotMode(campaign, shot);

const board = document.getElementById("board");
const boardCtx = board.getContext("2d");
const minimap = document.getElementById("minimap");
const minimapCtx = minimap.getContext("2d");
const el = (id) => document.getElementById(id);

let stepClock = 0;
let lastFrame = performance.now();

const input = createInput({
  onDirection(direction) {
    if (campaign.phase !== "playing") return;
    campaign.level.walkQueue = [];
    takeStep(direction.dx, direction.dy);
    stepClock = 0;
  },
  onFlare() {
    if (campaign.phase !== "playing") return;
    if (burnFlare(campaign, campaign.level.elapsed)) playEvent("flare");
    refreshHud();
  },
  onRestart() {
    restartLevel();
  },
  onPause() {
    if (campaign.phase === "playing") {
      campaign.phase = "paused";
      showOverlay("paused");
    } else if (campaign.phase === "paused") {
      campaign.phase = "playing";
      hideOverlay();
    }
  },
  onSound() {
    setMuted(!isMuted());
    el("sound-button").innerHTML = isMuted()
      ? "♪ Muted <small>M</small>" : "♪ Sound <small>M</small>";
  },
  onConfirm() {
    if (campaign.phase !== "playing") advanceFromOverlay();
  },
});

function takeStep(dx, dy) {
  const level = campaign.level;
  const event = stepPlayer(campaign, dx, dy, level.elapsed);
  playEvent(event);
  if (event === "exit-open") {
    playEvent("win");
    const score = finishLevel(campaign);
    showOverlay(campaign.phase === "campaign-done" ? "campaign-done" : "level-done", score);
  }
  refreshHud();
  return event;
}

board.addEventListener("click", (event) => {
  if (campaign.phase !== "playing") return;
  const level = campaign.level;
  const tile = tileFromClick(board, level, event);
  if (!isOpen(level.walls, tile.x, tile.y)) {
    say(level, "That is solid stone", level.elapsed);
    refreshHud();
    return;
  }
  if (!level.explored.has(tileKey(tile.x, tile.y))) {
    say(level, "Unmapped — walk there first, then click", level.elapsed);
    refreshHud();
    return;
  }
  const path = findPathThrough(level.walls, level.player, tile, level.explored);
  if (path && path.length) {
    level.walkQueue = path;
    say(level, "Walking the mapped route…", level.elapsed);
  } else if (path === null) {
    say(level, "No mapped route there yet — explore toward it", level.elapsed);
  }
  refreshHud();
});

el("overlay-button").addEventListener("click", advanceFromOverlay);
el("flare-button").addEventListener("click", () => {
  if (campaign.phase === "playing" && burnFlare(campaign, campaign.level.elapsed)) {
    playEvent("flare");
  }
  refreshHud();
});
el("restart-button").addEventListener("click", restartLevel);

function restartLevel() {
  if (campaign.phase !== "playing" && campaign.phase !== "paused") return;
  // The abandoned attempt leaves the totals too, so the run stays honest.
  const old = campaign.level;
  campaign.totalSteps -= old.steps;
  campaign.totalWrong -= old.wrongTurns;
  campaign.totalGems -= old.gemsHeld;
  startLevel(campaign, campaign.levelIndex);
  campaign.phase = "playing";
  hideOverlay();
  say(campaign.level, "Back to the entrance — clock reset", 0);
  refreshAll();
}
el("pause-button").addEventListener("click", () => {
  if (campaign.phase === "playing") {
    campaign.phase = "paused";
    showOverlay("paused");
  }
});
el("sound-button").addEventListener("click", () => {
  setMuted(!isMuted());
  el("sound-button").innerHTML = isMuted()
    ? "♪ Muted <small>M</small>" : "♪ Sound <small>M</small>";
});

function advanceFromOverlay() {
  if (campaign.phase === "title") {
    campaign.phase = "playing";
    hideOverlay();
  } else if (campaign.phase === "paused") {
    campaign.phase = "playing";
    hideOverlay();
  } else if (campaign.phase === "level-done") {
    const finished = new Set(campaign.finishedLevels.map((row) => row.name));
    const next = LEVELS.findIndex((spec) => !finished.has(spec.name));
    startLevel(campaign, next >= 0 ? next : campaign.levelIndex);
    campaign.phase = "playing";
    hideOverlay();
    refreshAll();
  } else if (campaign.phase === "campaign-done") {
    const fresh = createCampaign(seed + ":" + Date.now());
    Object.assign(campaign, fresh);
    startLevel(campaign, 0);
    campaign.phase = "playing";
    hideOverlay();
    refreshAll();
  }
}

function statCard(label, value) {
  return '<div class="stat"><span>' + label + "</span><strong>" + value + "</strong></div>";
}

function showOverlay(kind, score) {
  const level = campaign.level;
  const overlay = el("overlay");
  overlay.classList.remove("hidden");
  if (kind === "title") {
    el("overlay-eyebrow").textContent = "A timed maze in five depths";
    el("overlay-title").textContent = "Lantern Labyrinth";
    el("overlay-body").textContent =
      "Your lantern lights only the corridors near you, but every step inks "
      + "the map on the right. Fetch the brass key, reach the glowing exit, "
      + "and mind the dead ends — each wrong turn is counted.";
    el("overlay-stats").innerHTML =
      statCard("Depths", "5") + statCard("Keys", "1 → 3")
      + statCard("Clock", "timed") + statCard("Map", "fills in");
    el("overlay-button").textContent = "Light the lantern ▸";
  } else if (kind === "paused") {
    el("overlay-eyebrow").textContent = level.spec.name;
    el("overlay-title").textContent = "Paused";
    el("overlay-body").textContent =
      "The clock is held at " + formatClock(levelClock(level))
      + ". The maze waits, the sentry waits.";
    el("overlay-stats").innerHTML =
      statCard("Steps", level.steps) + statCard("Wrong turns", level.wrongTurns)
      + statCard("Mapped", mappedPercent(level) + "%");
    el("overlay-button").textContent = "Keep walking ▸";
  } else if (kind === "level-done") {
    el("overlay-eyebrow").textContent = level.spec.name + " — escaped";
    el("overlay-title").textContent = "Exit reached ✦";
    el("overlay-body").textContent =
      "Depth " + (campaign.levelIndex + 1) + " cleared in "
      + formatClock(levelClock(level)) + " (par " + formatPar(level.spec.parSeconds)
      + "). " + campaign.finishedLevels.length + " of " + LEVELS.length
      + " depths escaped — the lantern burns on.";
    el("overlay-stats").innerHTML =
      statCard("Time", formatClock(levelClock(level)))
      + statCard("Steps", level.steps)
      + statCard("Wrong turns", level.wrongTurns)
      + statCard("Gems", level.gemsHeld)
      + statCard("Mapped", mappedPercent(level) + "%")
      + statCard("Depth score", score);
    el("overlay-button").textContent = "Descend ▸";
  } else if (kind === "campaign-done") {
    el("overlay-eyebrow").textContent = "All five depths escaped";
    el("overlay-title").textContent = "Lantern Keeper ✦";
    el("overlay-body").textContent =
      "Every key found and every exit reached, depth by depth. "
      + "Your run is timed, counted and chalked below.";
    el("overlay-stats").innerHTML =
      statCard("Total time", formatClock(campaign.totalTime))
      + statCard("Total steps", campaign.totalSteps)
      + statCard("Wrong turns", campaign.totalWrong)
      + statCard("Gems", campaign.totalGems)
      + statCard("Final score", campaign.totalScore);
    el("overlay-button").textContent = "New labyrinth ▸";
  }
  buildLevelPicker();
}

function hideOverlay() {
  el("overlay").classList.add("hidden");
}

function buildLevelPicker() {
  const picker = el("level-picker");
  picker.innerHTML = "";
  LEVELS.forEach((spec, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = (index + 1) + ". " + spec.name;
    if (index === campaign.levelIndex) button.className = "current";
    button.addEventListener("click", () => {
      // Picking a depth starts a fresh run there: totals never carry over.
      const fresh = createCampaign(campaign.seed);
      Object.assign(campaign, fresh);
      startLevel(campaign, index);
      campaign.phase = "playing";
      hideOverlay();
      refreshAll();
    });
    picker.appendChild(button);
  });
}

function buildDepthList() {
  const list = el("depth-list");
  list.innerHTML = "";
  LEVELS.forEach((spec, index) => {
    const row = document.createElement("li");
    const done = campaign.finishedLevels[index];
    if (index === campaign.levelIndex && campaign.phase !== "campaign-done") {
      row.className = "current";
    } else if (done) row.className = "done";
    row.innerHTML = "<span><b>" + (index + 1) + ". " + spec.name + "</b></span><span>"
      + (done ? "✓ " + formatClock(done.time) : "par " + formatPar(spec.parSeconds))
      + "</span>";
    list.appendChild(row);
  });
}

function refreshHud() {
  const level = campaign.level;
  el("hud-level").textContent = (campaign.levelIndex + 1) + " / " + LEVELS.length;
  el("hud-time").textContent = formatClock(levelClock(level));
  el("hud-par").textContent = formatPar(level.spec.parSeconds);
  el("hud-steps").textContent = level.steps;
  el("hud-wrong").textContent = level.wrongTurns;
  el("hud-keys").textContent = level.keysHeld + " / " + level.keys.length;
  el("hud-gems").textContent = level.gemsHeld;
  el("hud-score").textContent = campaign.totalScore
    + (campaign.phase === "playing" || campaign.phase === "paused"
      ? levelScore(campaign) : 0);
  el("map-percent").textContent = mappedPercent(level) + "% mapped";
  el("oil-fill").style.width = (level.oil / 5 * 100) + "%";
  el("oil-count").textContent = level.oil;
  el("route-fill").style.width = routePercent(level) + "%";
  el("route-count").textContent = routePercent(level) + "%";
  el("objective-title").textContent =
    "Depth " + (campaign.levelIndex + 1) + " — " + level.spec.name;
  el("objective").textContent = level.keysHeld >= level.keys.length
    ? "All keys held. Follow the green compass needle to the open exit."
    : "Find " + level.keys.length + (level.keys.length > 1 ? " brass keys" : " the brass key")
      + " (" + level.keysHeld + " held), then reach the exit. " + level.spec.lesson;
  const toast = el("toast");
  if (level.message && level.elapsed < level.messageUntil) {
    toast.textContent = level.message;
    toast.classList.add("show");
  } else {
    toast.classList.remove("show");
  }
}

function refreshAll() {
  refreshHud();
  buildDepthList();
}

function glideSprites(level, dt) {
  const speed = Math.min(1, dt * 11);
  const player = level.player;
  player.renderX += (player.x - player.renderX) * speed;
  player.renderY += (player.y - player.renderY) * speed;
  for (const sentry of level.sentries) {
    sentry.renderX += (sentry.x - sentry.renderX) * Math.min(1, dt * 6);
    sentry.renderY += (sentry.y - sentry.renderY) * Math.min(1, dt * 6);
  }
}

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  const level = campaign.level;

  if (campaign.phase === "playing") {
    level.elapsed += dt;
    const sentryEvent = moveSentries(campaign, dt, level.elapsed);
    if (sentryEvent) playEvent(sentryEvent);

    stepClock += dt;
    const interval = input.sprinting ? 0.085 : 0.145;
    if (stepClock >= interval) {
      stepClock = 0;
      if (level.walkQueue.length) {
        const next = level.walkQueue[0];
        const dx = next.x - level.player.x;
        const dy = next.y - level.player.y;
        if (Math.abs(dx) + Math.abs(dy) === 1) {
          level.walkQueue.shift();
          takeStep(dx, dy);
        } else {
          level.walkQueue = [];
        }
      } else {
        const held = input.heldDirection();
        if (held) takeStep(held.dx, held.dy);
      }
    }
    refreshHud();
  }

  glideSprites(level, dt);
  drawBoard(boardCtx, board, campaign, level.elapsed);
  drawMinimap(minimapCtx, minimap, campaign, level.elapsed);
  requestAnimationFrame(frame);
}

el("seed-label").textContent = "Seed " + seed + " — same seed, same labyrinth";
if (campaign.phase === "title") showOverlay("title");
else if (campaign.phase === "campaign-done") showOverlay("campaign-done");
else hideOverlay();
refreshAll();
requestAnimationFrame(frame);
