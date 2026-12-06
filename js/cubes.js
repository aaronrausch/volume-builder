// Unit cubes for one box, drawn as one instanced mesh with a custom shader:
// three face colors that lighten toward the top of the shape, crisp edges,
// a thin gap, and cubes that scale and fade in or out when a side changes.
//
// Every possible cube up to CUBE_LIMIT per side has a fixed slot. Each slot has
// a presence (0 gone, 1 in place), a drop (how far above its place it is, for
// the build), and an accent amount (the newest layer, and hidden cubes).
//
// Hidden cubes: cubes you can't see from where the viewer is are drawn solid
// in the accent color, while the rest turn into see-through ghosts
// (uGhost 0 to 1). As the box turns, cubes that become hidden grow inside
// their ghosts and cubes that come into view shrink away (aHidden eases).
// That takes three passes (see scene.js): the hidden cubes, then the ghosts'
// depth, then the ghosts blended on top.

import * as THREE from 'three';
import { CUBE_LIMIT, CUBE_GAP, DURATION } from './config.js';
import { ease, reducedMotion, playback } from './anim.js';
import { FACE_GLSL, BLOCK_GLSL, STOPS, EDGE } from './shading.js';

const vertexShader = /* glsl */ `
  attribute vec3 aCell;     // x = along the length, y = layer, z = along the width
  attribute float aP;       // presence, 0 to 1
  attribute float aDrop;    // height above its place, in cubes
  attribute float aAccent;  // 0 = this box's colors, 1 = accent colors
  attribute float aHidden;  // 1 if the viewer can't see the cube (eased, 0 to 1)
  attribute float aPart;    // 0 the cube, 1 its snap stud
  uniform vec3 uOffset;
  uniform float uGap;
  uniform float uTop;
  uniform float uSep;       // extra space between layers (Separate layers)
  uniform vec3 uLayerDir;   // which way the layers stack: up (the base), x (the side) or z (the front)
  uniform vec3 uBandDir;    // which way layer colors run, and which way they ran before (uBandMix)
  uniform vec3 uBandDirOld;
  uniform vec3 uDropDir;    // which way a dropping cube sits from its place (up for a build)
  uniform float uGhost;     // 0 to 1: how far the Hidden cubes view has turned on
  uniform float uPass;      // 0 every cube; 1 the solid part; 2 the ghost part
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vY;
  varying float vMid;
  varying float vMidOld;
  varying float vP;
  varying float vAccent;
  varying float vHid;
  varying vec3 vCell;       // which cube, counted from the box's corner (block styles)
  varying vec3 vLocal;      // the point inside the cube, -0.5 to 0.5
  varying float vLayer;     // which layer, the way the layer colors run
  varying float vPart;

  void main() {
    bool ghosting = uGhost > 0.001;
    bool show = aP > 0.001;
    bool solidPass = uPass > 0.5 && uPass < 1.5;
    if (solidPass) show = show && (!ghosting || aHidden > 0.001);
    if (uPass > 1.5) show = show && ghosting && aHidden < 0.999;
    if (!show) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // outside the view: nothing drawn
      return;
    }
    vec3 cell = uOffset + aCell + 0.5;
    // A cube turning hidden grows inside its ghost; one coming into view shrinks away
    float grow = solidPass && ghosting ? aHidden : 1.0;
    vec3 p = cell + uLayerDir * dot(aCell, uLayerDir) * uSep + uDropDir * aDrop + position * (1.0 - uGap) * aP * grow;
    vY = cell.y + position.y; // height above the floor, in cubes
    vMid = dot(cell, uBandDir);       // the middle of its layer, counted the way the layers run
    vMidOld = dot(cell, uBandDirOld);
    vUv = uv;
    vNormal = normal;
    vP = aP;
    vAccent = max(aAccent, aHidden > 0.001 ? uGhost : 0.0);
    vHid = aHidden;
    vCell = aCell;
    vLocal = position;
    vLayer = dot(aCell, uBandDir) + floor(dot(uOffset, uBandDir) + 0.5);
    vPart = aPart;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColors[${3 * STOPS + 1}];
  uniform vec3 uAccent[${3 * STOPS + 1}];
  uniform vec3 uBg;
  uniform float uTop;
  uniform float uBands;
  uniform vec2 uBandTop;    // how many layers, the new way and the old way
  uniform float uBandMix;   // 0 to 1: from the old way to the new
  uniform float uEdgePx;
  uniform float uEdgeAlpha;
  uniform float uAlpha;
  uniform float uGhost;
  uniform float uPass;
  uniform float uDepthOnly; // 1 for a depth-only pass: no color worked out
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vY;
  varying float vMid;
  varying float vMidOld;
  varying float vP;
  varying float vAccent;
  varying float vHid;
  varying vec3 vCell;
  varying vec3 vLocal;
  varying float vLayer;
  varying float vPart;
  ${FACE_GLSL}
  ${BLOCK_GLSL}

  void main() {
    if (uDepthOnly > 0.5) {
      gl_FragColor = vec4(0.0);
      return;
    }
    vec3 cell = floor(vCell + 0.5);
    vec2 fu = fwidth(vUv);
    float px = 1.0 / max(max(fu.x, fu.y), 1e-4); // screen pixels across one cube
    // With bands, every face of a cube (its bottom too) takes its layer's color
    vec3 own = faceColor(vNormal, heightT(vY, uTop, uBands));
    if (uBands > 0.5) {
      own = faceColor(vNormal, heightT(vMid, uBandTop.x, uBands));
      if (uBandMix < 0.999) own = mix(faceColor(vNormal, heightT(vMidOld, uBandTop.y, uBands)), own, uBandMix);
    }
    own = blockBase(own, vNormal, cell);
    vec3 face = mix(own, faceColorAccent(vNormal, heightT(vY, uTop, 0.0)), vAccent);
    vec3 edge = mix(uColors[${EDGE}], uAccent[${EDGE}], vAccent);
    if (uPass < 1.5) edge = blockEdge(edge, face); // ghosts keep their light edges
    float e;
    if (vPart > 0.5) {
      // A snap stud: lit on top with a crisp rim, its side darker where it
      // meets the cube and as it turns away
      vec3 n = normalize(vNormal);
      if (n.y > 0.5) {
        float r = length(vUv - 0.5) * 2.0;
        face *= 1.03 + 0.07 * smoothstep(0.55, 0.92, r);
        e = 1.0 - smoothstep(uEdgePx - 0.75, uEdgePx + 0.75, (1.0 - r) / max(fwidth(r), 1e-5)) * 1.0;
        e *= 0.7;
      } else {
        face *= mix(0.78, 1.0, smoothstep(0.0, 0.7, vUv.y));
        face *= mix(0.72, 1.0, smoothstep(0.0, 0.5, abs(dot(n, viewDir()))));
        e = borderLine(vec2(1.0, min(vUv.y, 1.0 - vUv.y)), fwidth(vUv), uEdgePx) * 0.7;
      }
    } else {
      face = blockDetail(face, vNormal, vUv, vLocal, cell, floor(vLayer + 0.5), px);
      e = borderLine(min(vUv, 1.0 - vUv), fwidth(vUv), uEdgePx);
    }
    vec3 col = mix(face, edge, e * uEdgeAlpha);
    col = mix(uBg, col, 0.35 + 0.65 * vP); // a cube brightens as it grows in
    float a = uAlpha;
    if (uPass > 1.5) {
      // Ghosts: faces nearly clear, edges still faintly there; a ghost
      // fades as its cube turns hidden
      a *= mix(mix(1.0, 0.13, uGhost), mix(1.0, 0.5, uGhost), e) * (1.0 - vHid);
    }
    gl_FragColor = vec4(col * a, a);
  }
`;

const L = CUBE_LIMIT;
const slot = (i, j, k) => i + L * (j + L * k); // i along the length, j along the width, k up
export { slot as cubeSlot };

// A small overshoot, then rest: "settle", never a bounce.
const settle = (t) => {
  const s = 0.9;
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
const EASINGS = [ease, settle, (t) => t];

// One animated value per slot, sent to the GPU as an instanced attribute.
class Channel {
  constructor(count, geometry, name) {
    this.v = new Float32Array(count);
    this.attr = new THREE.InstancedBufferAttribute(this.v, 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, this.attr);
    this.from = new Float32Array(count);
    this.to = new Float32Array(count);
    this.start = new Float64Array(count);
    this.dur = new Float32Array(count);
    this.easing = new Uint8Array(count);
    this.active = new Set();
  }

  set(s, value) {
    this.active.delete(s);
    if (this.v[s] !== value) {
      this.v[s] = value;
      this.attr.needsUpdate = true;
    }
  }

  // Where this slot is headed
  target(s) {
    return this.active.has(s) ? this.to[s] : this.v[s];
  }

  animate(s, to, now, duration, easing = 0) {
    if (duration <= 0 || reducedMotion()) return this.set(s, to);
    this.from[s] = this.v[s];
    this.to[s] = to;
    this.start[s] = now;
    this.dur[s] = duration;
    this.easing[s] = easing;
    this.active.add(s);
  }

  update(now) {
    if (!this.active.size) return false;
    for (const s of this.active) {
      const t = Math.min(1, Math.max(0, (now - this.start[s]) / this.dur[s]));
      this.v[s] = this.from[s] + (this.to[s] - this.from[s]) * EASINGS[this.easing[s]](t);
      if (t >= 1) {
        this.v[s] = this.to[s];
        this.active.delete(s);
      }
    }
    this.attr.needsUpdate = true;
    return true;
  }
}

// A snap cube's stud: a short round post on the cube's top (block styles
// Snap, Mixed and Worn). Sizes are in cubes.
const STUD = { r: 0.24, h: 0.11, segments: 24 };
const SNAP_STYLES = [1, 2, 3];

// One cube and its stud in one shape; aPart tells them apart. The stud's
// indices come last, so drawing only the first boxCount leaves it out.
function cubeShape() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const stud = new THREE.CylinderGeometry(STUD.r, STUD.r, STUD.h, STUD.segments, 1, false);
  stud.translate(0, 0.5 + STUD.h / 2, 0);
  const studIndex = stud.index.array.slice(0, stud.groups[2].start); // the side and top, not the bottom inside the cube
  const n = box.attributes.position.count;
  const join = (name, size) => {
    const a = box.getAttribute(name).array;
    const b = stud.getAttribute(name).array;
    const out = new Float32Array(a.length + b.length);
    out.set(a);
    out.set(b, a.length);
    return new THREE.BufferAttribute(out, size);
  };
  const part = new Float32Array(n + stud.attributes.position.count).fill(1, n);
  const index = new Uint16Array(box.index.count + studIndex.length);
  index.set(box.index.array);
  index.set(studIndex.map((i) => i + n), box.index.count);
  return {
    position: join('position', 3), normal: join('normal', 3), uv: join('uv', 2),
    part: new THREE.BufferAttribute(part, 1), index: new THREE.BufferAttribute(index, 1),
    boxCount: box.index.count, allCount: index.length,
  };
}

export class CubeBox {
  constructor({ colors, accent, bg }) {
    const count = L * L * L;
    const shape = cubeShape();
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, shape[name]);
    geometry.setAttribute('aPart', shape.part);
    geometry.setDrawRange(0, shape.boxCount);
    this.shape = shape;

    const cells = new Float32Array(count * 3);
    for (let k = 0; k < L; k++) for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
      cells.set([i, k, j], slot(i, j, k) * 3);
    }
    geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 3));
    this.p = new Channel(count, geometry, 'aP');
    this.drop = new Channel(count, geometry, 'aDrop');
    this.accent = new Channel(count, geometry, 'aAccent');
    this.hid = new Channel(count, geometry, 'aHidden');
    // Cells taken out of the box (a cut-out, or chiseled away)
    this.removed = new Uint8Array(count);
    // Which way the viewer looks from, per axis (x, y up, z front): 1, −1, or
    // 0 when that axis is face-on. A cube is hidden when its neighbors on
    // every side the viewer could see it from are all there.
    this.view = [1, 1, 1];
    this.noHidden = false; // a cut-out's ghost has no hidden cubes
    geometry.instanceCount = count;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uOffset: { value: new THREE.Vector3() },
        uGap: { value: CUBE_GAP },
        uTop: { value: 1 },
        uBands: { value: 0 },
        uSep: { value: 0 },
        uLayerDir: { value: new THREE.Vector3(0, 1, 0) },
        uBandDir: { value: new THREE.Vector3(0, 1, 0) },
        uBandDirOld: { value: new THREE.Vector3(0, 1, 0) },
        uBandTop: { value: new THREE.Vector2(1, 1) },
        uBandMix: { value: 1 },
        uDropDir: { value: new THREE.Vector3(0, 1, 0) },
        uGhost: { value: 0 },
        uPass: { value: 0 },
        uColors: { value: colors },
        uAccent: { value: accent },
        uBg: { value: bg },
        uEdgePx: { value: 1 },
        uEdgeAlpha: { value: 0.8 },
        uAlpha: { value: 1 },
        uDepthOnly: { value: 0 },
        uBlock: { value: 0 },
        uNatural: { value: 1 },
        uRealStud: { value: 1 },
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.size = [0, 0, 0];
  }

  get uniforms() { return this.material.uniforms; }

  // How each cube looks (BLOCK_STYLES in shading.js); snap cubes add their studs
  setBlock(style) {
    this.uniforms.uBlock.value = style;
    this.mesh.geometry.setDrawRange(0, SNAP_STYLES.includes(style) ? this.shape.allCount : this.shape.boxCount);
  }

  // Is cell (i, j, k) part of the box?
  has(i, j, k) {
    const [l, w, h] = this.size;
    return i >= 0 && j >= 0 && k >= 0 && i < l && j < w && k < h && !this.removed[slot(i, j, k)];
  }

  // Show l × w × h cubes. With animate, cubes that join or leave scale and fade.
  setSize([l, w, h], animate = false) {
    this.size = [l, w, h];
    const now = playback.now();
    for (let k = 0; k < L; k++) for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
      const s = slot(i, j, k);
      const target = this.has(i, j, k) ? 1 : 0;
      if (this.p.target(s) !== target || (!animate && this.p.v[s] !== target)) {
        this.p.animate(s, target, now, animate ? DURATION.small3d : 0);
      }
    }
    this.findHidden(animate);
  }

  // Takes out cells ([s, ...] slots, or none) and shows the box without them
  setRemoved(slots, animate) {
    this.removed.fill(0);
    for (const s of slots ?? []) this.removed[s] = 1;
    this.setSize(this.size, animate);
  }

  // Marks the cubes the viewer can't see (eased with animate). Returns true
  // if any changed.
  findHidden(animate = false) {
    const [l, w, h] = this.size;
    const [vx, vy, vz] = this.view;
    const now = playback.now();
    const ms = animate ? DURATION.small3d : 0;
    let changed = false;
    const mark = (s, hidden) => {
      if (this.hid.target(s) === hidden) return;
      this.hid.animate(s, hidden, now, ms);
      changed = true;
    };
    for (let k = 0; k < h; k++) for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) {
      const hidden = !this.noHidden && this.has(i, j, k)
        && (!vx || this.has(i + vx, j, k))
        && (!vy || this.has(i, j, k + vy))
        && (!vz || this.has(i, j + vz, k)) ? 1 : 0;
      mark(slot(i, j, k), hidden);
    }
    // Cells outside the box are never hidden
    if (this.lastSize && this.lastSize.some((v, a) => v > this.size[a])) {
      for (let s = 0; s < this.hid.v.length; s++) {
        const i = s % L;
        const j = Math.floor(s / L) % L;
        const k = Math.floor(s / (L * L));
        if (i >= l || j >= w || k >= h) mark(s, 0);
      }
    }
    this.lastSize = [...this.size];
    return changed;
  }

  // How many cubes are in the box, and how many of them are hidden
  counts() {
    const [l, w, h] = this.size;
    let present = 0;
    let hidden = 0;
    for (let k = 0; k < h; k++) for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) {
      if (!this.has(i, j, k)) continue;
      present += 1;
      if (this.hid.target(slot(i, j, k)) > 0.5) hidden += 1;
    }
    return { present, hidden };
  }

  // The cube under a ray (origin and direction in world space, the box's
  // corner at offset), as [i, j, k], or null. Separated layers count.
  pick(origin, dir, offset, sep = 0, layerDir = [0, 1, 0]) {
    const [l, w, h] = this.size;
    let best = null;
    let bestT = Infinity;
    const lo = [0, 0, 0];
    const hi = [0, 0, 0];
    for (let k = 0; k < h; k++) for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) {
      if (!this.has(i, j, k) || this.p.target(slot(i, j, k)) < 0.5) continue;
      const cell = [i, k, j]; // world x, y, z
      const lift = (cell[0] * layerDir[0] + cell[1] * layerDir[1] + cell[2] * layerDir[2]) * sep;
      let t0 = -Infinity;
      let t1 = Infinity;
      for (let a = 0; a < 3; a++) {
        lo[a] = offset[a] + cell[a] + layerDir[a] * lift;
        hi[a] = lo[a] + 1;
        if (Math.abs(dir[a]) < 1e-9) {
          if (origin[a] < lo[a] || origin[a] > hi[a]) { t0 = Infinity; break; }
          continue;
        }
        let ta = (lo[a] - origin[a]) / dir[a];
        let tb = (hi[a] - origin[a]) / dir[a];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
      }
      if (t0 <= t1 && t0 < bestT) {
        bestT = t0;
        best = [i, j, k];
      }
    }
    return best;
  }

  // ---------- Build ----------

  // Every cube scales away (the start of a build).
  clear(duration) {
    const now = playback.now();
    for (let s = 0; s < this.p.v.length; s++) {
      if (this.p.target(s) !== 0) this.p.animate(s, 0, now, duration);
      this.drop.set(s, 0);
      this.accent.set(s, 0);
    }
  }

  // Slots ([s, ...]) slide into place from `height` cubes away along
  // uDropDir, in the accent color.
  dropSlots(slots, duration, height) {
    const now = playback.now();
    for (const s of slots) {
      if (this.removed[s]) continue;
      this.p.set(s, 0);
      this.p.animate(s, 1, now, duration * 0.5);
      this.drop.set(s, height);
      this.drop.animate(s, 0, now, duration, 1);
      this.accent.set(s, 1);
    }
  }

  // The slots of slice n along axis (0 length, 1 width, 2 height) in an
  // l × w × h box: one layer of cubes standing in that direction.
  sliceSlots(axis, n, [l, w, h]) {
    const out = [];
    for (let k = 0; k < h; k++) for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) {
      if ([i, j, k][axis] === n) out.push(slot(i, j, k));
    }
    return out;
  }

  // Cubes past the first `keep` slices along axis scale away.
  clearSlices(axis, keep, size, duration) {
    const now = playback.now();
    for (let n = keep; n < size[axis]; n++) {
      for (const s of this.sliceSlots(axis, n, size)) {
        if (this.p.target(s) !== 0) this.p.animate(s, 0, now, duration);
        this.drop.set(s, 0);
        this.accent.set(s, 0);
      }
    }
  }

  // Fades slots to or from the accent color.
  accentSlots(slots, to, duration) {
    const now = playback.now();
    for (const s of slots) this.accent.animate(s, to, now, duration);
  }

  // Fades layer k (or every layer, with k = null) to or from the accent color.
  accentLayer(k, to, duration) {
    const now = playback.now();
    const [l, w, h] = this.size;
    for (let kk = 0; kk < h; kk++) {
      if (k != null && kk !== k) continue;
      for (let j = 0; j < w; j++) for (let i = 0; i < l; i++) this.accent.animate(slot(i, j, kk), to, now, duration);
    }
  }

  // Ends a build early: every cube eases into place in its normal color.
  settle() {
    const now = playback.now();
    for (let s = 0; s < this.p.v.length; s++) {
      if (this.drop.target(s) !== 0 || this.drop.v[s] !== 0) this.drop.animate(s, 0, now, DURATION.small3d);
      if (this.accent.target(s) !== 0) this.accent.animate(s, 0, now, DURATION.small3d);
    }
    this.setSize(this.size, true);
  }

  // Advances every moving cube. Returns true if any moved.
  update(now) {
    const a = this.p.update(now);
    const b = this.drop.update(now);
    const c = this.accent.update(now);
    const d = this.hid.update(now);
    return a || b || c || d;
  }

  get busy() { return this.p.active.size + this.drop.active.size + this.accent.active.size + this.hid.active.size > 0; }

  // How the cubes are drawn this pass:
  //   'normal'  every cube, opaque
  //   'solid'   the cubes that stay solid (all, or only hidden ones while ghosting)
  //   'ghost-depth', 'ghost'  the see-through cubes: depth first, then blended color
  //   'depth', 'add'  the crossfade to the solid (depth only, then added color);
  //            'depth' also goes first in a plain pass, and 'solid-depth' before
  //            'solid', so a costly cube style is worked out once a pixel
  setPass(pass, alpha = 1) {
    const m = this.material;
    const u = m.uniforms;
    const depthOnly = pass === 'depth' || pass === 'ghost-depth' || pass === 'solid-depth';
    m.colorWrite = !depthOnly;
    m.depthWrite = pass !== 'add' && pass !== 'ghost';
    m.depthFunc = THREE.LessEqualDepth;
    u.uPass.value = pass === 'solid' || pass === 'solid-depth' ? 1 : pass === 'ghost' || pass === 'ghost-depth' ? 2 : 0;
    m.blending = THREE.NoBlending;
    if (pass === 'add' || pass === 'ghost') {
      m.blending = THREE.CustomBlending;
      m.blendEquation = THREE.AddEquation;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = pass === 'add' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = THREE.OneFactor;
      m.blendDstAlpha = pass === 'add' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    }
    u.uAlpha.value = alpha;
    u.uDepthOnly.value = depthOnly ? 1 : 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
