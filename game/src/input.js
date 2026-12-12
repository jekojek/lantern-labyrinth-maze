// Keyboard and mouse. Directions are named once, here, so left is always
// left: ArrowLeft and A move dx = -1, ArrowRight and D move dx = +1.

export const KEY_DIRECTIONS = {
  arrowup: { dx: 0, dy: -1, name: "up" },
  w: { dx: 0, dy: -1, name: "up" },
  arrowdown: { dx: 0, dy: 1, name: "down" },
  s: { dx: 0, dy: 1, name: "down" },
  arrowleft: { dx: -1, dy: 0, name: "left" },
  a: { dx: -1, dy: 0, name: "left" },
  arrowright: { dx: 1, dy: 0, name: "right" },
  d: { dx: 1, dy: 0, name: "right" },
};

export function createInput(handlers) {
  const held = [];
  const input = {
    sprinting: false,
    heldDirection() {
      return held.length ? held[held.length - 1] : null;
    },
    clearHeld() {
      held.length = 0;
    },
  };

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "shift") input.sprinting = true;
    const direction = KEY_DIRECTIONS[key];
    if (direction) {
      event.preventDefault();
      if (!held.some((d) => d.name === direction.name)) held.push(direction);
      handlers.onDirection(direction);
      return;
    }
    if (key === " " || key === "f") {
      event.preventDefault();
      handlers.onFlare();
    } else if (key === "r") handlers.onRestart();
    else if (key === "p" || key === "escape") handlers.onPause();
    else if (key === "m") handlers.onSound();
    else if (key === "enter") handlers.onConfirm();
  });

  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "shift") input.sprinting = false;
    const direction = KEY_DIRECTIONS[key];
    if (direction) {
      const at = held.findIndex((d) => d.name === direction.name);
      if (at >= 0) held.splice(at, 1);
    }
  });

  return input;
}

export function tileFromClick(canvas, level, event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const tile = Math.min(canvas.width / level.width, canvas.height / level.height);
  const originX = (canvas.width - tile * level.width) / 2;
  const originY = (canvas.height - tile * level.height) / 2;
  return {
    x: Math.floor((px - originX) / tile),
    y: Math.floor((py - originY) / tile),
  };
}
