// Shared by the cubes and the solid: face colors from the palette, and crisp
// edges that stay the same width on screen at any zoom or angle.
//
// Colors go to the GPU exactly as written in config.js (sRGB, no conversion),
// so the 3D picture matches the rest of the page.

import * as THREE from 'three';
import { PALETTES, ROLE_COLORS, PAPER, INK, BACKGROUNDS } from './config.js';
import { LAYER_COUNT, autoLayers, spreadLayers, layerFaces, toOklch, meanHue, hueSpread, meanChroma, hueStep } from './color.js';

export const STOPS = LAYER_COUNT; // colors up each face, from the bottom layer to the top

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// a to b by t, as hex
export function mixHex(a, b, t) {
  const p = rgb(a).lerp(rgb(b), t);
  return `#${[p.x, p.y, p.z].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

// The light version of a dark color set: faces softened toward the paper,
// edges in a deep ink of the same hue.
function lighten(set) {
  const soft = (list, t) => list.map((c) => mixHex(c, PAPER, t));
  return { top: soft(set.top, 0.6), front: soft(set.front, 0.42), side: soft(set.side, 0.3), edge: mixHex(set.side[0], INK, 0.45) };
}

// ---------- Palettes ----------

// Layer palettes are built into faces once; Your own is rebuilt when the
// teacher picks a color.
const built = new Map();
let ownPicks = [];
export function setOwnColors(picks) {
  ownPicks = [...picks];
  built.delete('custom');
}
// Your own colors for every layer, picked or worked out, bottom first
export const ownLayers = () => autoLayers(ownPicks);

// The accent and partner for a set of layer colors: far round the wheel from
// them, or pearl and gold when the layers already cover most of it
const ROLE_HUES = Object.fromEntries(['pink', 'cyan', 'gold', 'sky', 'lime', 'coral'].map((r) => [r, toOklch(ROLE_COLORS[r].dark.front[1]).h]));
function rolesFor(fronts) {
  const colors = fronts.map(toOklch);
  if (meanChroma(colors) < 0.04) return { accent: 'pink', partner: 'gold', third: 'lime' };
  if (hueSpread(colors) > 150) return { accent: 'pearl', partner: 'gold', third: 'sky' };
  const m = meanHue(colors);
  const far = (names) => names.reduce((best, n) => (Math.abs(hueStep(m, ROLE_HUES[n])) > Math.abs(hueStep(m, ROLE_HUES[best])) ? n : best));
  const accent = far(['pink', 'cyan', 'gold']);
  const partner = far(['gold', 'sky', 'pink', 'cyan'].filter((n) => n !== accent));
  // Box C: far from the layers and from B
  const third = ['lime', 'coral', 'sky', 'pink'].filter((n) => n !== accent && n !== partner)
    .reduce((best, n) => {
      const score = (r) => Math.min(Math.abs(hueStep(m, ROLE_HUES[r])), Math.abs(hueStep(ROLE_HUES[partner], ROLE_HUES[r])));
      return score(n) > score(best) ? n : best;
    });
  return { accent, partner, third };
}

function paletteDef(name) {
  const key = PALETTES[name] ? name : 'ocean';
  if (built.has(key)) return built.get(key);
  const p = PALETTES[key];
  let def = p;
  if (p.own) {
    const fronts = autoLayers(ownPicks);
    def = { ...p, dark: layerFaces(fronts), ...rolesFor(fronts) };
  } else if (p.layers) {
    def = { ...p, dark: layerFaces(spreadLayers(p.layers)) };
  }
  built.set(key, def);
  return def;
}

// One color set ({ top, front, side, edge, glow }) for a theme, palette and
// role: 'normal' (the box), 'accent' (the newest layer, hidden cubes),
// 'highlight' (Composite's Box B) or 'third' (Box C).
export function resolveSet(theme, palette, role) {
  const p = paletteDef(palette);
  const roleName = { accent: p.accent, highlight: p.partner, third: p.third ?? 'lime' }[role];
  const source = role === 'normal' ? p : ROLE_COLORS[roleName];
  const set = theme === 'light' ? source.light ?? lighten(source.dark) : source.dark;
  return { ...set, glow: theme === 'light' ? null : source.dark.glow };
}

// How the layers take their colors, for the box's own color only:
// 0 a smooth run up each face, 1 spread (each layer one color, stretched over
// the box), 2 stacked (layer 1 the first color, layer 2 the next...)
export function bandMode(palette, role) {
  if (role !== 'normal') return 0;
  return { spread: 1, stack: 2 }[paletteDef(palette).bands] ?? 0;
}

// The floor glow under each box: its accent's glow
export function floorColor(theme, palette) {
  return theme === 'light' ? null : resolveSet(theme, palette, 'accent').glow;
}

// STOPS colors from a face's list, spread evenly from the first to the last
function ramp(list) {
  const n = list.length;
  if (n === 1) return Array.from({ length: STOPS }, () => rgb(list[0]));
  return Array.from({ length: STOPS }, (_, i) => {
    const x = (i * (n - 1)) / (STOPS - 1);
    const k = Math.min(Math.floor(x), n - 2);
    return rgb(list[k]).lerp(rgb(list[k + 1]), x - k);
  });
}

// For the GPU: the top's stops, the front's, the side's, then the edge.
export function colorSet(theme, palette, role) {
  const set = resolveSet(theme, palette, role);
  return [...ramp(set.top), ...ramp(set.front), ...ramp(set.side), rgb(set.edge)];
}

// The page background behind the stage, which fading cubes blend toward
function backgroundSet(theme, background) {
  return (BACKGROUNDS[background] ?? BACKGROUNDS.glow)[theme];
}
export function backgroundColor(theme, background) {
  const b = backgroundSet(theme, background);
  return rgb(mixHex(b.bg, b.bg2, 0.45));
}
// The background's page colors
export function backgroundCss(theme, background) {
  const b = backgroundSet(theme, background);
  return { '--bg': b.bg, '--bg-2': b.bg2, '--glow-1': b.glow, '--grid-line': b.line ?? 'transparent' };
}

// The page's own copies of the box colors: Hunt's small pictures and the A
// and B chips.
export function cssColors(theme, palette) {
  const main = resolveSet(theme, palette, 'normal');
  const partner = resolveSet(theme, palette, 'highlight');
  const third = resolveSet(theme, palette, 'third');
  const accent = resolveSet(theme, palette, 'accent');
  const mid = (list) => list[Math.floor(list.length / 2)];
  const top = (set) => (theme === 'light' ? mid(set.front) : mid(set.top));
  return {
    '--cube-top': mixHex(main.top[0], main.top[main.top.length - 1], 0.5),
    '--cube-front': mid(main.front),
    '--cube-side': mid(main.side),
    '--cube-edge': main.edge,
    '--chip-a': top(main),
    '--chip-b': top(partner),
    '--chip-c': top(third),
    // The accent as text (Hidden cubes' count): bright on dark, deep on paper
    '--accent-ui': theme === 'light' ? accent.side[accent.side.length - 1] : accent.front[accent.front.length - 1],
    '--swatch': `linear-gradient(135deg, ${main.top[main.top.length - 1]}, ${mid(main.front)} 55%, ${main.side[0]})`,
  };
}

// Little gradient dots for the color menu, one per palette
export function swatch(theme, palette) {
  const set = resolveSet(theme, palette, 'normal');
  if (bandMode(palette, 'normal')) {
    const ring = set.front.filter((_, i) => i % 2 === 0);
    return `conic-gradient(from 200deg, ${ring.join(', ')}, ${ring[0]})`;
  }
  return `linear-gradient(135deg, ${set.top[set.top.length - 1]}, ${set.front[1]} 50%, ${set.side[0]})`;
}

// GLSL: the face color from its normal and its height in the shape.
export const FACE_GLSL = /* glsl */ `
  const int STOPS = ${STOPS};

  vec3 ramp(vec3 c[${3 * STOPS + 1}], int first, float t) {
    float x = clamp(t, 0.0, 1.0) * float(STOPS - 1);
    int i = int(min(floor(x), float(STOPS - 2)));
    return mix(c[first + i], c[first + i + 1], x - float(i));
  }

  vec3 faceColor(vec3 c[${3 * STOPS + 1}], vec3 n, float t) {
    vec3 a = abs(n);
    if (a.y > 0.5) return ramp(c, 0, t);
    if (a.z > 0.5) return ramp(c, STOPS, t);
    return ramp(c, 2 * STOPS, t);
  }

  // How far up the shape a point is, 0 at the floor and 1 at the top. With
  // bands, a whole layer takes one color: spread (1) stretches the colors
  // over the layers; stacked (2) gives layer k the k-th color while there
  // are enough to go round, and spreads them on taller shapes.
  float heightT(float y, float top, float bands) {
    if (bands > 0.5) {
      float layer = clamp(floor(y - 1e-3), 0.0, max(top - 1.0, 0.0));
      if (bands > 1.5 && top < float(STOPS) + 0.5) return layer / float(STOPS - 1);
      return layer / max(top - 1.0, 1.0);
    }
    return clamp(y / top, 0.0, 1.0);
  }

  // 1 on a line px device pixels wide just inside a face border, 0 elsewhere.
  // d is the distance to the border in face units; fw is fwidth of the face coordinate.
  float borderLine(vec2 d, vec2 fw, float px) {
    vec2 dp = d / max(fw, vec2(1e-6));
    float dist = min(dp.x, dp.y);
    return 1.0 - smoothstep(px - 0.75, px + 0.75, dist);
  }
`;

export const EDGE = 3 * STOPS;      // index of the edge color in a color set
export const SIDE_LO = 2 * STOPS;   // the side's bottom color
