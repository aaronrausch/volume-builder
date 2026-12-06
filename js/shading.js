// Shared by the cubes and the solid: face colors from the palette, and crisp
// edges that stay the same width on screen at any zoom or angle.
//
// Colors go to the GPU exactly as written in config.js (sRGB, no conversion),
// so the 3D picture matches the rest of the page.

import * as THREE from 'three';
import { PALETTES, ROLE_COLORS, PAPER, INK, BACKGROUNDS } from './config.js';
import { LAYER_COUNT, spreadLayers, layerFaces } from './color.js';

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

// Layer palettes are built into faces once
const built = new Map();

function paletteDef(name) {
  const key = PALETTES[name] ? name : 'ocean';
  if (built.has(key)) return built.get(key);
  const p = PALETTES[key];
  const def = p.layers ? { ...p, dark: layerFaces(spreadLayers(p.layers)) } : p;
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
// the box)
export function bandMode(palette, role) {
  if (role !== 'normal') return 0;
  return paletteDef(palette).bands === 'spread' ? 1 : 0;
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

// The face color for one of the color uniforms (uColors or uAccent), read
// straight from the uniform. *(Changed 2026-12-06: these took the color list
// as an argument, and on a Mac, where WebGL runs on Metal, that copied all 37
// colors for every pixel. Zoomed in until the box filled a Retina screen, the
// app fell to 20 frames a second.)*
const faceFns = (name, list) => /* glsl */ `
  vec3 ramp${name}(int first, float t) {
    float x = clamp(t, 0.0, 1.0) * float(STOPS - 1);
    int i = int(min(floor(x), float(STOPS - 2)));
    return mix(${list}[first + i], ${list}[first + i + 1], x - float(i));
  }

  // Top, front or side; a surface between front and side (a snap cube's
  // round stud) blends the two
  vec3 faceColor${name}(vec3 n, float t) {
    vec3 a = abs(n);
    if (a.y > 0.5) return ramp${name}(0, t);
    if (a.z > 0.999) return ramp${name}(STOPS, t);
    if (a.x > 0.999) return ramp${name}(2 * STOPS, t);
    return mix(ramp${name}(2 * STOPS, t), ramp${name}(STOPS, t), a.z / max(a.x + a.z, 1e-4));
  }`;

// GLSL: the face color from its normal and its height in the shape.
export const FACE_GLSL = /* glsl */ `
  const int STOPS = ${STOPS};

  ${faceFns('', 'uColors')}
  ${faceFns('Accent', 'uAccent')}

  // How far up the shape a point is, 0 at the floor and 1 at the top. With
  // bands, a whole layer takes one color, the colors stretched over the
  // layers.
  float heightT(float y, float top, float bands) {
    if (bands > 0.5) {
      float layer = clamp(floor(y - 1e-3), 0.0, max(top - 1.0, 0.0));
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
  uniform float uRealStud;  // 1: the cubes draw snap studs as real shapes; 0: the solid paints them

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
    float w = abs(n.z) / max(abs(n.x) + abs(n.z), 1e-4);
    return c * mix(0.72, 0.9, w);
  }

  // How bright a surface facing m is, the way the faces are lit: top 1.14,
  // front 0.9, side 0.72, underneath 0.55
  float faceLight(vec3 m) {
    float ax = abs(m.x);
    float az = abs(m.z);
    float sideways = mix(0.72, 0.9, az / max(ax + az, 1e-4));
    return mix(sideways, m.y > 0.0 ? 1.14 : 0.55, abs(m.y));
  }

  // The camera looks this way (the stage's camera is orthographic)
  vec3 viewDir() {
    return -normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
  }

  // A face's own directions, matching the cube's uv: T along u, B along v
  void faceAxes(vec3 n, out vec3 T, out vec3 B) {
    if (abs(n.y) > 0.5) { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -sign(n.y)); }
    else if (abs(n.z) > 0.5) { T = vec3(sign(n.z), 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
    else { T = vec3(0.0, 0.0, -sign(n.x)); B = vec3(0.0, 1.0, 0.0); }
  }

  // ---- Snap cube faces with depth ----
  // Each side has a raised rim, a shallow panel inside it, and a hole in the
  // panel (square on the sides, round underneath). A pixel follows the view
  // into the face to find what it really sees there, so the walls shift as
  // the box turns.
  const float RIM = 0.4;      // the panel's half-width (the rim is the rest)
  const float PANEL = 0.05;   // how deep the panel sits
  const float HOLE = 0.13;    // the square hole's half-width
  const float HOLE_R = 0.2;   // the round hole's radius
  const float DEEP = 0.32;    // how deep a hole goes

  // Down a well (|q| < h, square or round) from q, moving k across per unit
  // of depth, as far as d: the depth where it meets a wall, and that wall's
  // direction in the face (zero when it reaches the bottom first)
  float well(vec2 q, vec2 k, float h, float d, bool circle, out vec2 wall) {
    wall = vec2(0.0);
    float s = d;
    if (circle) {
      float a = dot(k, k);
      if (a > 1e-6) {
        float b = dot(q, k);
        float c = dot(q, q) - h * h;
        float t = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
        if (t < s) { s = t; wall = -normalize(q + k * t); }
      }
    } else {
      if (abs(k.x) > 1e-6) {
        float t = (sign(k.x) * h - q.x) / k.x;
        if (t < s) { s = t; wall = vec2(-sign(k.x), 0.0); }
      }
      if (abs(k.y) > 1e-6) {
        float t = (sign(k.y) * h - q.y) / k.y;
        if (t < s) { s = t; wall = vec2(0.0, -sign(k.y)); }
      }
    }
    return s;
  }

  // How much lighter or darker the face looks at q (from its middle)
  float relief(vec2 q, vec2 k, vec3 n, vec3 T, vec3 B, bool circle) {
    if (max(abs(q.x), abs(q.y)) >= RIM) return 1.0;                   // the rim
    float base = faceLight(n);
    vec2 wall;
    float s = well(q, k, RIM, PANEL, false, wall);
    if (s < PANEL) return faceLight(wall.x * T + wall.y * B + n * 0.15) / base; // the panel's walls
    vec2 p = q + k * PANEL;
    bool inHole = circle ? length(p) < HOLE_R : max(abs(p.x), abs(p.y)) < HOLE;
    if (!inHole) return 0.97;                                         // the panel
    float t = well(p, k, circle ? HOLE_R : HOLE, DEEP, circle, wall);
    if (t >= DEEP) return 0.45;                                       // the bottom of the hole
    return faceLight(wall.x * T + wall.y * B) / base * mix(0.9, 0.55, t / DEEP); // its walls
  }

  // The solid's studs, raised the same as the cubes' real ones (cubes.js).
  // A pixel follows the view back up from the face: it sees the stud's top,
  // its side, or the face round it with the stud's shadow.
  const float STUD_R = 0.24;
  const float STUD_H = 0.11;
  float raisedStud(vec2 q, vec2 k, vec3 T, vec3 B, vec2 light) {
    vec2 p = q - k * STUD_H;
    float rp = length(p);
    if (rp < STUD_R) {
      // Its top, a little lighter, rounded off at the edge
      float edge = smoothstep(STUD_R - 0.05, STUD_R, rp);
      return 1.05 * mix(1.0, 0.9 + 0.15 * dot(p / max(rp, 1e-3), light), edge);
    }
    float a = dot(k, k);
    if (a > 1e-6) {
      float b = dot(q, k);
      float disc = b * b - a * (dot(q, q) - STUD_R * STUD_R);
      if (disc >= 0.0) {
        float t = (b + sqrt(disc)) / a; // the height where the view meets its side
        if (t > 0.0 && t < STUD_H) {
          vec2 side = normalize(q - k * t);
          return faceLight(side.x * T + side.y * B) / faceLight(vec3(0.0, 1.0, 0.0)) * mix(0.82, 1.0, t / STUD_H);
        }
      }
    }
    float shadow = 1.0 - smoothstep(STUD_R - 0.02, STUD_R + 0.07, length(q + light * 0.06));
    return 1.0 - 0.2 * shadow;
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
    if (uBlock > 1.5 && uBlock < 3.5) {
      // Softened: the plain classroom colors were loud next to the page
      vec3 c = snapColor(hash13(cell + 17.0));
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), 0.3);
      return litFace(mix(c, vec3(0.92), 0.12), n);
    }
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
    vec3 shade = mix(vec3(1.0), vec3(0.86, 0.8, 0.73), late * 0.7);
    shade *= 0.97 + 0.06 * fiber;
    shade *= 0.95 + 0.08 * hash13(cell + 5.0);  // each cube a little different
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
    vec2 dx = dFdx(uv) * 0.25; // a quarter pixel each way, for the snap faces' four looks
    vec2 dy = dFdy(uv) * 0.25;
    float w = max(max(aa.x, aa.y), 1e-4);

    if (uBlock < 3.5) {
      // Snap cubes: a round stud on top, holes on the other faces, and a
      // raised rim around each side
      vec2 light = normalize(vec2(-0.6, 0.8));
      float r = length(q);
      vec3 o = col;
      if (n.y > 0.5 && uRealStud > 0.5) {
        // The cubes' stud is a real shape, so here just its shadow
        float R = 0.25;
        float shadow = (1.0 - smoothstep(R - w, R + 0.05, length(q + light * 0.06))) * step(R * 0.96, r);
        o *= 1.0 - 0.2 * shadow;
      } else if (n.y > 0.5) {
        // The solid's stud, raised by following the view (four looks a
        // pixel). Its top never leaves its own square, even seen low.
        vec3 T;
        vec3 B;
        faceAxes(n, T, B);
        vec3 V = viewDir();
        vec2 k = vec2(dot(V, T), dot(V, B)) / max(-dot(V, n), 0.08);
        k *= min(1.0, 0.2 / max(length(k) * STUD_H, 1e-4));
        float sh = raisedStud(q + dx + dy, k, T, B, light) + raisedStud(q + dx - dy, k, T, B, light)
                 + raisedStud(q - dx + dy, k, T, B, light) + raisedStud(q - dx - dy, k, T, B, light);
        o *= sh * 0.25;
      } else {
        // The rim, panel and hole, followed into the face. Four looks a
        // pixel, so the walls' edges stay smooth.
        vec3 T;
        vec3 B;
        faceAxes(n, T, B);
        vec3 V = viewDir();
        vec2 k = vec2(dot(V, T), dot(V, B)) / max(-dot(V, n), 0.08);
        bool circle = n.y < -0.5;
        float sh = relief(q + dx + dy, k, n, T, B, circle) + relief(q + dx - dy, k, n, T, B, circle)
                 + relief(q - dx + dy, k, n, T, B, circle) + relief(q - dx - dy, k, n, T, B, circle);
        o *= sh * 0.25;
      }
      if (uBlock > 2.5) {
        // Worn: faded plastic, rubbed edges, scuffs and fine scratches
        float h = hash13(cell + 29.0);
        float luma = dot(o, vec3(0.2126, 0.7152, 0.0722));
        o = mix(o, vec3(luma), 0.08 + 0.18 * h);
        float m = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        float rub = (1.0 - smoothstep(0.0, 0.14, m)) * smoothstep(0.35, 0.65, noise12(uv * 11.0 + cell.xz * 7.0 + n.xy * 3.0));
        o = mix(o, mix(o, vec3(0.94), 0.3), rub * 0.45);
        float scuff = smoothstep(0.7, 0.8, noise12(uv * 6.0 + vec2(h * 31.0, dot(n, vec3(5.0, 7.0, 11.0)))));
        o = mix(o, mix(o, vec3(0.85), 0.12), scuff);
        float a = h * 6.2832;
        vec2 s = mat2(cos(a), -sin(a), sin(a), cos(a)) * uv;
        // a few scratches, on about half the cubes
        float scratch = smoothstep(0.88, 0.92, noise12(vec2(s.x * 2.0, s.y * 30.0) + cell.xy * 13.0)) * step(0.5, fract(h * 7.0));
        o = mix(o, mix(o, vec3(1.0), 0.14), scratch * smoothstep(30.0, 55.0, px));
        o *= 0.95 + 0.05 * noise12(uv * 3.0 + cell.zy * 5.0); // grime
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
      float shade = 0.92 + 0.035 * floor(h * 4.0);
      if (g.y > N - 1.5 || g.x < 0.5) shade = 1.07;
      if (g.y < 0.5 || g.x > N - 1.5) shade = 0.86;
      // A slightly darker pixel here and there
      if (hash13(vec3(g.yx, face) + cell * 7.7) > 0.9) shade *= 0.94;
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
    vec3 ink = luma > 0.55 ? col * 0.82 : mix(col, vec3(1.0), 0.2);
    return mix(col, ink, mask * smoothstep(12.0, 24.0, px));
  }

  // Edges: real materials get a dark seam in their own color; smooth and
  // patterned cubes keep the palette's edge
  vec3 blockEdge(vec3 edge, vec3 face) {
    if (uBlock < 0.5 || uBlock > 5.5) return edge;
    return face * 0.5;
  }
`;
