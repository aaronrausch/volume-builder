// One animation engine for everything: one easing curve, the durations in
// config.js, and tweens that can be cancelled cleanly. A single frame loop
// runs the tweens first, then anything that draws (the 3D stage).

import { EASE } from './config.js';

// cubic-bezier(x1, y1, x2, y2) as a function of time 0..1, like CSS.
function bezier([x1, y1, x2, y2]) {
  const cx = 3 * x1; const bx = 3 * (x2 - x1) - cx; const ax = 1 - cx - bx;
  const cy = 3 * y1; const by = 3 * (y2 - y1) - cy; const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) break;
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    // Fall back to bisection if Newton wandered off
    if (t < 0 || t > 1 || Math.abs(sampleX(t) - x) > 1e-4) {
      let lo = 0; let hi = 1; t = x;
      for (let i = 0; i < 30; i++) {
        if (sampleX(t) < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
    }
    return sampleY(t);
  };
}

export const ease = bezier(EASE);

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
// With "reduce motion" on, every tween finishes at once.
export const reducedMotion = () => motionQuery.matches;

const tweens = new Set();
const drawers = new Set();
let running = false;

function frame(now) {
  for (const t of [...tweens]) t.step(now);
  for (const draw of drawers) draw(now);
  requestAnimationFrame(frame);
}

function start() {
  if (running) return;
  running = true;
  requestAnimationFrame(frame);
}

// Runs fn(now) on every frame, after the tweens.
export function onFrame(fn) {
  drawers.add(fn);
  start();
  return () => drawers.delete(fn);
}

// Animates from 0 to 1 over `duration` ms, calling update(easedProgress).
// Returns { cancel(), finish(), done }. A cancelled tween stops where it is.
export function tween(duration, update, { easing = ease, onDone } = {}) {
  let startTime = null;
  let finished = false;
  const handle = {
    get done() { return finished; },
    cancel() {
      finished = true;
      tweens.delete(handle);
    },
    finish() {
      if (finished) return;
      handle.cancel();
      update(1);
      onDone?.();
    },
    step(now) {
      if (startTime === null) startTime = now;
      const t = duration > 0 ? (now - startTime) / duration : 1;
      if (t >= 1) handle.finish();
      else update(easing(t));
    },
  };
  if (duration <= 0 || reducedMotion()) {
    handle.finish();
    return handle;
  }
  tweens.add(handle);
  start();
  return handle;
}

export const lerp = (a, b, t) => a + (b - a) * t;
