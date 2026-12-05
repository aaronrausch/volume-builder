// Composite shapes: up to three boxes, A, B and C. A sits on the floor. B
// joins A, and C joins A or B, on any side (right, left, back, front or top),
// slid to one end of that side, the middle or the other end. B or C can be
// cut out of A instead: a notch flush with that side of A.
// No drawing here, so it is tested on its own (tests/composite.test.js).
//
// A box: { size: [l, w, h], to, face, slide, cut }  (to: 0 for A, 1 for B)
// A part (where it sits): { tag, at: [x, y, z], size: [l, w, h], cut, to }
// Positions are in cubes: x along the length, y up, z along the width
// (toward the front).

import { randomInt } from './math.js';

export const FACES = ['right', 'left', 'back', 'front', 'top'];
export const SLIDES = ['start', 'middle', 'end'];
export const TAGS = ['A', 'B', 'C'];

const vol = ([l, w, h]) => l * w * h;
// A part's extent along x, y and z: [[x0, x1], [y0, y1], [z0, z1]]
const extent = ({ at, size }) => [[at[0], at[0] + size[0]], [at[1], at[1] + size[2]], [at[2], at[2] + size[1]]];
const overlap1 = ([a0, a1], [b0, b1]) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
const overlapVol = (p, q) => {
  const a = extent(p);
  const b = extent(q);
  return overlap1(a[0], b[0]) * overlap1(a[1], b[1]) * overlap1(a[2], b[2]);
};

// Where along a side a box slides: lined up with one end, centered, or
// lined up with the other end
function along(t0, T, B, slide) {
  if (slide === 'start') return t0;
  if (slide === 'end') return t0 + T - B;
  return t0 + Math.floor((T - B) / 2);
}

// Where box b sits on target part t. Joined boxes sit outside t, on the
// floor of t (or on its top); cut boxes sit inside t, flush with that side
// and with its top, so the notch shows from above.
export function place(t, size, face, slide, cut = false) {
  const [tx, ty, tz] = t.at;
  const [tl, tw, th] = t.size;
  const [bl, bw, bh] = size;
  // Right and left slide from the front (start) to the back (end); back and
  // front slide from the left to the right; top from the back-left corner
  // to the front-right one.
  const zFront = tz + tw - bw;
  const zBack = tz;
  const zMid = tz + Math.floor((tw - bw) / 2);
  const zBy = { start: zFront, middle: zMid, end: zBack }[slide];
  const xBy = along(tx, tl, bl, slide);
  const topY = ty + th - bh;
  if (cut) {
    return {
      right: [tx + tl - bl, topY, zBy],
      left: [tx, topY, zBy],
      back: [xBy, topY, tz],
      front: [xBy, topY, tz + tw - bw],
      top: [xBy, topY, { start: zBack, middle: zMid, end: zFront }[slide]],
    }[face];
  }
  return {
    right: [tx + tl, ty, zBy],
    left: [tx - bl, ty, zBy],
    back: [xBy, ty, tz - bw],
    front: [xBy, ty, tz + tw],
    top: [xBy, ty + th, { start: zBack, middle: zMid, end: zFront }[slide]],
  }[face];
}

// Every box placed: A at the origin, then B and C in turn
export function placeParts(boxes) {
  const parts = [];
  boxes.forEach((box, i) => {
    if (i === 0) {
      parts.push({ tag: 'A', at: [0, 0, 0], size: [...box.size], cut: false, to: null });
      return;
    }
    const to = box.cut ? 0 : Math.min(box.to ?? 0, i - 1);
    parts.push({
      tag: TAGS[i], at: place(parts[to], box.size, box.face, box.slide, box.cut), size: [...box.size],
      cut: Boolean(box.cut), to, face: box.face,
    });
  });
  return parts;
}

// The shape's volume: the joined boxes added up, the cut-outs taken away
export function compositeVolume(parts) {
  return parts.reduce((sum, p) => sum + (p.cut ? -vol(p.size) : vol(p.size)), 0);
}

// The largest each side of box i can be: on a top or as a cut-out, it can't
// be bigger than the box it sits on or in
export function sizeLimits(boxes, i, maxSide) {
  if (i === 0) return [maxSide, maxSide, maxSide];
  const box = boxes[i];
  const host = boxes[box.cut ? 0 : Math.min(box.to ?? 0, i - 1)];
  if (box.cut) return [...host.size];
  if (box.face === 'top') return [host.size[0], host.size[1], maxSide];
  return [maxSide, maxSide, maxSide];
}

// Is the shape sound? Joined boxes never overlap, never hang over a notch
// and never cover one up; cut-outs stay inside A, leave some of it, and
// never overlap each other; nothing joins a cut-out.
export function isValid(boxes) {
  const parts = placeParts(boxes);
  const A = parts[0];
  const solids = parts.filter((p) => !p.cut);
  const cuts = parts.filter((p) => p.cut);
  for (let i = 1; i < boxes.length; i++) {
    const box = boxes[i];
    if (box.size.some((v) => v < 1)) return false;
    if (!box.cut && box.to != null && boxes[box.to]?.cut) return false;
    const limits = sizeLimits(boxes, i, Infinity);
    if (box.size.some((v, k) => v > limits[k])) return false;
  }
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) if (overlapVol(solids[i], solids[j]) > 0) return false;
  }
  let removed = 0;
  for (let i = 0; i < cuts.length; i++) {
    const c = cuts[i];
    if (overlapVol(c, A) !== vol(c.size)) return false; // not wholly inside A
    removed += vol(c.size);
    for (let j = i + 1; j < cuts.length; j++) if (overlapVol(c, cuts[j]) > 0) return false;
    // The space just outside the notch's open sides must stay clear
    const [ax, ay, az] = extent(A);
    const [cx, cy, cz] = extent(c);
    const grow = (range, outer) => [range[0] === outer[0] ? range[0] - 1 : range[0], range[1] === outer[1] ? range[1] + 1 : range[1]];
    const [gx, gy, gz] = [grow(cx, ax), grow(cy, ay), grow(cz, az)];
    const mouth = { at: [gx[0], gy[0], gz[0]], size: [gx[1] - gx[0], gz[1] - gz[0], gy[1] - gy[0]] };
    for (const s of solids) if (s !== A && overlapVol(mouth, s) > 0) return false;
  }
  return removed < vol(A.size);
}

// For box i, the first side and slide that make a sound shape, trying its
// own side first. Returns { face, slide } or null.
export function findSpot(boxes, i) {
  const box = boxes[i];
  const faces = [box.face, ...FACES.filter((f) => f !== box.face)];
  const slides = [box.slide, ...SLIDES.filter((s) => s !== box.slide)];
  for (const face of faces) {
    for (const slide of slides) {
      const next = boxes.map((b, k) => (k === i ? { ...b, face, slide } : b));
      if (isValid(next)) return { face, slide };
    }
  }
  return null;
}

// ---------- What the class can see ----------

// The direction toward the camera in the start view (turn 35°, tilt 28°):
// right, up and toward the front
export const START_DIR = [0.506, 0.469, 0.723];

// Is cell [x, y, z] filled: in a joined box and not in a cut-out
function filledAt(c, solids, cuts) {
  const inPart = (p) => p.ext.every(([lo, hi], k) => c[k] >= lo && c[k] < hi);
  return solids.some(inPart) && !cuts.some(inPart);
}

// Does a ray from point p toward the camera pass through a filled cell
// before it leaves the shape's bounds? (Steps cell by cell.)
function blocked(p, dir, solids, cuts, top) {
  const c = p.map(Math.floor);
  const tDelta = dir.map((d) => (d > 0 ? 1 / d : Infinity));
  const tMax = dir.map((d, k) => (d > 0 ? (c[k] + 1 - p[k]) / d : Infinity));
  for (let n = 0; n < 1000; n++) {
    if (filledAt(c, solids, cuts)) return true;
    const k = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : (tMax[1] < tMax[2] ? 1 : 2);
    c[k] += 1;
    tMax[k] += tDelta[k];
    if (c[k] >= top[k]) return false;
  }
  return false;
}

// For each part, how much of it the class sees from the start view: the
// share of its right, top and front faces (weighted by their size on screen)
// that nothing covers. Cut-outs get null. Samples up to 10 × 10 points a face.
export function visibleShares(boxes, dir = START_DIR) {
  const parts = placeParts(boxes).map((p) => ({ ...p, ext: extent(p) }));
  const solids = parts.filter((p) => !p.cut);
  const cuts = parts.filter((p) => p.cut);
  const top = [0, 1, 2].map((k) => Math.max(...solids.map((p) => p.ext[k][1])));
  return parts.map((part) => {
    if (part.cut) return null;
    let seen = 0;
    let total = 0;
    // Face k is the part's far side along axis k (right, top, front)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [0, 1, 2].filter((m) => m !== k);
      const [a0, a1] = part.ext[a];
      const [b0, b1] = part.ext[b];
      const sa = Math.max(1, Math.ceil((a1 - a0) / 10));
      const sb = Math.max(1, Math.ceil((b1 - b0) / 10));
      let shown = 0;
      let count = 0;
      for (let u = a0; u < a1; u += sa) {
        for (let v = b0; v < b1; v += sb) {
          const cell = [];
          cell[k] = part.ext[k][1] - 1;
          cell[a] = u;
          cell[b] = v;
          if (!filledAt(cell, solids, cuts)) continue; // cut away: the notch shows instead
          count += 1;
          const p = [];
          p[k] = part.ext[k][1] + 1e-4;
          p[a] = u + 0.5;
          p[b] = v + 0.5;
          if (!blocked(p, dir, solids, cuts, top)) shown += 1;
        }
      }
      const area = (a1 - a0) * (b1 - b0) * dir[k];
      if (count) seen += (shown / count) * area;
      total += area;
    }
    return total ? seen / total : 0;
  });
}

// Every joined box shows at least this share of itself from the start view
export const MIN_VISIBLE = 0.35;
export const clearView = (boxes) => visibleShares(boxes).every((s) => s === null || s >= MIN_VISIBLE);

// ---------- Random problems ----------

// A random composite shape with sides from min to max: two boxes joined,
// three joined, or one cut out of another. kind: 'two', 'three', 'cut' or
// 'any'. Every shape is sound, a cut-out always leaves a clear notch, and
// no box hides behind another from the start view.
export function randomComposite(random = Math.random, { min = 2, max = 8 } = {}, kind = 'any') {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const k = kind === 'any' ? pick(['two', 'two', 'three', 'cut']) : kind;
  const side = (lo = min, hi = max) => randomInt(Math.max(1, lo), Math.max(Math.max(1, lo), hi), random);
  for (let tries = 0; tries < 400; tries++) {
    const a = [side(), side(), side()];
    const boxes = [{ size: a }];
    if (k === 'cut') {
      // A notch smaller than A on every side, at least 1 cube
      const size = a.map((v) => side(1, Math.max(1, v - 1)));
      boxes.push({ size, cut: true, face: pick(['right', 'front', 'top']), slide: pick(SLIDES) });
    } else {
      const count = k === 'three' ? 2 : 1;
      for (let i = 1; i <= count; i++) {
        const face = pick(['right', 'right', 'back', 'left', 'front', 'top']);
        const to = i === 2 ? pick([0, 1]) : 0;
        const host = boxes[to].size;
        const size = face === 'top'
          ? [side(1, host[0]), side(1, host[1]), side(1, max)]
          : [side(), side(), side()];
        boxes.push({ size, to, face, slide: pick(SLIDES), cut: false });
      }
    }
    if (isValid(boxes) && compositeVolume(placeParts(boxes)) > 0 && clearView(boxes)) return boxes;
  }
  // Very unlikely: a plain L shape
  return [{ size: [max, min, min] }, { size: [min, min, min], to: 0, face: 'right', slide: 'start', cut: false }];
}

// The shape's outline from above, for checking only: which cells are filled
export function filledCells(boxes) {
  const parts = placeParts(boxes);
  const cells = new Set();
  for (const p of parts.filter((q) => !q.cut)) {
    const [[x0, x1], [y0, y1], [z0, z1]] = extent(p);
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) cells.add(`${x},${y},${z}`);
  }
  for (const p of parts.filter((q) => q.cut)) {
    const [[x0, x1], [y0, y1], [z0, z1]] = extent(p);
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) cells.delete(`${x},${y},${z}`);
  }
  return cells;
}
