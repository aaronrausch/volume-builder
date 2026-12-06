// Small pictures of the cube styles, for Settings: two cubes side by side,
// drawn in SVG. Box colors come from the page's CSS variables, so the
// pictures follow the color set and light or dark.

export const BLOCK_NAMES = {
  smooth: 'Smooth', snap: 'Snap', mixed: 'Mixed', worn: 'Worn', pixel: 'Pixel', wood: 'Wood', pattern: 'Patterns',
};

const S = 13;            // a cube's side
const A = S * 0.866;
const B = S * 0.5;
const CX = 28 - 0.5 * A; // so the pair sits in the middle of a 56 × 44 tile
const CY = 22 - 0.25 * S;
const iso = (x, y, z) => [CX + (x - z) * A, CY + (x + z) * B - y * S];

// A plain color shaded like the 3D faces: a lit top, a mid front, a darker side
function lit(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = (f) => `rgb(${f.map((v) => Math.round(Math.min(255, v))).join(' ')})`;
  return {
    top: out(c.map((v) => v + (255 - v) * 0.14)),
    front: out(c.map((v) => v * 0.9)),
    side: out(c.map((v) => v * 0.72)),
  };
}
const PALETTE = { top: 'var(--cube-top)', front: 'var(--cube-front)', side: 'var(--cube-side)' };

// Each style: the two cubes' colors, the line color, and what goes on a face
const STYLES = {
  smooth: { colors: [PALETTE, PALETTE], line: 'var(--cube-edge)' },
  snap: { colors: [PALETTE, PALETTE], snap: true },
  mixed: { colors: [lit('#D06A68'), lit('#5F86C9')], snap: true },
  worn: { colors: [lit('#C8B477'), lit('#82A47E')], snap: true, worn: true },
  pixel: { colors: [PALETTE, PALETTE], pixel: true },
  wood: { colors: [lit('#DBAD73'), lit('#D2A469')], wood: true },
  pattern: { colors: [PALETTE, PALETTE], line: 'var(--cube-edge)', pattern: true },
};

const ns = 'vector-effect="non-scaling-stroke"';

// What goes on one face, in the face's own square (0 to 1, v up)
function faceDetail(style, kind, i) {
  let out = '';
  if (style.snap) {
    out += kind === 'top'
      ? `<circle cx=".5" cy=".5" r=".27" fill="#fff" fill-opacity=".2" stroke="#000" stroke-opacity=".35" stroke-width=".8" ${ns}/>`
      : '<rect x=".36" y=".36" width=".28" height=".28" fill="#000" fill-opacity=".45"/>';
  }
  if (style.worn) {
    const specks = kind === 'top' ? [[0.2, 0.8], [0.82, 0.3]] : i ? [[0.2, 0.2], [0.8, 0.75]] : [[0.75, 0.2], [0.15, 0.7]];
    out += specks.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".07" fill="#fff" fill-opacity=".25"/>`).join('');
  }
  if (style.pixel) {
    const cells = [[0, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 0], [1, 0, 0, 0]];
    cells.forEach((row, y) => row.forEach((on, x) => {
      if ((on + i + (kind === 'side')) % 2) out += `<rect x="${x / 4}" y="${y / 4}" width=".25" height=".25" fill="#000" fill-opacity=".09"/>`;
    }));
    out += '<path d="M0 0H1V.12H.12V1H0Z" fill="#000" fill-opacity=".2"/><path d="M1 1H0V.88H.88V0H1Z" fill="#fff" fill-opacity=".18"/>';
  }
  if (style.wood) {
    const lines = kind === 'top'
      ? ['M.15 0A.9 .9 0 0 0 1 .85', 'M.45 0A.6 .6 0 0 0 1 .55', 'M0 .3A1.2 1.2 0 0 0 .7 1']
      : ['M0 .28C.3 .34 .6 .2 1 .3', 'M0 .6C.35 .54 .65 .7 1 .62', 'M0 .84C.4 .8 .7 .9 1 .86'];
    out += lines.map((d) => `<path d="${d}" fill="none" stroke="#6b4422" stroke-opacity=".45" stroke-width=".9" ${ns}/>`).join('');
  }
  if (style.pattern) {
    out += i === 0
      ? [0.2, 0.5, 0.8].flatMap((x) => [0.2, 0.5, 0.8].map((y) => `<circle cx="${x}" cy="${y}" r=".09" fill="#fff" fill-opacity=".3"/>`)).join('')
      : '<path d="M0 .5L.5 0M0 1L1 0M.5 1L1 .5" stroke="#fff" stroke-opacity=".3" stroke-width=".12"/>';
  }
  return out;
}

// One face: the unit square mapped onto it, from corner o along u and v
function face(style, kind, i, fill, o, u, v) {
  const m = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]].map((n) => +n.toFixed(3)).join(' ');
  const line = style.line ?? '#000';
  const lineOpacity = style.line ? 0.85 : 0.45;
  return `<g transform="matrix(${m})"><path d="M0 0H1V1H0Z" fill="${fill}"/>${faceDetail(style, kind, i)}`
    + `<path d="M0 0H1V1H0Z" fill="none" stroke="${line}" stroke-opacity="${lineOpacity}" stroke-width=".9" stroke-linejoin="round" ${ns}/></g>`;
}

export function blockTile(name) {
  const style = STYLES[name] ?? STYLES.smooth;
  let out = '';
  for (let i = 0; i < 2; i++) {
    const c = style.colors[i];
    // top (u along x, v back), front (u along x, v up), side (u back, v up)
    out += face(style, 'top', i, c.top, iso(i, 1, 1), iso(i + 1, 1, 1), iso(i, 1, 0));
    out += face(style, 'front', i, c.front, iso(i, 0, 1), iso(i + 1, 0, 1), iso(i, 1, 1));
    if (i === 1) out += face(style, 'side', i, c.side, iso(i + 1, 0, 1), iso(i + 1, 0, 0), iso(i + 1, 1, 1));
  }
  return `<svg viewBox="0 0 56 44" aria-hidden="true">${out}</svg>`;
}
