// The solid: one smooth box with the same face colors as the cubes, crisp
// outer edges, and a unit grid on its faces.
//
// The grid draws a line every 1 unit while lines stay at least GRID_MIN_PX
// apart on screen, then every 5, then every 10, with every 10th line a little
// stronger. Spacing is measured on screen, per pixel, so faces seen at a steep
// angle drop to a coarser grid on their own and never show moiré.
//
// It can also draw just part of the box (uLo to uHi, for the build's sweep and
// rise), one slab per layer (Separate layers), in the accent color, or as a
// see-through ghost (Hidden cubes).
//
// Cut-outs: a box skips up to two notches (uHoles), and a second SolidBox
// made with wall: true draws a notch's inside walls. It is the notch's box
// drawn inside out (its far faces), kept only where it is inside the box.

import * as THREE from 'three';
import { GRID_MIN_PX, GRID_OPACITY, LAYERS_MAX } from './config.js';
import { FACE_GLSL, BLOCK_GLSL, STOPS, EDGE, SIDE_LO } from './shading.js';

const vertexShader = /* glsl */ `
  attribute float aLayer;   // which slab, when drawn as layers
  uniform vec3 uOffset;
  uniform vec3 uLo;         // the part of the box to draw, in units from its corner
  uniform vec3 uHi;
  uniform float uLayered;   // 1: one slab per layer
  uniform float uSep;       // extra space between layers
  uniform vec3 uLayerDir;   // which way the layers stack: up (the base), x (the side) or z (the front)
  uniform vec3 uBandDir;    // which way layer colors run, now and before
  uniform vec3 uBandDirOld;
  uniform float uTop;
  varying vec3 vCoord;      // position inside the box, in units from its corner
  varying vec3 vLo;
  varying vec3 vHi;
  varying vec3 vNormal;
  varying float vY;
  varying float vBand;
  varying float vBandOld;

  void main() {
    vec3 lo = uLo;
    vec3 hi = uHi;
    float lift = 0.0;
    if (uLayered > 0.5) {
      lo = mix(lo, max(lo, vec3(aLayer)), uLayerDir);
      hi = mix(hi, min(hi, vec3(aLayer + 1.0)), uLayerDir);
      lift = aLayer * uSep;
    } else if (aLayer > 0.5) {
      hi = mix(hi, lo, uLayerDir);
    }
    vec3 span = hi - lo;
    if (min(span.x, min(span.y, span.z)) < 1e-4) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // nothing to draw
      return;
    }
    vec3 local = mix(lo, hi, position + 0.5);
    vCoord = local;
    vLo = lo;
    vHi = hi;
    vNormal = normal;
    vY = uOffset.y + local.y; // height above the floor, in units
    vBand = dot(uOffset + local, uBandDir);
    vBandOld = dot(uOffset + local, uBandDirOld);
    gl_Position = projectionMatrix * viewMatrix * vec4(uOffset + local + uLayerDir * lift, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColors[${3 * STOPS + 1}];
  uniform vec3 uAccent[${3 * STOPS + 1}];
  uniform float uTop;
  uniform float uBands;
  uniform vec2 uBandTop;    // how many layers, the new way and the old way
  uniform float uBandMix;   // 0 to 1: from the old way to the new
  uniform float uAccentMix;
  uniform float uEdgePx;
  uniform float uEdgeAlpha;
  uniform float uLinePx;
  uniform float uMinPx;
  uniform float uGridAlpha;
  uniform float uGridStrong;
  uniform float uAlpha;
  uniform float uGhost;
  uniform float uGhostPass;
  uniform float uHoles;     // how many notches the box skips
  uniform vec3 uHoleLo[2];
  uniform vec3 uHoleHi[2];
  uniform float uWall;      // 1: this draws a notch's walls
  uniform vec3 uHostSize;   // the box the walls are inside
  uniform vec3 uOffset;
  uniform vec3 uBandDir;
  varying vec3 vCoord;
  varying vec3 vLo;
  varying vec3 vHi;
  varying vec3 vNormal;
  varying float vY;
  varying float vBand;
  varying float vBandOld;
  ${FACE_GLSL}
  ${BLOCK_GLSL}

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
    for (int i = 0; i < 2; i++) {
      if (float(i) < uHoles && all(greaterThan(vCoord, uHoleLo[i] - 1e-3)) && all(lessThan(vCoord, uHoleHi[i] + 1e-3))) discard;
    }
    if (uWall > 0.5 && (any(lessThan(vCoord, vec3(1e-3))) || any(greaterThan(vCoord, uHostSize - 1e-3)))) discard;
    vec3 n = abs(vNormal);
    vec2 c; vec2 lo; vec2 hi;
    if (n.y > 0.5) { c = vCoord.xz; lo = vLo.xz; hi = vHi.xz; }
    else if (n.z > 0.5) { c = vCoord.xy; lo = vLo.xy; hi = vHi.xy; }
    else { c = vCoord.zy; lo = vLo.zy; hi = vHi.zy; }
    vec2 fw = fwidth(c);
    vec2 gx = dFdx(c);
    vec2 gy = dFdy(c);
    vec2 across = sqrt(gx * gx + gy * gy); // true spacing on slanted faces

    vec3 own = faceColor(uColors, vNormal, heightT(vY, uTop, uBands));
    if (uBands > 0.5) {
      own = faceColor(uColors, vNormal, heightT(vBand, uBandTop.x, uBands));
      if (uBandMix < 0.999) own = mix(faceColor(uColors, vNormal, heightT(vBandOld, uBandTop.y, uBands)), own, uBandMix);
    }
    // Block styles, one unit cell at a time: the cell behind this point of
    // the face (in front of it, for a notch's walls), the point inside it,
    // and the face's own 0 to 1 coordinate, turned to match a cube's faces
    vec3 cell = floor(vCoord - (uWall > 0.5 ? -1.0 : 1.0) * vNormal * 0.5);
    vec3 p = vCoord - cell - 0.5;
    vec2 uv;
    if (n.y > 0.5) uv = vec2(p.x, vNormal.y > 0.0 ? -p.z : p.z);
    else if (n.z > 0.5) uv = vec2(vNormal.z > 0.0 ? p.x : -p.x, p.y);
    else uv = vec2(vNormal.x > 0.0 ? -p.z : p.z, p.y);
    uv += 0.5;
    float px = 1.0 / max(max(across.x, across.y), 1e-4);
    float layer = dot(cell, uBandDir) + floor(dot(uOffset, uBandDir) + 0.5);
    vec3 seen = uWall > 0.5 ? -vNormal : vNormal; // a notch's walls are seen from inside
    own = blockBase(own, seen, cell);

    vec3 col = mix(own, faceColor(uAccent, vNormal, heightT(vY, uTop, 0.0)), uAccentMix);
    vec3 edge = mix(uColors[${EDGE}], uAccent[${EDGE}], uAccentMix);
    vec3 sideLo = mix(uColors[${SIDE_LO}], uAccent[${SIDE_LO}], uAccentMix);
    if (uGhostPass < 0.5 && uBlock > 0.5 && uBlock < 5.5) {
      edge = blockEdge(edge, col);
      sideLo = edge;
    }
    col = blockDetail(col, seen, uv, p, cell, layer, px);
    float grid = max(gridAxis(c.x, across.x), gridAxis(c.y, across.y));
    // Dark theme edges are light, so on a pale face (the lit top) the grid
    // switches to the darker side color to stay visible.
    vec3 luma = vec3(0.2126, 0.7152, 0.0722);
    float pale = smoothstep(0.55, 0.8, dot(col, luma)) * step(0.5, dot(edge, luma));
    col = mix(col, mix(edge, sideLo, pale), grid);
    float border = borderLine(min(c - lo, hi - c), fw, uEdgePx) * uEdgeAlpha;
    col = mix(col, edge, border);
    float a = uAlpha;
    if (uGhostPass > 0.5) a *= mix(mix(1.0, 0.13, uGhost), mix(1.0, 0.5, uGhost), border);
    gl_FragColor = vec4(col * a, a);
  }
`;

export class SolidBox {
  constructor({ colors, accent, wall = false }) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = box.index;
    for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, box.getAttribute(name));
    geometry.setAttribute('aLayer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: LAYERS_MAX }, (_, i) => i), 1));
    geometry.instanceCount = 1;
    this.geometry = geometry;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uOffset: { value: new THREE.Vector3() },
        uLo: { value: new THREE.Vector3() },
        uHi: { value: new THREE.Vector3(1, 1, 1) },
        uLayered: { value: 0 },
        uSep: { value: 0 },
        uLayerDir: { value: new THREE.Vector3(0, 1, 0) },
        uBandDir: { value: new THREE.Vector3(0, 1, 0) },
        uBandDirOld: { value: new THREE.Vector3(0, 1, 0) },
        uBandTop: { value: new THREE.Vector2(1, 1) },
        uBandMix: { value: 1 },
        uTop: { value: 1 },
        uBands: { value: 0 },
        uColors: { value: colors },
        uAccent: { value: accent },
        uAccentMix: { value: 0 },
        uEdgePx: { value: 1 },
        uEdgeAlpha: { value: 0.9 },
        uLinePx: { value: 1 },
        uMinPx: { value: GRID_MIN_PX },
        uGridAlpha: { value: GRID_OPACITY },
        uGridStrong: { value: Math.min(1, GRID_OPACITY * 1.6) },
        uAlpha: { value: 1 },
        uGhost: { value: 0 },
        uGhostPass: { value: 0 },
        uHoles: { value: 0 },
        uHoleLo: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uHoleHi: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uWall: { value: wall ? 1 : 0 },
        uHostSize: { value: new THREE.Vector3(1, 1, 1) },
        uBlock: { value: 0 },
        uNatural: { value: 1 },
        uRealStud: { value: 0 },
      },
      blending: THREE.NoBlending,
      side: wall ? THREE.BackSide : THREE.FrontSide,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  get uniforms() { return this.material.uniforms; }

  // Notches the box skips: [{ lo: [x, y, z], hi: [x, y, z] }, ...] in units from its corner
  setHoles(holes) {
    const u = this.material.uniforms;
    u.uHoles.value = Math.min(2, holes.length);
    holes.slice(0, 2).forEach((hole, i) => {
      u.uHoleLo.value[i].set(...hole.lo);
      u.uHoleHi.value[i].set(...hole.hi);
    });
  }

  // Draws the part of the box from lo to hi ([x, y, z] in units), as one piece
  // or as slabs one layer thick with sep units between them, stacked along
  // world axis dir (0 x, 1 y up, 2 z).
  setShape(lo, hi, layers, sep, dir = 1) {
    const u = this.material.uniforms;
    u.uLo.value.set(lo[0], lo[1], lo[2]);
    u.uHi.value.set(hi[0], hi[1], hi[2]);
    const layered = layers > 0;
    u.uLayered.value = layered ? 1 : 0;
    u.uSep.value = sep;
    u.uLayerDir.value.set(dir === 0 ? 1 : 0, dir === 1 ? 1 : 0, dir === 2 ? 1 : 0);
    this.geometry.instanceCount = layered ? Math.min(LAYERS_MAX, layers) : 1;
  }

  // 'normal' (opaque), 'ghost-depth' (depth only) or 'ghost' (blended see-through).
  setPass(pass, alpha = 1) {
    const m = this.material;
    m.colorWrite = pass !== 'ghost-depth';
    m.depthWrite = pass !== 'ghost';
    m.depthFunc = THREE.LessEqualDepth;
    m.uniforms.uGhostPass.value = pass === 'ghost' ? 1 : 0;
    if (pass === 'ghost') {
      m.blending = THREE.CustomBlending;
      m.blendEquation = THREE.AddEquation;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = THREE.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = THREE.OneFactor;
      m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    } else {
      m.blending = THREE.NoBlending;
    }
    m.uniforms.uAlpha.value = alpha;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
