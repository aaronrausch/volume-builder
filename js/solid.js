// The solid: one smooth box with the same face colors as the cubes, crisp
// outer edges, and a unit grid on its faces.
//
// The grid draws a line every 1 unit while lines stay at least GRID_MIN_PX
// apart on screen, then every 5, then every 10, with every 10th line a little
// stronger. Spacing is measured on screen, per pixel, so faces seen at a steep
// angle drop to a coarser grid on their own and never show moiré.

import * as THREE from 'three';
import { GRID_MIN_PX, GRID_OPACITY } from './config.js';
import { FACE_GLSL } from './shading.js';

const vertexShader = /* glsl */ `
  uniform vec3 uOffset;
  uniform vec3 uSize;
  uniform float uTop;
  varying vec3 vCoord;   // position inside the box, in units from its corner
  varying vec3 vNormal;
  varying float vT;

  void main() {
    vec3 local = (position + 0.5) * uSize;
    vec3 p = uOffset + local;
    vCoord = local;
    vNormal = normal;
    vT = clamp(p.y / uTop, 0.0, 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColors[7];
  uniform vec3 uSize;
  uniform float uEdgePx;
  uniform float uEdgeAlpha;
  uniform float uLinePx;
  uniform float uMinPx;
  uniform float uGridAlpha;
  uniform float uGridStrong;
  uniform float uAlpha;
  varying vec3 vCoord;
  varying vec3 vNormal;
  varying float vT;
  ${FACE_GLSL}

  // How strongly grid lines along one axis cover this pixel. fw is how much
  // the coordinate changes per pixel, measured across the lines.
  float gridAxis(float c, float fw) {
    fw = max(fw, 1e-6);
    float a = 0.0;
    for (int i = 0; i < 3; i++) {
      float every = i == 0 ? 1.0 : (i == 1 ? 5.0 : 10.0);
      float spacing = every / fw;                                  // pixels between lines
      // A level is fully drawn while its lines are at least uMinPx apart and
      // fades out just below that (gridStep in math.js). The every-10 level
      // stays until the face is nearly edge-on, so a face never loses its grid.
      float hi = i == 2 ? uMinPx * 0.5 : uMinPx;
      float show = smoothstep(hi * 0.5 * (i == 2 ? 1.0 : 1.5), hi, spacing);
      float d = abs(fract(c / every + 0.5) - 0.5) * spacing;       // pixels to the nearest line
      float line = 1.0 - smoothstep(uLinePx * 0.5 - 0.5, uLinePx * 0.5 + 0.5, d);
      float tenth = 1.0 - smoothstep(0.4, 0.6, abs(c - 10.0 * floor(c / 10.0 + 0.5)));
      float strength = mix(uGridAlpha, uGridStrong, tenth);
      a = max(a, line * show * strength);
    }
    return a;
  }

  void main() {
    vec3 n = abs(vNormal);
    vec2 c; vec2 size;
    if (n.y > 0.5) { c = vCoord.xz; size = uSize.xz; }
    else if (n.z > 0.5) { c = vCoord.xy; size = uSize.xy; }
    else { c = vCoord.zy; size = uSize.zy; }
    vec2 fw = fwidth(c);
    vec2 gx = dFdx(c);
    vec2 gy = dFdy(c);
    vec2 across = sqrt(gx * gx + gy * gy); // true spacing on slanted faces

    vec3 col = faceColor(uColors, vNormal, vT);
    vec3 edge = uColors[6];
    float grid = max(gridAxis(c.x, across.x), gridAxis(c.y, across.y));
    // Dark theme edges are light, so on a pale face (the lit top) the grid
    // switches to the darker side color to stay visible.
    vec3 luma = vec3(0.2126, 0.7152, 0.0722);
    float pale = smoothstep(0.55, 0.8, dot(col, luma)) * step(0.5, dot(edge, luma));
    vec3 lineCol = mix(edge, uColors[4], pale);
    col = mix(col, lineCol, grid);
    float border = borderLine(min(c, size - c), fw, uEdgePx) * uEdgeAlpha;
    col = mix(col, edge, border);
    gl_FragColor = vec4(col * uAlpha, uAlpha);
  }
`;

export class SolidBox {
  constructor({ colors }) {
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uOffset: { value: new THREE.Vector3() },
        uSize: { value: new THREE.Vector3(1, 1, 1) },
        uTop: { value: 1 },
        uColors: { value: colors },
        uEdgePx: { value: 1 },
        uEdgeAlpha: { value: 0.9 },
        uLinePx: { value: 1 },
        uMinPx: { value: GRID_MIN_PX },
        uGridAlpha: { value: GRID_OPACITY },
        uGridStrong: { value: Math.min(1, GRID_OPACITY * 1.6) },
        uAlpha: { value: 1 },
      },
      blending: THREE.NoBlending,
    });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.material);
    this.mesh.frustumCulled = false;
  }

  get uniforms() { return this.material.uniforms; }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
