// Drag to turn the box any way at all, even upside-down: the box follows the
// pointer like a ball in your hand. A flick keeps it turning for a moment
// (gentle inertia). The wheel or a pinch zooms.
//
// This only reads the pointer. The stage owns the camera: it gets
//   onStart()                    the teacher takes over (stop any eased move)
//   onTurn(axis, angle)          turn by angle (radians) about axis, a unit
//                                vector in screen space: x right, y up, z out
//   onZoom(factor)               multiply the zoom by factor

import { reducedMotion } from './anim.js';

const SPEED = 0.9;        // a drag the stage's height turns the box this many half-turns
const DAMPING = 170;      // ms for a flick to slow to about a third
const FLICK_WINDOW = 80;  // ms of movement that set a flick's speed

export function createTurnControls(element, { onStart, onTurn, onZoom }) {
  const pointers = new Map(); // id -> { x, y }
  let spin = null;            // after a flick: { axis, rate } in radians per ms
  let recent = [];            // the last moves: { t, x, y, angle, axis }
  let pinch = 0;

  const perPixel = () => (SPEED * Math.PI) / Math.max(200, element.clientHeight);

  function turnBy(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    // Moving right turns about the screen's up axis; moving down about its right axis
    const axis = [dy / len, dx / len, 0];
    const angle = len * perPixel();
    onTurn(axis, angle);
    return { axis, angle };
  }

  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    spin = null;
    recent = [];
    if (pointers.size === 2) pinch = spread();
    onStart();
  });

  element.addEventListener('pointermove', (event) => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    p.x = event.clientX;
    p.y = event.clientY;
    if (pointers.size === 1) {
      const moved = turnBy(dx, dy);
      if (moved) {
        recent.push({ t: event.timeStamp, ...moved });
        while (recent.length && event.timeStamp - recent[0].t > FLICK_WINDOW) recent.shift();
      }
    } else if (pointers.size === 2) {
      const now = spread();
      if (pinch > 0 && now > 0) onZoom(now / pinch);
      pinch = now;
    }
  });

  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size === 1) {
      recent = []; // one finger left after a pinch: no flick
      return;
    }
    if (pointers.size || reducedMotion() || recent.length < 2) return;
    // A flick: keep turning the way the pointer was going, slowing down
    const span = Math.max(16, event.timeStamp - recent[0].t);
    if (event.timeStamp - recent[recent.length - 1].t > 50) return; // it stopped before letting go
    const total = recent.reduce((sum, m) => sum + m.angle, 0);
    const last = recent[recent.length - 1];
    spin = { axis: last.axis, rate: total / span };
    recent = [];
  }
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);

  function spread() {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  element.addEventListener('wheel', (event) => {
    event.preventDefault();
    const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const delta = Math.max(-120, Math.min(120, event.deltaY * lines));
    onStart();
    spin = null;
    onZoom(Math.exp(-delta * 0.0022));
  }, { passive: false });

  return {
    // Runs once a frame; returns true while a flick is still turning the box.
    update(dt) {
      if (!spin) return false;
      onTurn(spin.axis, spin.rate * dt);
      spin.rate *= Math.exp(-dt / DAMPING);
      if (spin.rate < 0.00002) spin = null;
      return true;
    },
    stop() {
      spin = null;
    },
  };
}
