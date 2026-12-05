// The stage. Phase 2 replaces this flat stand-in with the real Three.js scene
// (rotation, cubes or solid, build animation). The stand-in shows the look:
// unit cubes in the textbook view, lighter toward the top, with side labels.
//
// A scene is { boxes, arrow }:
//   boxes: [{ at: [x, y, z], size: [l, w, h], colors: 'normal' | 'accent' | 'highlight',
//             labels: [l, w, h] (a number, '?', or null for no line), tag: 'A' | 'B' }]
//   arrow: { at: [x, y, z], length } — an up arrow with a "?" (Missing side)
// Points are [x, y, z]: x runs along the length, y up, z along the width.

import { START_VIEW, THEMES, UNITS } from './config.js';
import { projectPoint, viewDepth, sideLabel, formatNumber } from './math.js';

const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

function mixHex(a, b, t) {
  const rgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const A = rgb(a);
  const B = rgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

const add = (p, q) => p.map((v, i) => v + q[i]);

export function drawStandIn(container, { boxes, arrow = null }, { theme = 'dark', units = UNITS.units } = {}) {
  const { width: W, height: H } = container.getBoundingClientRect();
  if (!W || !H) return;
  const palette = THEMES[theme];
  const u = Math.min(innerWidth / 1920, innerHeight / 1080);
  const { turn, tilt } = START_VIEW;
  const flat = (p) => {
    const [x, y] = projectPoint(p, turn, tilt);
    return [x, -y];
  };

  // Fit every box (and the A/B tags and the arrow) into the middle of the stage
  const fitPoints = [];
  for (const { at, size: [l, w, h], tag } of boxes) {
    for (const x of [0, l]) for (const y of [0, h]) for (const z of [0, w]) fitPoints.push(flat(add(at, [x, y, z])));
    if (tag) fitPoints.push(flat(add(at, [l / 2, h + 1.35, w / 2])));
  }
  if (arrow) fitPoints.push(flat(add(arrow.at, [0, arrow.length, 0])));
  const xs = fitPoints.map((p) => p[0]);
  const ys = fitPoints.map((p) => p[1]);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const fitW = Math.max(...xs) - Math.min(...xs);
  const fitH = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min((W * 0.6) / fitW, (H * 0.56) / fitH);
  const cx = W / 2;
  const cy = H * 0.47;
  const px = (p) => {
    const [x, y] = flat(p);
    return [cx + (x - midX) * scale, cy + (y - midY) * scale];
  };
  const points = (list) => list.map((p) => px(p).map((v) => v.toFixed(1)).join(',')).join(' ');

  const svg = el('svg', { 'aria-hidden': 'true' });
  const defs = el('defs');
  svg.append(defs);

  // Soft light behind each box and a glow on the floor under them
  if (palette.floor) {
    defs.append(
      el('radialGradient', { id: 'vb-floor' },
        el('stop', { offset: '0', 'stop-color': palette.floor }),
        el('stop', { offset: '1', 'stop-color': palette.floor, 'stop-opacity': '0' })),
      el('filter', { id: 'vb-soft', x: '-60%', y: '-60%', width: '220%', height: '220%' },
        el('feGaussianBlur', { stdDeviation: String(46 * u) })),
    );
    const floorX = boxes.flatMap(({ at, size: [l] }) => [at[0], at[0] + l]);
    const floorZ = boxes.flatMap(({ at, size: [, w] }) => [at[2], at[2] + w]);
    const [fx, fy] = px([(Math.min(...floorX) + Math.max(...floorX)) / 2, 0, (Math.min(...floorZ) + Math.max(...floorZ)) / 2]);
    svg.append(el('ellipse', {
      cx: fx, cy: fy + 18 * u, rx: fitW * scale * 0.62, ry: fitW * scale * 0.13,
      fill: 'url(#vb-floor)', opacity: '0.55',
    }));
    for (const { at, size: [l, w, h], colors = 'normal' } of boxes) {
      const outline = [[0, 0, w], [l, 0, w], [l, 0, 0], [l, h, 0], [0, h, 0], [0, h, w]].map((p) => add(at, p));
      svg.append(el('polygon', { points: points(outline), fill: palette[colors].glow, filter: 'url(#vb-soft)', opacity: '0.5' }));
    }
  }

  // Unit cubes from every box, drawn from the back to the front.
  // Colors run from the bottom layer of the whole scene to its top layer.
  const top = Math.max(...boxes.map(({ at, size }) => at[1] + size[2]));
  const gap = 0.035;
  const cubes = [];
  for (const { at, size: [l, w, h], colors = 'normal' } of boxes) {
    for (let i = 0; i < l; i++) for (let j = 0; j < w; j++) for (let k = 0; k < h; k++) {
      cubes.push({ corner: add(at, [i, k, j]), colors });
    }
  }
  const depth = ({ corner }) => viewDepth(add(corner, [0.5, 0.5, 0.5]), turn, tilt);
  cubes.sort((a, b) => depth(a) - depth(b));

  const edgeWidth = ((theme === 'dark' ? 1.1 : 1.5) * Math.max(u, 0.6)).toFixed(2);
  const cubeLayer = el('g', {
    'stroke-width': edgeWidth,
    'stroke-opacity': theme === 'dark' ? '0.72' : '1',
    'stroke-linejoin': 'round',
  });
  for (const { corner: [x, y, z], colors } of cubes) {
    const set = palette[colors];
    const x0 = x + gap; const x1 = x + 1 - gap;
    const y0 = y + gap; const y1 = y + 1 - gap;
    const z0 = z + gap; const z1 = z + 1 - gap;
    const t = top > 1 ? y / (top - 1) : 1;
    cubeLayer.append(el('g', { stroke: set.edge },
      el('polygon', { points: points([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]), fill: mixHex(...set.top, t) }),
      el('polygon', { points: points([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]), fill: mixHex(...set.front, t) }),
      el('polygon', { points: points([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]), fill: mixHex(...set.side, t) }),
    ));
  }
  svg.append(cubeLayer);

  // Side labels: a thin dimension line with end ticks, and the length.
  const off = (26 * u) / scale;
  const dims = el('g');
  const label = (value, at, anchor) => {
    const [x, y] = px(at);
    const attrs = { class: 'dim-text', x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': anchor, 'dominant-baseline': 'middle' };
    if (value === '?') return el('text', attrs, el('tspan', { class: 'n' }, '?'));
    const [, ...rest] = sideLabel(value, units).split(' ');
    return el('text', attrs, el('tspan', { class: 'n' }, formatNumber(value)), ` ${rest.join(' ')}`);
  };
  const line = (a, b, tickDir) => {
    const t = (p, s) => p.map((v, i) => v + tickDir[i] * s);
    const tick = 0.32 * off;
    dims.append(
      el('polyline', { class: 'dim-line', points: points([a, b]) }),
      el('polyline', { class: 'dim-line', points: points([t(a, -tick), t(a, tick)]) }),
      el('polyline', { class: 'dim-line', points: points([t(b, -tick), t(b, tick)]) }),
    );
  };
  for (const { at, size: [l, w, h], labels } of boxes) {
    if (!labels) continue;
    const [ll, wl, hl] = labels;
    const p = (q) => add(at, q);
    if (ll != null) {
      line(p([0, 0, w + off]), p([l, 0, w + off]), [0, 0, 1]);
      dims.append(label(ll, p([l / 2, 0, w + off * 2.6]), 'middle'));
    }
    if (wl != null) {
      line(p([l + off, 0, w]), p([l + off, 0, 0]), [1, 0, 0]);
      dims.append(label(wl, p([l + off * 1.9, 0, w / 2]), 'start'));
    }
    if (hl != null) {
      line(p([-off, 0, w]), p([-off, h, w]), [1, 0, 0]);
      dims.append(label(hl, p([-off * 1.9, h / 2, w]), 'end'));
    }
  }
  svg.append(dims);

  // Missing side: an arrow up from the slice, with a "?"
  if (arrow) {
    const [ax, ay] = px(arrow.at);
    const [bx, by] = px(add(arrow.at, [0, arrow.length, 0]));
    const head = 12 * u;
    svg.append(el('g', { class: 'stage-arrow' },
      el('polyline', { points: `${ax},${ay} ${bx},${by}` }),
      el('polyline', { points: `${bx - head},${by + head} ${bx},${by} ${bx + head},${by + head}` })));
    svg.append(el('text', {
      class: 'stage-q', x: (bx + 22 * u).toFixed(1), y: ((ay + by) / 2).toFixed(1), 'dominant-baseline': 'middle',
    }, '?'));
  }

  // Composite: a large A or B over each box
  for (const { at, size: [l, w, h], tag } of boxes) {
    if (!tag) continue;
    const [x, y] = px(add(at, [l / 2, h + 1.35, w / 2]));
    const s = 40 * u;
    svg.append(el('g', { class: `box-tag ${tag.toLowerCase()}` },
      el('rect', { x: (x - s / 2).toFixed(1), y: (y - s / 2).toFixed(1), width: s.toFixed(1), height: s.toFixed(1), rx: (10 * u).toFixed(1) }),
      el('text', { x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle', 'dominant-baseline': 'central' }, tag)));
  }

  container.replaceChildren(svg);
}
