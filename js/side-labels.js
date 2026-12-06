// Side labels: the dimension line beside an edge of a box, its end ticks and
// where its number goes. Pure geometry on 3D corners and screen points, so it
// is tested on its own (tests/side-labels.test.js); scene.js projects the
// corners, fades the labels and draws them. *(Moved out of scene.js
// 2026-12-06.)*
//
// Sizes are in px at 1920 wide; u scales them to the window.

export const LABEL = {
  off: 26,        // the line's distance straight out from its edge
  pad: 22,        // the number's distance from its line
  stick: 14,      // how much better the other edge must score before a label moves there
  tick: 7,        // half a tick's length
  gapShare: 0.1,  // the line stops short of each corner by a tenth of the edge...
  gapMin: 10,     // ...but at least this...
  gapMax: 26,     // ...and at most this
  fadeFrom: 18,   // a label fades in as its edge grows from 18 px...
  fadeOver: 30,   // ...to 48 px long on screen
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Each side (0 length along x, 1 width along z, 2 height along y) has two
// edges on the box's outline. vis is 1 or −1 for x, y and z: the side of the
// box the viewer sees. Returns, for each side, the two edges as sign pairs.
export function edgeChoices([sx, sy, sz]) {
  return [[[-sy, sz], [sy, -sz]], [[sx, -sy], [-sx, sy]], [[-sx, sz], [sx, -sz]]];
}

// The two 3D ends of side i's edge for a pair of signs: length edges pick y
// and z, width edges x and y, height edges x and z. at is the box's corner,
// size its [l, w, h] (h is along y, w along z).
export function edgeEnds(i, [a, b], at, size) {
  const [x0, y0, z0] = at;
  const [l, w, h] = size;
  const pick = (s, lo, len) => lo + ((s + 1) / 2) * len;
  if (i === 0) return [[x0, pick(a, y0, h), pick(b, z0, w)], [x0 + l, pick(a, y0, h), pick(b, z0, w)]];
  if (i === 1) return [[pick(a, x0, l), pick(b, y0, h), z0], [pick(a, x0, l), pick(b, y0, h), z0 + w]];
  return [[pick(a, x0, l), y0, pick(b, z0, w)], [pick(a, x0, l), y0 + h, pick(b, z0, w)]];
}

const sameEdge = (a, b) => Boolean(a) && a[0] === b[0] && a[1] === b[1];

// Which of the two edges a label takes: the one that scores higher (scene.js
// scores lower on screen, or further left for the height), except that it
// keeps the edge it wanted last time until the other is better by more than
// stick, so it doesn't flicker between two edges at a tie.
export function chooseEdge(want, [c0, c1], [s0, s1], stick) {
  if (sameEdge(want, c0) && s0 > s1 - stick) return c0;
  if (sameEdge(want, c1) && s1 > s0 - stick) return c1;
  return s0 >= s1 ? c0 : c1;
}
export { sameEdge };

// The box's floor sides at the first end of side i's edge, as 3D steps, for
// the ticks to follow: along z for a length edge, x for a width edge, and
// either for a height edge.
export function floorSteps(i, [a, b]) {
  return [[[0, 0, b]], [[a, 0, 0]], [[a, 0, 0], [0, 0, b]]][i];
}

// One label's line, ticks and number, in screen px.
//   a, b    the edge's ends on screen; center, the box's center on screen
//   out     the side of the edge that was away from the box last time (1 or
//           −1); kept while the edge is end-on and the side can't be told
//   floor   the floor sides' directions on screen from a (see floorSteps)
//   textW, textH   the number's width and the height of its digits
// The line runs beside its edge, off px straight out, and stops short of
// both corners, so two lines never meet at a corner and none strays far from
// the box. Its ticks are square to it, except near the usual views, where
// one of the box's floor sides runs nearly square to the line: there they
// follow that side, like a drawing on the box. The number sits beyond the
// line's middle, as far out as its own size needs, so its nearest edge is
// always pad from the line and it moves smoothly at every angle.
// Returns { len, out, n, line: [A, B], ticks: [[p, q], [p, q]], text: [x, y], show }.
export function labelLayout({ a, b, center, out = 1, floor = [], u = 1, textW = 0, textH = 0 }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = len > 1e-3 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [0, 0];
  let n = len > 1e-3 ? [-along[1], along[0]] : [0, 1];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const away = n[0] * (mid[0] - center[0]) + n[1] * (mid[1] - center[1]);
  if (Math.abs(away) > 2 * u) out = Math.sign(away);
  n = [n[0] * out, n[1] * out];

  const off = LABEL.off * u;
  const gap = Math.min(Math.max(len * LABEL.gapShare, LABEL.gapMin * u), LABEL.gapMax * u);
  const A = [a[0] + n[0] * off + along[0] * gap, a[1] + n[1] * off + along[1] * gap];
  const B = [b[0] + n[0] * off - along[0] * gap, b[1] + n[1] * off - along[1] * gap];

  // The floor side most nearly square to the line
  let fit = { v: n, cos: 0 };
  for (const v of floor) {
    const lv = Math.hypot(v[0], v[1]);
    if (lv < 1e-6) continue;
    const unit = [v[0] / lv, v[1] / lv];
    const cos = unit[0] * n[0] + unit[1] * n[1];
    if (cos > fit.cos) fit = { v: unit, cos };
  }
  const k = smoothstep(0.78, 0.86, fit.cos);
  let t = [n[0] + (fit.v[0] - n[0]) * k, n[1] + (fit.v[1] - n[1]) * k];
  const lt = Math.hypot(t[0], t[1]) || 1;
  t = [t[0] / lt, t[1] / lt];
  const tick = LABEL.tick * u;
  const across = (p) => [[p[0] - t[0] * tick, p[1] - t[1] * tick], [p[0] + t[0] * tick, p[1] + t[1] * tick]];

  const lineMid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const reach = LABEL.pad * u + (Math.abs(n[0]) * textW) / 2 + (Math.abs(n[1]) * textH) / 2;
  const text = [lineMid[0] + n[0] * reach, lineMid[1] + n[1] * reach + textH / 2]; // x, and the baseline

  const show = clamp01((len - LABEL.fadeFrom * u) / (LABEL.fadeOver * u));
  return { len, out, n, line: [A, B], ticks: [across(A), across(B)], text, show };
}
