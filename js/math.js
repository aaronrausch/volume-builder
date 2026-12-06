// Pure functions only: no DOM, no Three.js. Tested with `node --test tests/`.

import { BUILD } from './config.js';

export function volume(l, w, h) {
  return l * w * h;
}

// Cubes you can't see from the start view (top, front and right side showing).
export function hiddenCount(l, w, h) {
  return Math.max(0, l - 1) * Math.max(0, w - 1) * Math.max(0, h - 1);
}

// "cubes" when every side fits the cube limit and Solid isn't forced, otherwise "solid".
export function renderStyle(sides, cubeLimit, forceSolid) {
  if (forceSolid) return 'solid';
  return sides.some((s) => s > cubeLimit) ? 'solid' : 'cubes';
}

// Every box with volume n and no side over maxSide, as sorted triples a ≤ b ≤ c.
// Turned boxes count once. Listed by a, then b.
export function boxesWithVolume(n, maxSide = 100) {
  const boxes = [];
  for (let a = 1; a * a * a <= n; a++) {
    if (n % a !== 0) continue;
    const rest = n / a;
    for (let b = a; b * b <= rest; b++) {
      if (rest % b !== 0) continue;
      const c = rest / b;
      if (c <= maxSide) boxes.push([a, b, c]);
    }
  }
  return boxes;
}

export function sortedSides(box) {
  return [...box].sort((x, y) => x - y);
}

// Turned boxes are the same box: compare sorted side lengths.
export function sameBox(a, b) {
  const sa = sortedSides(a);
  const sb = sortedSides(b);
  return sa.length === sb.length && sa.every((s, i) => s === sb[i]);
}

export function randomInt(min, max, random = Math.random) {
  return min + Math.floor(random() * (max - min + 1));
}

// [length, width, height], each a whole number from minSide to maxSide.
export function randomBox(minSide, maxSide, random = Math.random) {
  return [0, 1, 2].map(() => randomInt(minSide, maxSide, random));
}

// Build's Random box: any side from 1 to maxSide, but mostly small. About
// 82% of sides are 1 to 10, 15% are 11 to 20, and 3% are 21 to maxSide
// (leaning toward the low end), so about 1 box in 11 has a side over 20.
export function randomBuildSide(random = Math.random, maxSide = 100) {
  const r = random();
  if (r < 0.82) return randomInt(1, 10, random);
  if (r < 0.97) return randomInt(11, 20, random);
  return 21 + Math.floor((maxSide - 20) * random() ** 2);
}

export function randomBuildBox(random = Math.random, maxSide = 100) {
  return [0, 1, 2].map(() => randomBuildSide(random, maxSide));
}

export function missingSide(volumeValue, side1, side2) {
  return volumeValue / (side1 * side2);
}

// How often the solid's grid draws a line: every 1, 5 or 10 units.
// unitPixels is how many screen pixels one unit covers.
export function gridStep(unitPixels, minPixels = 8) {
  if (unitPixels >= minPixels) return 1;
  if (unitPixels * 5 >= minPixels) return 5;
  return 10;
}

// Where a 3D point lands on screen in a view turned `turn` degrees toward the
// right side and tilted `tilt` degrees down. x runs along the length, y up, z
// toward the viewer. Returns [right, up].
export function projectPoint([x, y, z], turn, tilt) {
  const t = (turn * Math.PI) / 180;
  const p = (tilt * Math.PI) / 180;
  return [
    x * Math.cos(t) - z * Math.sin(t),
    -x * Math.sin(p) * Math.sin(t) + y * Math.cos(p) - z * Math.sin(p) * Math.cos(t),
  ];
}

// How near a point is to the viewer in that view (bigger is nearer).
export function viewDepth([x, y, z], turn, tilt) {
  const t = (turn * Math.PI) / 180;
  const p = (tilt * Math.PI) / 180;
  return x * Math.sin(t) * Math.cos(p) + y * Math.sin(p) + z * Math.cos(t) * Math.cos(p);
}

// Level: the upright view closest to how the box is seen now. toward is the
// direction from the box to the viewer and up is the screen's up direction,
// both in the box's coordinates (y up). It keeps the turn; a view from below
// becomes the same tilt from above. Returns { theta, phi } (radians) for a
// turn toward the right side and a tilt down from straight above.
export function levelView([tx, ty, tz], [ux, , uz]) {
  const theta = Math.abs(ty) < 0.999 ? Math.atan2(tx, tz) : Math.atan2(-ux, -uz);
  let phi = Math.acos(Math.max(-1, Math.min(1, ty)));
  if (phi > Math.PI / 2) phi = Math.PI - phi;
  return { theta, phi };
}

// Which way "up" points on screen. up is the box's up direction seen from the
// camera: x right, y up, z toward the viewer. angle is in radians, 0 straight
// up, positive leaning right. level is true while the box stands on its feet
// on screen, seen from above or below (looking straight down or up counts);
// false when it's upside-down or rolled.
export function upOnScreen([x, y]) {
  const flat = Math.hypot(x, y);
  const angle = flat < 1e-3 ? 0 : Math.atan2(x, y);
  const level = flat < 0.05 || Math.abs(angle) < (1.5 * Math.PI) / 180;
  return { angle, level };
}

// The Level button's picture: a little model of the box's up, an arrow
// standing on a round floor, seen the way the class sees the box. up is the
// box's up in screen terms (x right, y up, z toward the class). Upright, the
// arrow stands tall on a flat ellipse; tipped toward the class it shortens
// over a rounder floor; seen from straight above it is a dot in a circle;
// upside-down it hangs down. Returns SVG numbers for a 24 x 24 view box.
// *(2026-12-06: the arrow used to only turn on screen, and since the drag
// became a turntable the box never rolls, so it only ever flipped.)*
export function levelGlyph([x, y, z], { size = 24, radius = 6.5, length = 14 } = {}) {
  const c = size / 2;
  const px = x * length;
  const py = -y * length; // SVG y runs down
  const bx = c - px / 2;
  const by = c - py / 2;
  const round = (v) => Math.round(v * 100) / 100;
  const floor = {
    cx: round(bx), cy: round(by), rx: radius, ry: round(Math.max(0.05, radius * Math.abs(z))),
    rotate: round((Math.atan2(x, y) * 180) / Math.PI),
  };
  const long = Math.hypot(px, py);
  if (long < 1.2) {
    // Pointing straight at (or away from) the class: a dot
    return { floor, arrow: `M${round(bx - 1)} ${round(by)}a1 1 0 1 0 2 0a1 1 0 1 0 -2 0` };
  }
  const tx = bx + px;
  const ty = by + py;
  const head = Math.min(4.2, long * 0.45);
  const ux = -px / long;
  const uy = -py / long;
  const turn = (a) => [ux * Math.cos(a) - uy * Math.sin(a), ux * Math.sin(a) + uy * Math.cos(a)];
  const [ax, ay] = turn(0.79);
  const [cx2, cy2] = turn(-0.79);
  const arrow = `M${round(bx)} ${round(by)}L${round(tx)} ${round(ty)}`
    + `M${round(tx + ax * head)} ${round(ty + ay * head)}L${round(tx)} ${round(ty)}L${round(tx + cx2 * head)} ${round(ty + cy2 * head)}`;
  return { floor, arrow };
}

// 1000000 -> "1,000,000"
export function formatNumber(n) {
  const sign = n < 0 ? '-' : '';
  const digits = String(Math.trunc(Math.abs(n)));
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// A whole number from 1 to max, or null. Accepts surrounding spaces and commas ("1,000").
export function parseSide(text, min = 1, max = 100) {
  const cleaned = String(text).trim().replace(/,/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n >= min && n <= max ? n : null;
}

// Unit words. units is an entry from UNITS in config.js.
export function sideLabel(n, units) {
  return `${formatNumber(n)} ${n === 1 ? units.side[0] : units.side[1]}`;
}

export function volumeLabel(n, units) {
  return `${formatNumber(n)} ${n === 1 ? units.volume[0] : units.volume[1]}`;
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// When everything happens in a Build, in seconds at Normal speed (multiply by
// the speed setting). Times count from the start of the build, after the old
// box clears away (lead).
//
// Cubes: { style, lead, drop, base: [{ start, cells: [[i, j], ...] }], baseEnd,
//          layers: [{ k, start, land }], total }
//   The base comes one cube at a time (or one row at a time when it has more than
//   30 cubes), from the back row to the front, left to right. Layer k (2 to h)
//   drops as a whole. i runs along the length, j along the width from back to front.
// Solid: { style, lead, base, rise, total }: the slab sweeps for `base` seconds,
//   then the solid rises for `rise` seconds.
// total includes lead and the closing fade, and never passes BUILD.maxSeconds.
export function buildTimeline([l, w, h], style, b = BUILD) {
  if (style === 'solid') {
    const rise = h > 1 ? clamp(h * b.solidRisePerLayer, b.solidRise[0], b.solidRise[1]) : 0;
    return { style, lead: b.lead, base: b.solidBase, rise, total: b.lead + b.solidBase + rise + b.end };
  }
  const rows = l * w > b.oneAtATimeMax;
  const items = [];
  for (let j = 0; j < w; j++) {
    if (rows) {
      items.push(Array.from({ length: l }, (_, i) => [i, j]));
    } else {
      for (let i = 0; i < l; i++) items.push([[i, j]]);
    }
  }
  const gap = clamp(b.baseSpread / items.length, b.itemGap[0], b.itemGap[1]);
  const base = items.map((cells, n) => ({ start: n * gap, cells }));
  const baseEnd = (items.length - 1) * gap + b.drop;
  const room = b.maxSeconds - b.lead - b.end - baseEnd;
  const layerGap = h > 1 ? Math.min(b.layerGap, room / (h - 1)) : 0;
  const layers = [];
  for (let k = 2; k <= h; k++) {
    const land = baseEnd + (k - 1) * layerGap;
    layers.push({ k, start: land - b.drop, land });
  }
  const last = layers.length ? layers[layers.length - 1].land : baseEnd;
  return { style, lead: b.lead, drop: b.drop, base, baseEnd, layers, total: b.lead + last + b.end };
}

// Missing side's Reveal: the box grows from its first slice to n slices, in
// seconds at Normal speed. The first slice is already there; it lights up
// for one layerGap, so the class sees the "12" before the stack grows.
// Cubes: { style, lead, drop, slices: [{ k, start, land }], total }
//   Slice k (2 to n) slides in as a whole, layerGap apart (closer when that
//   would pass maxSeconds), just like the layers of a build.
// Solid: { style, lead, rise, total }: after the same pause, the box grows
//   smoothly for `rise` seconds. lead counts the pause.
export function growTimeline(n, style, b = BUILD) {
  if (style === 'solid') {
    const rise = n > 1 ? clamp(n * b.solidRisePerLayer, b.solidRise[0], b.solidRise[1]) : 0;
    const lead = b.lead + b.layerGap;
    return { style, lead, rise, total: lead + rise + b.end };
  }
  const room = b.maxSeconds - b.lead - b.end;
  const gap = n > 1 ? Math.min(b.layerGap, room / (n - 1)) : 0;
  const slices = [];
  for (let k = 2; k <= n; k++) {
    const land = b.lead + (k - 1) * gap;
    slices.push({ k, start: land - b.drop, land });
  }
  const last = slices.length ? slices[slices.length - 1].land : b.lead;
  return { style, lead: b.lead, drop: b.drop, slices, total: last + b.end };
}

// Missing side's running count: "12, 24, 36". Past five numbers it keeps the
// first three and the newest: "12, 24, 36, … 96".
export function skipCount(step, k) {
  const shown = k <= 5 ? Array.from({ length: k }, (_, i) => i + 1) : [1, 2, 3, k];
  return shown.map((i, n) => (k > 5 && n === 3 ? '… ' : '') + formatNumber(step * i)).join(', ');
}

// [2, 3, 4] -> "2 × 3 × 4"
export function boxText(sides) {
  return sides.map(formatNumber).join(' × ');
}
