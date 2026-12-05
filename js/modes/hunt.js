// Hunt mode. Phase 1 holds only the small box pictures for the Found shelf.

import { FACES, START_VIEW } from '../config.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// A flat drawing of a box in the same textbook view as the stage.
// sides are sorted [a, b, c]; the longest side runs left to right.
export function boxThumb(sides, { outline = false } = {}) {
  const [a, b, c] = [...sides].sort((x, y) => x - y);
  const l = c;
  const w = a;
  const hgt = b;

  const turn = (START_VIEW.turn * Math.PI) / 180;
  const tilt = (START_VIEW.tilt * Math.PI) / 180;
  const project = ([x, y, z]) => [
    x * Math.cos(turn) - z * Math.sin(turn),
    -(-x * Math.sin(tilt) * Math.sin(turn) + y * Math.cos(tilt) - z * Math.sin(tilt) * Math.cos(turn)),
  ];

  const faces = {
    top: [[0, hgt, w], [l, hgt, w], [l, hgt, 0], [0, hgt, 0]],
    front: [[0, 0, w], [l, 0, w], [l, hgt, w], [0, hgt, w]],
    side: [[l, 0, w], [l, 0, 0], [l, hgt, 0], [l, hgt, w]],
  };
  const projected = Object.fromEntries(Object.entries(faces).map(([k, pts]) => [k, pts.map(project)]));

  const all = Object.values(projected).flat();
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;

  const boxW = 150;
  const boxH = 124;
  const pad = 6;
  const scale = Math.min((boxW - pad * 2) / width, (boxH - pad * 2) / height);
  const offX = (boxW - width * scale) / 2;
  const offY = (boxH - height * scale) / 2;
  const toSvg = ([x, y]) => `${((x - minX) * scale + offX).toFixed(2)},${((y - minY) * scale + offY).toFixed(2)}`;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${boxW} ${boxH}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, pts] of Object.entries(projected)) {
    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', pts.map(toSvg).join(' '));
    poly.setAttribute('fill', outline ? 'none' : FACES.normal[name]);
    poly.setAttribute('stroke', FACES.normal.edge);
    poly.setAttribute('stroke-width', '2.5');
    poly.setAttribute('stroke-linejoin', 'round');
    poly.setAttribute('vector-effect', 'non-scaling-stroke');
    if (outline) poly.setAttribute('stroke-dasharray', '6 5');
    svg.append(poly);
  }
  return svg;
}
