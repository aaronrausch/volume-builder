// Shared by the cubes and the solid: face colors from the theme, and crisp
// edges that stay the same width on screen at any zoom or angle.
//
// Colors go to the GPU exactly as written in config.js (sRGB, no conversion),
// so the 3D picture matches the rest of the page.

import * as THREE from 'three';
import { THEMES } from './config.js';

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// [topLo, topHi, frontLo, frontHi, sideLo, sideHi, edge] for one color set.
export function colorSet(theme, name) {
  const set = THEMES[theme][name];
  return [...set.top, ...set.front, ...set.side, set.edge].map(rgb);
}

// The page background behind the stage, which fading cubes blend toward.
export function backgroundColor(theme) {
  return rgb(theme === 'light' ? '#F4F0E6' : '#0B0E19');
}

// GLSL: pick the face color from its normal, lighter toward the top of the shape.
export const FACE_GLSL = /* glsl */ `
  vec3 faceColor(vec3 c[7], vec3 n, float t) {
    vec3 a = abs(n);
    if (a.y > 0.5) return mix(c[0], c[1], t);
    if (a.z > 0.5) return mix(c[2], c[3], t);
    return mix(c[4], c[5], t);
  }

  // 1 on a line px device pixels wide just inside a face border, 0 elsewhere.
  // d is the distance to the border in face units; fw is fwidth of the face coordinate.
  float borderLine(vec2 d, vec2 fw, float px) {
    vec2 dp = d / max(fw, vec2(1e-6));
    float dist = min(dp.x, dp.y);
    return 1.0 - smoothstep(px - 0.75, px + 0.75, dist);
  }
`;
