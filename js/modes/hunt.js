// Hunt mode. So far this holds only the small box pictures for the Found shelf.

import { START_VIEW } from '../config.js';
import { projectPoint } from '../math.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// A small drawing of a box in the same view as the stage. Colors come from the
// theme (CSS). sides may be in any order; the longest side runs left to right.
export function boxThumb(sides) {
  const [a, b, c] = [...sides].sort((x, y) => x - y);
  const [l, w, hgt] = [c, a, b];
  const project = (p) => {
    const [x, y] = projectPoint(p, START_VIEW.turn, START_VIEW.tilt);
    return [x, -y];
  };

  const faces = {
    top: [[0, hgt, w], [l, hgt, w], [l, hgt, 0], [0, hgt, 0]],
    front: [[0, 0, w], [l, 0, w], [l, hgt, w], [0, hgt, w]],
    side: [[l, 0, w], [l, 0, 0], [l, hgt, 0], [l, hgt, w]],
  };
  const projected = Object.entries(faces).map(([name, pts]) => [name, pts.map(project)]);
  const all = projected.flatMap(([, pts]) => pts);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;

  const boxW = 96;
  const boxH = 76;
  const pad = 4;
  const scale = Math.min((boxW - pad * 2) / width, (boxH - pad * 2) / height);
  const offX = (boxW - width * scale) / 2;
  const offY = (boxH - height * scale) / 2;
  const toSvg = ([x, y]) => `${((x - minX) * scale + offX).toFixed(2)},${((y - minY) * scale + offY).toFixed(2)}`;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${boxW} ${boxH}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, pts] of projected) {
    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', pts.map(toSvg).join(' '));
    poly.setAttribute('class', `thumb-${name}`);
    svg.append(poly);
  }
  return svg;
}
