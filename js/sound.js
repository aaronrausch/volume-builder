// Every sound is made with the Web Audio API, so the app has no audio files.
// Sounds are soft and short. Browsers only allow sound after the first click
// or key press, so the audio starts then (unlock).

import { MAX_CLICKS_PER_SECOND } from './config.js';

const VOLUME = 0.9;
let ctx = null;
let master = null;
let muted = false;
let paused = false; // Pause holds a build's sounds too (the rising tone stops mid-note)

function audio() {
  if (!ctx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended' && !paused) ctx.resume();
  return ctx;
}

// Starts the audio on the first click or key press.
export function unlock() {
  const start = () => audio();
  addEventListener('pointerdown', start, { once: true, capture: true });
  addEventListener('keydown', start, { once: true, capture: true });
}

export function setMuted(on) {
  muted = on;
  if (master) master.gain.setTargetAtTime(on ? 0 : VOLUME, ctx.currentTime, 0.02);
}

export function setPaused(on) {
  paused = on;
  if (!ctx) return;
  if (on) ctx.suspend();
  else ctx.resume();
}

// One short note: a quick fade in, then a smooth fall to silence.
function note({ type = 'sine', freq, to, dur, gain, attack = 0.005, delay = 0 }) {
  const c = audio();
  if (!c || muted) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// A soft click as cubes land. Never more than MAX_CLICKS_PER_SECOND, so a fast
// build never turns into a buzz.
let lastClick = -1;
export function click() {
  const c = audio();
  if (!c || muted) return;
  if (c.currentTime - lastClick < 1 / MAX_CLICKS_PER_SECOND) return;
  lastClick = c.currentTime;
  const f = 1250 + Math.random() * 180;
  note({ freq: f, to: f * 0.72, dur: 0.06, gain: 0.07, attack: 0.002 });
  note({ type: 'triangle', freq: f / 2, dur: 0.045, gain: 0.025, attack: 0.002 });
}

// A soft thump when a whole layer drops.
export function thump() {
  note({ freq: 140, to: 68, dur: 0.24, gain: 0.2, attack: 0.004 });
  note({ type: 'triangle', freq: 290, to: 150, dur: 0.07, gain: 0.03, attack: 0.002 });
}

// A gentle chime on a reveal or a correct answer.
export function chime() {
  [659.25, 987.77, 1318.51].forEach((freq, i) => {
    note({ freq, dur: 1.2, gain: 0.07 - i * 0.017, attack: 0.012, delay: i * 0.07 });
  });
}

// A soft low tone for a wrong answer.
export function low() {
  note({ type: 'triangle', freq: 196, to: 174.6, dur: 0.38, gain: 0.08, attack: 0.02 });
}

// A tick in the last seconds of the timer.
export function tick() {
  note({ freq: 1900, dur: 0.035, gain: 0.05, attack: 0.001 });
}

// A gentle rising tone while the solid grows, for ms milliseconds.
// Returns stop(), which fades it out early.
export function rise(ms) {
  const c = audio();
  if (!c || muted) return () => {};
  const t0 = c.currentTime;
  const dur = ms / 1000;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.05, t0 + Math.min(0.3, dur / 3));
  g.gain.setValueAtTime(0.05, t0 + Math.max(0.3, dur - 0.35));
  g.gain.linearRampToValueAtTime(0, t0 + dur);
  g.connect(master);
  const oscs = [[220, 440, 'sine', 1], [330, 660, 'sine', 0.35]].map(([from, to, type, level]) => {
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const mix = c.createGain();
    mix.gain.value = level;
    osc.connect(mix).connect(g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    return osc;
  });
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, 0.06);
    for (const osc of oscs) {
      try { osc.stop(now + 0.35); } catch { /* already stopped */ }
    }
  };
}

// The sounds that go with a build's events (see build() in scene.js):
// clicks as cubes land, a thump per layer, and a rising tone for a solid.
// Returns stop() for a rising tone, so a cancelled build goes quiet.
export function forBuild(event, style) {
  if (event.type === 'land') click();
  else if (event.type === 'base' && style === 'solid') thump();
  else if (event.type === 'layer' && style === 'cubes') thump();
  else if (event.type === 'rise') return rise(event.ms);
  return null;
}
