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

// ---------- Block styles ----------
//
// How each unit cube looks, on the cubes and on the solid's unit cells alike:
// 0 smooth (plain faces), 1 snap cubes, 2 snap cubes in mixed classroom
// colors, 3 the same but worn from years in a tub, 4 pixel (a blocky
// pixel-art look of our own), 5 wood, 6 a pattern for each layer.
//
// uNatural is 1 for the main box: mixed snap cubes and wood take their own
// colors there. Composite's other boxes keep their colors (stained wood,
// one-color snap cubes), so A, B and C stay easy to tell apart.
//
// Fine detail fades out when a cube is small on screen, so nothing shimmers.
export const BLOCK_STYLES = ['smooth', 'snap', 'mixed', 'worn', 'pixel', 'wood', 'pattern'];

export const BLOCK_GLSL = /* glsl */ `
  uniform float uBlock;
  uniform float uNatural;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float hash12(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise12(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
               mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  // One plain color shaded like the palette's faces: a lit top, a mid front,
  // a darker side
  vec3 litFace(vec3 c, vec3 n) {
    if (abs(n.y) > 0.5) return n.y > 0.0 ? mix(c, vec3(1.0), 0.14) : c * 0.55;
    if (abs(n.z) > 0.5) return c * 0.9;
    return c * 0.72;
  }

  // A tub of classroom snap cubes
  vec3 snapColor(float h) {
    float i = floor(h * 10.0);
    if (i < 0.5) return vec3(0.89, 0.22, 0.24);  // red
    if (i < 1.5) return vec3(0.96, 0.53, 0.17);  // orange
    if (i < 2.5) return vec3(0.98, 0.82, 0.22);  // yellow
    if (i < 3.5) return vec3(0.27, 0.68, 0.33);  // green
    if (i < 4.5) return vec3(0.36, 0.75, 0.92);  // light blue
    if (i < 5.5) return vec3(0.19, 0.42, 0.84);  // blue
    if (i < 6.5) return vec3(0.50, 0.31, 0.77);  // purple
    if (i < 7.5) return vec3(0.93, 0.44, 0.66);  // pink
    if (i < 8.5) return vec3(0.55, 0.36, 0.24);  // brown
    return vec3(0.92, 0.92, 0.90);                // white
  }

  const vec3 MAPLE = vec3(0.86, 0.68, 0.45);

  // The cube's own color before any highlight: mixed snap cubes and natural
  // wood replace the palette on the main box
  vec3 blockBase(vec3 own, vec3 n, vec3 cell) {
    if (uNatural < 0.5) return own;
    if (uBlock > 1.5 && uBlock < 3.5) return litFace(snapColor(hash13(cell + 17.0)), n);
    if (uBlock > 4.5 && uBlock < 5.5) return litFace(MAPLE, n);
    return own;
  }

  // Wood: growth rings around an axis along the grain (x or z, per cube),
  // long grain on the faces along it and end grain across it, with fine
  // fibers. Returned as a shade to multiply by, so a highlight keeps the grain.
  vec3 woodShade(vec3 p, vec3 cell, float px) {
    float h = hash13(cell + 3.0);
    bool alongX = h < 0.5;
    float along = alongX ? p.x : p.z;
    vec2 across = alongX ? p.yz : p.yx;
    vec2 center = vec2(hash13(cell + 11.0), hash13(cell + 23.0)) * 2.4 - 1.2;
    across += center + sign(center) * 0.6; // the heart sits outside the cube: curved stripes
    float r = length(across) * 4.2 + noise12(vec2(along * 1.6, h * 40.0)) * 0.5;
    float ring = fract(r);
    float late = smoothstep(0.55, 0.9, ring) * (1.0 - smoothstep(0.92, 1.0, ring));
    late *= smoothstep(10.0, 26.0, px);
    float fiber = noise12(vec2(along * 3.0 + h * 9.0, dot(across, vec2(0.7, 0.7)) * 55.0));
    fiber = mix(0.5, fiber, smoothstep(26.0, 60.0, px));
    vec3 shade = mix(vec3(1.0), vec3(0.8, 0.72, 0.64), late * 0.8);
    shade *= 0.95 + 0.1 * fiber;
    shade *= 0.93 + 0.12 * hash13(cell + 5.0);  // each cube a little different
    return shade;
  }

  // The look on top of the face color. uv runs 0 to 1 across the face, p is
  // the point inside the cube (-0.5 to 0.5), layer counts the layers, and px
  // is how many screen pixels one unit spans.
  vec3 blockDetail(vec3 col, vec3 n, vec2 uv, vec3 p, vec3 cell, float layer, float px) {
    if (uBlock < 0.5) return col;
    float detail = smoothstep(12.0, 26.0, px);
    vec2 q = uv - 0.5;
    vec2 aa = fwidth(uv);
    float w = max(max(aa.x, aa.y), 1e-4);

    if (uBlock < 3.5) {
      // Snap cubes: a round stud on top, holes on the other faces, and a
      // raised rim around each side
      vec2 light = normalize(vec2(-0.6, 0.8));
      float r = length(q);
      vec3 o = col;
      if (n.y > 0.5) {
        float R = 0.25;
        float stud = 1.0 - smoothstep(R - w, R + w, r);
        float shadow = (1.0 - smoothstep(R - w, R + 0.04, length(q + light * 0.05))) * (1.0 - stud);
        o *= 1.0 - 0.28 * shadow;
        float rim = smoothstep(R - 0.07, R - 0.02, r) * stud;
        float lit = dot(q / max(r, 1e-3), light);
        o = mix(o, o * (1.06 + 0.06 * dot(q, light) / R), stud);
        o = mix(o, o * (1.0 + 0.38 * lit), rim);
      } else {
        // A small square hole (round underneath), dark inside, its lower lip lit
        vec2 d = abs(q);
        float hole = n.y < -0.5
          ? 1.0 - smoothstep(0.2 - w, 0.2 + w, r)
          : 1.0 - smoothstep(0.13 - w, 0.13 + w, max(d.x, d.y));
        float lip = smoothstep(-0.13, -0.02, -q.y) * hole;
        o = mix(o, o * mix(0.32, 0.5, lip), hole);
        // The rim: lighter along the top, darker along the bottom
        float m = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        float band = 1.0 - smoothstep(0.08 - w, 0.08 + w, m);
        float shade = uv.y > 0.5 && uv.y > max(uv.x, 1.0 - uv.x) ? 1.13 : (uv.y < 0.5 && uv.y < min(uv.x, 1.0 - uv.x) ? 0.84 : 1.0);
        o = mix(o, o * shade, band);
        float groove = 1.0 - smoothstep(0.0, w * 1.5, abs(m - 0.08));
        o *= 1.0 - 0.18 * groove;
      }
      if (uBlock > 2.5) {
        // Worn: faded plastic, rubbed edges, scuffs and fine scratches
        float h = hash13(cell + 29.0);
        float luma = dot(o, vec3(0.2126, 0.7152, 0.0722));
        o = mix(o, vec3(luma), 0.12 + 0.3 * h);
        float m = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        float rub = (1.0 - smoothstep(0.0, 0.14, m)) * smoothstep(0.35, 0.65, noise12(uv * 11.0 + cell.xz * 7.0 + n.xy * 3.0));
        o = mix(o, mix(o, vec3(0.94), 0.4), rub * 0.6);
        float scuff = smoothstep(0.7, 0.8, noise12(uv * 6.0 + vec2(h * 31.0, dot(n, vec3(5.0, 7.0, 11.0)))));
        o = mix(o, mix(o, vec3(0.85), 0.2), scuff);
        float a = h * 6.2832;
        vec2 s = mat2(cos(a), -sin(a), sin(a), cos(a)) * uv;
        // a few scratches, on about half the cubes
        float scratch = smoothstep(0.88, 0.92, noise12(vec2(s.x * 2.0, s.y * 30.0) + cell.xy * 13.0)) * step(0.5, fract(h * 7.0));
        o = mix(o, mix(o, vec3(1.0), 0.22), scratch * smoothstep(30.0, 55.0, px));
        o *= 0.9 + 0.1 * noise12(uv * 3.0 + cell.zy * 5.0); // grime
      }
      return mix(col, o, detail);
    }

    if (uBlock < 4.5) {
      // Pixel: eight blocky pixels a side in stepped shades, the outer ring
      // beveled (light along the top, dark along the bottom)
      float N = 8.0;
      vec2 g = clamp(floor(uv * N), 0.0, N - 1.0);
      float face = dot(n, vec3(1.0, 2.0, 3.0));
      float h = hash13(vec3(g, face) + cell * 13.1);
      float shade = 0.84 + 0.06 * floor(h * 4.0);
      if (g.y > N - 1.5 || g.x < 0.5) shade = 1.16;
      if (g.y < 0.5 || g.x > N - 1.5) shade = 0.7;
      // A darker pixel here and there
      if (hash13(vec3(g.yx, face) + cell * 7.7) > 0.9) shade *= 0.86;
      return mix(col, col * shade, smoothstep(14.0, 30.0, px));
    }

    if (uBlock < 5.5) return col * woodShade(p, cell, px);

    // Patterns: each layer its own, light on dark colors and dark on light
    float k = mod(layer, 6.0);
    vec2 t = uv * 3.0;
    float mask;
    if (k < 0.5) {
      float d = length(fract(t) - 0.5);
      mask = 1.0 - smoothstep(0.22 - w * 3.0, 0.22 + w * 3.0, d);           // dots
    } else if (k < 1.5) {
      float s = abs(fract(t.x + t.y) - 0.5);
      mask = 1.0 - smoothstep(0.22 - w * 3.0, 0.22 + w * 3.0, s);           // diagonal stripes
    } else if (k < 2.5) {
      float a = smoothstep(0.5 - w * 2.0, 0.5 + w * 2.0, uv.x);
      float b = smoothstep(0.5 - w * 2.0, 0.5 + w * 2.0, uv.y);
      mask = a + b - 2.0 * a * b;                                          // checks
    } else if (k < 3.5) {
      float s = abs(fract(t.y) - 0.5);
      mask = 1.0 - smoothstep(0.16 - w * 3.0, 0.16 + w * 3.0, s);           // stripes
    } else if (k < 4.5) {
      float s = abs(fract(t.y + abs(fract(t.x) - 0.5)) - 0.5);
      mask = 1.0 - smoothstep(0.18 - w * 3.0, 0.18 + w * 3.0, s);           // zigzag
    } else {
      float s = abs(fract(length(q) * 4.0) - 0.5);
      mask = 1.0 - smoothstep(0.2 - w * 4.0, 0.2 + w * 4.0, s);             // rings
    }
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 ink = luma > 0.55 ? col * 0.6 : mix(col, vec3(1.0), 0.42);
    return mix(col, ink, mask * smoothstep(12.0, 24.0, px));
  }

  // Edges: real materials get a dark seam in their own color; smooth and
  // patterned cubes keep the palette's edge
  vec3 blockEdge(vec3 edge, vec3 face) {
    if (uBlock < 0.5 || uBlock > 5.5) return edge;
    return face * 0.5;
  }
`;
