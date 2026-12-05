// Unit cubes for one box, drawn as one instanced mesh with a custom shader:
// three face colors that lighten toward the top of the shape, crisp edges,
// a hairline gap, and cubes that scale and fade in or out when a side changes.
//
// Every possible cube up to CUBE_LIMIT per side has a fixed slot. A slot's
// presence runs from 0 (gone) to 1 (in place); only presence changes.

import * as THREE from 'three';
import { CUBE_LIMIT, CUBE_GAP, DURATION } from './config.js';
import { ease, reducedMotion } from './anim.js';
import { FACE_GLSL } from './shading.js';

const vertexShader = /* glsl */ `
  attribute vec3 aCell;     // x = along the length, y = layer, z = along the width
  attribute float aP;       // presence, 0 to 1
  attribute float aAccent;  // 0 = this box's colors, 1 = accent colors
  uniform vec3 uOffset;
  uniform float uGap;
  uniform float uTop;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vT;
  varying float vP;
  varying float vAccent;

  void main() {
    if (aP <= 0.001) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // outside the view: nothing drawn
      return;
    }
    vec3 p = uOffset + aCell + 0.5 + position * (1.0 - uGap) * aP;
    vT = clamp((uOffset.y + aCell.y + position.y + 0.5) / uTop, 0.0, 1.0);
    vUv = uv;
    vNormal = normal;
    vP = aP;
    vAccent = aAccent;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColors[7];
  uniform vec3 uAccent[7];
  uniform vec3 uBg;
  uniform float uEdgePx;
  uniform float uEdgeAlpha;
  uniform float uAlpha;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vT;
  varying float vP;
  varying float vAccent;
  ${FACE_GLSL}

  void main() {
    vec3 face = mix(faceColor(uColors, vNormal, vT), faceColor(uAccent, vNormal, vT), vAccent);
    vec3 edge = mix(uColors[6], uAccent[6], vAccent);
    float e = borderLine(min(vUv, 1.0 - vUv), fwidth(vUv), uEdgePx) * uEdgeAlpha;
    vec3 col = mix(face, edge, e);
    col = mix(uBg, col, 0.35 + 0.65 * vP); // a cube brightens as it grows in
    gl_FragColor = vec4(col * uAlpha, uAlpha);
  }
`;

const L = CUBE_LIMIT;
const slot = (i, j, k) => i + L * (j + L * k); // i along the length, j along the width, k up

export class CubeBox {
  constructor({ colors, accent, bg }) {
    const count = L * L * L;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = box.index;
    for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, box.getAttribute(name));

    const cells = new Float32Array(count * 3);
    for (let k = 0; k < L; k++) for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
      cells.set([i, k, j], slot(i, j, k) * 3);
    }
    geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 3));
    this.p = new Float32Array(count);
    this.pAttr = new THREE.InstancedBufferAttribute(this.p, 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aP', this.pAttr);
    this.accent = new Float32Array(count);
    this.accentAttr = new THREE.InstancedBufferAttribute(this.accent, 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAccent', this.accentAttr);
    geometry.instanceCount = count;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uOffset: { value: new THREE.Vector3() },
        uGap: { value: CUBE_GAP },
        uTop: { value: 1 },
        uColors: { value: colors },
        uAccent: { value: accent },
        uBg: { value: bg },
        uEdgePx: { value: 1 },
        uEdgeAlpha: { value: 0.8 },
        uAlpha: { value: 1 },
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;

    // Each slot's presence tween
    this.from = new Float32Array(count);
    this.to = new Float32Array(count);
    this.start = new Float64Array(count);
    this.active = new Set();
    this.size = [0, 0, 0];
  }

  get uniforms() { return this.material.uniforms; }

  // Show l × w × h cubes. With animate, cubes that join or leave scale and fade.
  setSize([l, w, h], animate) {
    this.size = [l, w, h];
    const instant = !animate || reducedMotion();
    const now = performance.now();
    for (let k = 0; k < L; k++) for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
      const s = slot(i, j, k);
      const target = i < l && j < w && k < h ? 1 : 0;
      const current = this.active.has(s) ? this.to[s] : this.p[s];
      if (current === target && (instant ? this.p[s] === target : true)) continue;
      if (instant) {
        this.p[s] = target;
        this.active.delete(s);
      } else {
        this.from[s] = this.p[s];
        this.to[s] = target;
        this.start[s] = now;
        this.active.add(s);
      }
    }
    this.pAttr.needsUpdate = true;
  }

  // Advances the cubes that are scaling in or out. Returns true if any moved.
  update(now) {
    if (!this.active.size) return false;
    for (const s of this.active) {
      const t = Math.min(1, Math.max(0, (now - this.start[s]) / DURATION.small3d));
      this.p[s] = this.from[s] + (this.to[s] - this.from[s]) * ease(t);
      if (t >= 1) this.active.delete(s);
    }
    this.pAttr.needsUpdate = true;
    return true;
  }

  get busy() { return this.active.size > 0; }

  // How the cubes are drawn this pass: 'normal', 'depth' (depth only) or 'add'
  // (adds alpha-weighted color on top, used while crossfading to the solid).
  setPass(pass, alpha = 1) {
    const m = this.material;
    m.colorWrite = pass !== 'depth';
    m.depthWrite = pass !== 'add';
    m.depthFunc = THREE.LessEqualDepth;
    if (pass === 'add') {
      m.blending = THREE.CustomBlending;
      m.blendEquation = THREE.AddEquation;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = THREE.OneFactor;
      m.blendSrcAlpha = THREE.OneFactor;
      m.blendDstAlpha = THREE.OneFactor;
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
