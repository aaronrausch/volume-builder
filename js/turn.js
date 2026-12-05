// Drag to turn the box, the same two ways the arrow keys do. Sideways spins
// it about its own up direction, like a turntable; up and down tips it toward
// or away from the class with no limit, so it can go all the way over. A drag
// never rolls the box sideways. A flick keeps it turning for a moment (gentle
// inertia). The wheel or a pinch zooms.
//
// This only reads the pointer. The stage owns the camera: it gets
//   onStart()                    the teacher takes over (stop any eased move)
//   onTurn(spin, tip)            radians: spin for sideways movement (the
//                                pointer moved right), tip for up and down
//                                (the pointer moved down)
//   onZoom(factor, smooth)       multiply the zoom by factor (smooth: eased, for the wheel)
//   grab(event)                  true to leave this press alone (it's the chisel's)

import { reducedMotion } from './anim.js';

const SPEED = 0.9;        // a drag the stage's height turns the box this many half-turns
const DAMPING = 170;      // ms for a flick to slow to about a third
const FLICK_WINDOW = 80;  // ms of movement that set a flick's speed

export function createTurnControls(element, { onStart, onTurn, onZoom, grab = () => false }) {
  const pointers = new Map(); // id -> { x, y }
  let flick = null;           // after a flick: { spin, tip } in radians per ms
  let recent = [];            // the last moves: { t, spin, tip }
  let pinch = 0;

  const perPixel = () => (SPEED * Math.PI) / Math.max(200, element.clientHeight);

  function turnBy(dx, dy) {
    if (!dx && !dy) return null;
    const k = perPixel();
    const move = { spin: dx * k, tip: dy * k };
    onTurn(move.spin, move.tip);
    return move;
  }

  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Something else (the chisel) can take a one-finger press for itself
    if (!pointers.size && grab(event)) return;
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    flick = null;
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
    const sum = (key) => recent.reduce((total, m) => total + m[key], 0);
    flick = { spin: sum('spin') / span, tip: sum('tip') / span };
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
    const delta = Math.max(-200, Math.min(200, event.deltaY * lines));
    onStart();
    flick = null;
    onZoom(Math.exp(-delta * 0.0032), true); // eased: a mouse wheel's steps glide
  }, { passive: false });

  return {
    // Runs once a frame; returns true while a flick is still turning the box.
    update(dt) {
      if (!flick) return false;
      onTurn(flick.spin * dt, flick.tip * dt);
      const fade = Math.exp(-dt / DAMPING);
      flick.spin *= fade;
      flick.tip *= fade;
      if (Math.hypot(flick.spin, flick.tip) < 0.00002) flick = null;
      return true;
    },
    stop() {
      flick = null;
    },
  };
}
