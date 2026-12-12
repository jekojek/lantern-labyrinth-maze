// Tiny WebAudio cues, synthesised in code: no audio files to ship.
// A step ticks, a key chimes, a trap thuds, the exit lands like a bell.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(frequency, seconds, type, gain, slideTo) {
  if (muted) return;
  try {
    context = context || new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume();
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    const now = context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    volume.gain.setValueAtTime(gain, now);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds);
  } catch (error) {
    // Sound is garnish; a silent browser still plays the whole game.
  }
}

export function playEvent(event) {
  if (event === "step") tone(220, 0.05, "triangle", 0.015);
  else if (event === "bump") tone(90, 0.09, "square", 0.03, 60);
  else if (event === "key") { tone(880, 0.14, "sine", 0.06); tone(1318, 0.2, "sine", 0.05); }
  else if (event === "gem") tone(1568, 0.12, "sine", 0.045, 2093);
  else if (event === "oil") tone(520, 0.16, "triangle", 0.05, 780);
  else if (event === "trap" || event === "caught") tone(140, 0.28, "sawtooth", 0.07, 55);
  else if (event === "dead-end") tone(330, 0.16, "triangle", 0.04, 247);
  else if (event === "portal") tone(392, 0.34, "sine", 0.06, 1175);
  else if (event === "flare") tone(659, 0.3, "triangle", 0.05, 988);
  else if (event === "exit-locked") tone(196, 0.2, "square", 0.04, 147);
  else if (event === "exit-open" || event === "win") {
    [523, 659, 784, 1047].forEach((note, i) =>
      setTimeout(() => tone(note, 0.32, "sine", 0.06), i * 110));
  }
}
