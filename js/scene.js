// The 3D stage: an orthographic camera in the textbook view, drag to turn
// the box any way (even upside-down), wheel or pinch to zoom, eased view
// moves, Level, auto-fit, the cubes-or-solid crossfade, the soft glow, the
// side labels drawn as a crisp overlay, and Pause for builds.
//
// A shape is { id, at: [x, y, z], size: [l, w, h], colors, labels, tag, sep, ghost }:
//   at      the corner nearest the origin; x runs along the length, y up, z along the width
//   colors  'normal' | 'accent' | 'highlight'
//   labels  [l, w, h], each a number, '?' or null (no line); or null for no labels
//   tag     'A' | 'B' for Composite
//   sep     space between layers, in cubes (Separate layers); 0 when joined
//   layerAxis  which side counts the layers: 2 height (layers like the base,
//           the default), 0 length (like the side) or 1 width (like the front).
//           Separate layers, layer colors and the build all follow it.
//   ghost   true to show the hidden cubes inside a see-through box (Hidden cubes)
//   removed cube slots taken out (Build's chisel); the box stays as cubes
// An arrow is { at: [x, y, z], dir: [x, y, z] }: the Missing side "?" arrow.

import * as THREE from 'three';
import { CUBE_LIMIT, DURATION, START_VIEW, MAX_PIXEL_RATIO, UNITS, FIT, ZOOM, GRID_MIN_PX, LAYERS_MAX, BUILD } from './config.js';
import { sideLabel, formatNumber, buildTimeline, growTimeline, levelView, upOnScreen } from './math.js';
import { tween, onFrame, reducedMotion, lerp, ease, playback } from './anim.js';
import { CubeBox, cubeSlot } from './cubes.js';
import { SolidBox } from './solid.js';
import { colorSet, backgroundColor, resolveSet, bandMode, floorColor, BLOCK_STYLES } from './shading.js';
import { createTurnControls } from './turn.js';

const DEG = Math.PI / 180;

// The camera's orientation for a turn (theta, toward the right side) and a
// tilt (phi, down from straight above), standing upright.
function orient(theta, phi) {
  const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
  const toward = new THREE.Vector3(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta));
  const up = toward.clone().cross(right);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, toward));
}
export const VIEWS = {
  start: orient(START_VIEW.turn * DEG, (90 - START_VIEW.tilt) * DEG),
  top: orient(0, 0),
  front: orient(0, Math.PI / 2),
  side: orient(Math.PI / 2, Math.PI / 2),
};
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const RADIUS = 1000; // camera distance; an orthographic camera only needs it out of the way
const NS = 'http://www.w3.org/2000/svg';
// Side labels: the gap between a dimension line and its number, and how much
// better (in px at 1920 wide) another edge must be before a label moves there
const LABEL_PAD = 22;
const LABEL_STICK = 14;

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smooth = (t) => t * t * (3 - 2 * t);
const linear = (t) => t;
// How tall a box of height h stands with sep cubes between its layers
const standing = (h, sep) => h + Math.max(0, h - 1) * sep;
// A box's size [l, w, h] with sep cubes between its layers along axis
// (0 length, 1 width, 2 height)
const spread = (size, sep, axis = 2) => size.map((v, k) => (k === axis ? standing(v, sep) : v));
// Size axes (length, width, height) are world axes x, z and y
const WORLD = [0, 2, 1];
const setDir = (v, axis) => v.set(WORLD[axis] === 0 ? 1 : 0, WORLD[axis] === 1 ? 1 : 0, WORLD[axis] === 2 ? 1 : 0);

export function createStage({ host, stage, dragArea, solidTag, theme = 'dark', palette = 'ocean', background = 'glow', blocks = 'smooth' }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    const note = document.createElement('p');
    note.className = 'no-webgl';
    note.textContent = "This computer can't show 3D. Try Chrome or Edge.";
    stage.append(note);
    const nothing = () => {};
    return {
      ok: false, setShapes: nothing, setForceSolid: nothing, setView: nothing, turn: nothing, tilt: nothing, level: nothing,
      setUnits: nothing, setLabels: nothing, setTheme: nothing, setPalette: nothing, setBackground: nothing, setBlocks: nothing, screenBox: () => null,
      build: () => null, grow: () => null, cancelBuild: nothing, pause: nothing, onPlay: nothing, onOrient: nothing,
      style: 'cubes', building: false, paused: false,
    };
  }

  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const canvas = renderer.domElement;
  canvas.className = 'stage-gl';
  const glowLayer = document.createElement('div');
  glowLayer.className = 'stage-glow';
  const overlay = svg('svg', { class: 'stage-overlay', 'aria-hidden': 'true', 'data-draw': 'cubes' });
  host.append(glowLayer, canvas, overlay);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, RADIUS * 3);

  const sceneCubes = new THREE.Scene();
  const sceneSolid = new THREE.Scene();
  const sceneInner = new THREE.Scene(); // the hidden block inside a ghosted solid
  let bg = backgroundColor(theme, background);
  let accent = colorSet(theme, palette, 'accent');
  let floor = floorColor(theme, palette);

  let units = UNITS.units;
  let forceSolid = false;
  let shapes = [];
  let arrow = null;
  let style = 'cubes';
  let blockStyle = Math.max(0, BLOCK_STYLES.indexOf(blocks)); // how each cube looks (shading.js)
  let solidMix = 0;
  let mixTween = null;
  let dirty = true;
  let overlayBusy = false;
  let started = false;
  const items = new Map();

  // The camera, as its orientation (q: any way at all, even upside-down),
  // zoom (pixels per unit) and the point it looks at.
  const view = { q: VIEWS.start.clone(), zoom: 1, target: new THREE.Vector3() };
  let goal = null;        // where the current camera move ends
  let camTween = null;
  let fitZoom = 1;
  let fittedTo = '';      // the bounds the camera last fitted
  const zoomLimits = { min: 0, max: Infinity };
  let turned = false;     // the camera moved since the last frame

  // ---------- Layout ----------

  let layout = {};
  function measure() {
    const W = innerWidth;
    const H = innerHeight;
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const u = Math.min(W / 1920, H / 1080);
    layout = { W, H, dpr, u, sw: r.width, sh: r.height, cx: r.left + r.width / 2, cy: r.top + r.height * FIT.centerY };
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H);
    camera.left = -W / 2;
    camera.right = W / 2;
    camera.top = H / 2;
    camera.bottom = -H / 2;
    // Put the point the camera looks at in the middle of the stage, at any zoom
    camera.setViewOffset(W, H, W / 2 - layout.cx, H / 2 - layout.cy, W, H);
    camera.updateProjectionMatrix();
    for (const item of items.values()) styleItem(item);
    dirty = true;
  }

  function styleItem(item) {
    const scale = Math.max(layout.u, 0.6) * layout.dpr;
    item.cubes.uniforms.uEdgePx.value = (theme === 'dark' ? 0.85 : 1.1) * scale;
    item.cubes.uniforms.uEdgeAlpha.value = theme === 'dark' ? 0.78 : 1;
    for (const solid of [item.solid, item.inner, ...item.walls]) {
      solid.uniforms.uEdgePx.value = (theme === 'dark' ? 1.1 : 1.4) * scale;
      solid.uniforms.uLinePx.value = Math.max(1, layout.dpr * Math.max(layout.u, 0.7));
      solid.uniforms.uMinPx.value = GRID_MIN_PX * layout.dpr;
    }
  }

  // ---------- Camera ----------

  function applyView() {
    camera.quaternion.copy(view.q);
    camera.up.copy(Y).applyQuaternion(view.q);
    camera.position.copy(Z).applyQuaternion(view.q).multiplyScalar(RADIUS).add(view.target);
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    turned = true;
    dirty = true;
  }

  // Zoom by hand from far out to well past the columns on each side (the 3D
  // picture runs behind them). It used to stop at the edge of the stage.
  function setZoomLimits() {
    zoomLimits.min = Math.min(fitZoom * ZOOM.min, view.zoom);
    zoomLimits.max = Math.max(fitZoom * ZOOM.max, view.zoom);
  }
  // The wheel's zoom eases toward where the wheel has sent it, so steps from
  // a mouse wheel glide; a pinch follows the fingers exactly
  let zoomGoal = null;
  function easeZoom(dt) {
    if (zoomGoal === null) return;
    const k = reducedMotion() ? 1 : 1 - Math.exp(-dt / 60);
    const next = Math.exp(Math.log(view.zoom) + (Math.log(zoomGoal) - Math.log(view.zoom)) * k);
    if (Math.abs(next / zoomGoal - 1) < 0.002) {
      view.zoom = zoomGoal;
      zoomGoal = null;
    } else {
      view.zoom = next;
    }
    applyView();
  }

  // Eases the camera to next ({ q, zoom, target }; any left out stay).
  // ms: how long the move takes. A re-fit after a shape change passes the
  // shape's own duration, so the box and the camera move in step.
  function moveCamera(next, animate = true, ms = DURATION.camera) {
    zoomGoal = null;
    camTween?.cancel();
    camTween = null;
    turner.stop();
    const from = { q: view.q.clone(), zoom: view.zoom, target: view.target.clone() };
    goal = { q: (next.q ?? from.q).clone(), zoom: next.zoom ?? from.zoom, target: (next.target ?? from.target).clone() };
    const to = goal;
    const handle = tween(animate ? ms : 0, (t) => {
      view.q.slerpQuaternions(from.q, to.q, t); // the short way round
      // The view's width changes evenly, just as a box's sides do, so a side
      // label rides smoothly to its new place and never overshoots and comes back
      view.zoom = 1 / lerp(1 / from.zoom, 1 / to.zoom, t);
      view.target.lerpVectors(from.target, to.target, t);
      applyView();
    }, {
      onDone: () => {
        if (camTween && camTween !== handle) return;
        camTween = null;
        goal = null;
        setZoomLimits();
      },
    });
    camTween = handle.done ? null : handle;
  }

  // The teacher turns or zooms by hand: any eased move stops where it is
  function takeOver() {
    if (camTween) {
      camTween.cancel();
      camTween = null;
      goal = null;
    }
    setZoomLimits();
  }
  const turnQ = new THREE.Quaternion();
  const upNow = new THREE.Vector3();
  let spinSign = 1;
  let grab = null; // the chisel claims a press that lands on a cube
  const turner = createTurnControls(dragArea, {
    grab: (event) => grab?.(event) ?? false,
    onStart() {
      takeOver();
      // Upside-down, a sideways drag spins the other way, so the side nearest
      // the class still follows the pointer. Set once per drag, so it never
      // flips halfway through.
      spinSign = upNow.copy(Y).applyQuaternion(view.q).y < -1e-3 ? -1 : 1;
    },
    // Turning the box one way is turning the camera the other way around it,
    // just like ← → (about the box's own up) and ↑ ↓ (about the screen's across)
    onTurn(spin, tip) {
      if (spin) view.q.premultiply(turnQ.setFromAxisAngle(Y, -spinSign * spin));
      if (tip) view.q.multiply(turnQ.setFromAxisAngle(X, -tip));
      view.q.normalize();
      applyView();
    },
    onZoom(factor, smooth = false) {
      const clampZoom = (z) => Math.min(zoomLimits.max, Math.max(zoomLimits.min, z));
      if (smooth) {
        zoomGoal = clampZoom((zoomGoal ?? view.zoom) * factor);
        return;
      }
      zoomGoal = null;
      view.zoom = clampZoom(view.zoom * factor);
      applyView();
    },
  });

  // Where the camera is headed, or where it is.
  function aim() {
    return camTween && goal ? goal : view;
  }

  function goalBounds() {
    const live = [...items.values()].filter((i) => !i.removing);
    if (!live.length) return null;
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const { goal: g, sepGoal, sepAxisGoal } of live) {
      const size = spread(g.size, sepGoal, sepAxisGoal);
      min.min(new THREE.Vector3(g.at[0], g.at[1], g.at[2]));
      max.max(new THREE.Vector3(g.at[0] + size[0], g.at[1] + size[2], g.at[2] + size[1]));
    }
    return { min, max };
  }

  // Pixels per unit that make the shape fill its share of the stage in this view.
  function zoomToFit(b, q) {
    const right = X.clone().applyQuaternion(q);
    const up = Y.clone().applyQuaternion(q);
    const xs = [];
    const ys = [];
    const p = new THREE.Vector3();
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      p.set(x, y, z);
      xs.push(p.dot(right));
      ys.push(p.dot(up));
    }
    const width = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
    const height = Math.max(1e-6, Math.max(...ys) - Math.min(...ys));
    return Math.min((FIT.width * layout.sw) / width, (FIT.height * layout.sh) / height);
  }

  function refit(animate, q = aim().q, ms = DURATION.camera) {
    const b = goalBounds();
    if (!b) return;
    fittedTo = `${b.min.toArray()} ${b.max.toArray()}`;
    fitZoom = zoomToFit(b, q);
    const target = b.min.clone().add(b.max).multiplyScalar(0.5);
    moveCamera({ q, zoom: fitZoom, target }, animate, ms);
  }

  function setView(name) {
    const v = VIEWS[name];
    if (v) refit(true, v);
  }

  // ← →: the box spins about its own up direction
  function turn(degrees) {
    const from = aim();
    const q = new THREE.Quaternion().setFromAxisAngle(Y, degrees * DEG).multiply(from.q);
    moveCamera({ q, zoom: from.zoom, target: from.target });
  }

  // ↑ ↓: the box tips toward or away from the class, with no limit, so it
  // can go all the way over
  function tilt(degrees) {
    const from = aim();
    const q = from.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, -degrees * DEG));
    moveCamera({ q, zoom: from.zoom, target: from.target });
  }

  // Level: the box stands upright again, seen from the same side
  function level() {
    const q = aim().q;
    const toward = Z.clone().applyQuaternion(q).toArray();
    const up = Y.clone().applyQuaternion(q).toArray();
    const { theta, phi } = levelView(toward, up);
    refit(true, orient(theta, phi));
  }

  // Which way is up on screen, for the Level button: { angle, level, up }
  const upCam = new THREE.Vector3();
  const qInv = new THREE.Quaternion();
  function orientation() {
    upCam.copy(Y).applyQuaternion(qInv.copy(view.q).invert());
    return { ...upOnScreen(upCam.toArray()), up: upCam.toArray() };
  }
  // ---------- Hidden cubes, from wherever the viewer is ----------
  // Which way the viewer looks from along x, y and z: 1, −1, or 0 when that
  // axis is (nearly) face-on. Cubes whose neighbors cover every side the
  // viewer could see are hidden; as the box turns, the set eases to match.
  const FACE_ON = 0.1; // closer to face-on than this (about 6°), that side can't be seen
  let viewSigns = [1, 1, 1];
  // Locked: the hidden cubes stay the ones hidden when it was locked, so the
  // box can turn to show them from another side
  let hiddenLocked = false;
  function lockHidden(on) {
    hiddenLocked = on;
    if (!on) updateViewSigns();
  }
  let onHidden = () => {};
  const towardNow = new THREE.Vector3();
  function tellHidden() { onHidden(); }
  function updateViewSigns() {
    if (hiddenLocked) return;
    towardNow.set(0, 0, 1).applyQuaternion(view.q);
    const next = towardNow.toArray().map((c) => (Math.abs(c) < FACE_ON ? 0 : Math.sign(c)));
    if (same(next, viewSigns)) return;
    viewSigns = next;
    for (const item of items.values()) {
      item.cubes.view = [...next];
      item.cubes.findHidden(true);
      easeInner(item, true);
    }
    dirty = true;
    tellHidden();
  }
  // The solid's hidden block: the box less one layer on each side the viewer
  // sees. Kept as insets (0 or 1 per side), eased when the view changes.
  function innerInsets() {
    return { lo: viewSigns.map((v) => (v < 0 ? 1 : 0)), hi: viewSigns.map((v) => (v > 0 ? 1 : 0)) };
  }
  function easeInner(item, animate) {
    const to = innerInsets();
    const from = { lo: [...item.inset.lo], hi: [...item.inset.hi] };
    item.insetTween?.cancel();
    item.insetTween = tween(animate ? DURATION.small3d : 0, (t) => {
      for (let a = 0; a < 3; a++) {
        item.inset.lo[a] = lerp(from.lo[a], to.lo[a], t);
        item.inset.hi[a] = lerp(from.hi[a], to.hi[a], t);
      }
      dirty = true;
    });
  }
  // How many cubes the box holds, and how many of them the viewer can't see
  function hiddenCounts(id = 'main') {
    const item = items.get(id);
    if (!item) return { present: 0, hidden: 0 };
    const [l, w, h] = item.goal.size;
    if (style === 'cubes' && item.goal.size.every((v) => v <= CUBE_LIMIT)) return item.cubes.counts();
    const sides = [l, h, w];
    return { present: l * w * h, hidden: sides.reduce((p, n, a) => p * Math.max(0, n - Math.abs(viewSigns[a])), 1) };
  }

  // ---------- Picking cubes (Build's chisel) ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  // The cube under the page point (x, y), as [i, j, k], or null
  function pickCube(x, y, id = 'main') {
    const item = items.get(id);
    if (!item || style !== 'cubes' || item.removing) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const { origin, direction } = raycaster.ray;
    const dir = WORLD[item.sepAxis];
    const layerDir = [dir === 0 ? 1 : 0, dir === 1 ? 1 : 0, dir === 2 ? 1 : 0];
    return item.cubes.pick(origin.toArray(), direction.toArray(), item.shown.at, item.sep, layerDir);
  }
  // Light up these cubes (slots) in the accent color, and let the rest go back
  let marked = [];
  function mark(slots, id = 'main') {
    const item = items.get(id);
    if (!item) return;
    const next = new Set(slots);
    const off = marked.filter((s) => !next.has(s));
    const on = slots.filter((s) => !marked.includes(s));
    item.cubes.accentSlots(off, 0, DURATION.small3d * 0.6);
    item.cubes.accentSlots(on, 1, 90);
    marked = [...slots];
    dirty = true;
  }

  let onOrient = () => {};
  let lastOrient = '';
  function reportOrientation() {
    const o = orientation();
    const key = `${o.up.map((v) => v.toFixed(3)).join(' ')} ${o.level}`;
    if (key === lastOrient) return;
    lastOrient = key;
    onOrient(o);
  }

  // ---------- Shapes ----------

  function makeItem(id) {
    const cubes = new CubeBox({ colors: colorSet(theme, palette, 'normal'), accent, bg });
    cubes.view = [...viewSigns];
    const solid = new SolidBox({ colors: colorSet(theme, palette, 'normal'), accent });
    const inner = new SolidBox({ colors: accent, accent });
    // The inside walls of up to two cut-out notches
    const walls = [0, 1].map(() => new SolidBox({ colors: colorSet(theme, palette, 'normal'), accent, wall: true }));
    sceneCubes.add(cubes.mesh);
    sceneSolid.add(solid.mesh, ...walls.map((w) => w.mesh));
    sceneInner.add(inner.mesh);

    // The glows only show in the dark version (CSS hides them in the light one)
    const glow = document.createElement('div');
    glow.className = 'glow';
    const floorGlow = document.createElement('div');
    floorGlow.className = 'glow floor';
    if (floor) floorGlow.style.setProperty('--c', floor);
    glowLayer.append(floorGlow, glow);

    const group = svg('g', { class: 'item' });
    const dims = ['len', 'wid', 'hgt'].map((kind) => {
      const line = svg('polyline', { class: 'dim-line' });
      const t1 = svg('polyline', { class: 'dim-line' });
      const t2 = svg('polyline', { class: 'dim-line' });
      const num = svg('tspan', { class: 'n' });
      const unit = svg('tspan');
      const text = svg('text', { class: 'dim-text', 'text-anchor': 'middle' }, num, unit);
      const g = svg('g', { class: `dim ${kind}` }, line, t1, t2, text);
      group.append(g);
      // shown: the edge it sits on (two signs); want: the edge it's heading
      // for; f: how far faded in; out: which side of its line the number sits
      return { g, line, t1, t2, text, num, unit, shown: null, want: null, f: 1, out: 1, w: 0, wKey: '' };
    });
    const tagRect = svg('rect');
    const tagText = svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    const tag = svg('g', { class: 'box-tag' }, tagRect, tagText);
    group.append(tag);
    overlay.prepend(group);

    const item = {
      id, cubes, solid, inner, walls, glow, floor: floorGlow, group, dims, tag, tagRect, tagText,
      colors: null, labels: null, tagName: null,
      holes: [], holesKey: '', cut: false,          // cut-out notches in this box; or this box is a cut-out
      sep: 0, sepGoal: 0, sepTween: null,          // Separate layers
      sepAxis: 2, sepAxisGoal: 2,                  // ...along this side (layerAxis)
      band: { axis: 2, old: 2, mix: 1, tween: null }, // layer colors run this way (fading from old)
      ghost: 0, ghostGoal: 0, ghostTween: null,    // Hidden cubes
      inset: innerInsets(), insetTween: null,      // ...the solid's hidden block, by the view
      build: null, clip: null, solidAccent: 0,     // a running build
      goal: { at: [0, 0, 0], size: [0, 0, 0] },
      shown: { at: [0, 0, 0], size: [0, 0, 0] },
      fade: 0, fadeTween: null, shownTween: null, removing: false,
      vis: [1, 1, 1], // which face of each pair the viewer sees, for the side labels
    };
    styleItem(item);
    blockItem(item);
    return item;
  }

  function setColors(item, name, force = false) {
    if (item.colors === name && !force) return;
    item.colors = name;
    const set = colorSet(theme, palette, name);
    const bands = bandMode(palette, name);
    for (const box of [item.cubes, item.solid, ...item.walls]) {
      box.uniforms.uColors.value = set;
      box.uniforms.uAccent.value = accent;
      box.uniforms.uBands.value = bands;
      // Mixed snap cubes and natural wood on the main box only: Composite's
      // other boxes keep their own colors
      box.uniforms.uNatural.value = name === 'normal' ? 1 : 0;
    }
    item.inner.uniforms.uColors.value = accent;
    item.inner.uniforms.uAccent.value = accent;
    item.inner.uniforms.uNatural.value = 0;
    item.cubes.uniforms.uBg.value = bg;
    const glowColor = resolveSet(theme, palette, name).glow;
    if (glowColor) item.glow.style.setProperty('--c', glowColor);
    if (floor) item.floor.style.setProperty('--c', floor);
  }

  // A new light or dark version, or a new box color: every box repaints at once
  function recolor() {
    bg = backgroundColor(theme, background);
    accent = colorSet(theme, palette, 'accent');
    floor = floorColor(theme, palette);
    for (const item of items.values()) {
      setColors(item, item.colors ?? 'normal', true);
      styleItem(item);
    }
    dirty = true;
    overlayBusy = true;
  }
  function setTheme(next) {
    if (next === theme) return;
    theme = next;
    recolor();
  }
  function setPalette(next) {
    if (next === palette) return;
    palette = next;
    recolor();
  }
  function setBackground(next) {
    if (next === background) return;
    background = next;
    recolor();
  }
  // Snap cubes, pixel, wood... (BLOCK_STYLES)
  function blockItem(item) {
    item.cubes.setBlock(blockStyle);
    for (const box of [item.solid, item.inner, ...item.walls]) box.uniforms.uBlock.value = blockStyle;
  }
  function setBlocks(name) {
    const next = Math.max(0, BLOCK_STYLES.indexOf(name));
    if (next === blockStyle) return;
    blockStyle = next;
    for (const item of items.values()) blockItem(item);
    dirty = true;
  }

  function setFade(item, to, animate, onDone) {
    item.fadeTween?.cancel();
    const from = item.fade;
    item.fadeTween = tween(animate ? DURATION.small3d : 0, (t) => {
      item.fade = lerp(from, to, t);
      dirty = true;
    }, { onDone });
  }

  function labelText(item) {
    item.dims.forEach((d, i) => {
      const value = item.labels?.[i];
      if (value == null) return;
      d.text.classList.toggle('is-q', value === '?');
      if (value === '?') {
        d.num.textContent = '?';
        d.unit.textContent = '';
      } else {
        const [, ...rest] = sideLabel(value, units).split(' ');
        d.num.textContent = formatNumber(value);
        d.unit.textContent = ` ${rest.join(' ')}`;
      }
    });
    item.tagText.textContent = item.tagName ?? '';
    item.tag.dataset.tag = item.tagName ?? '';
    item.tag.classList.toggle('cut', item.cut);
  }

  function removeItem(item, animate) {
    if (item.removing) return;
    item.removing = true;
    cancelBuild(item);
    item.cubes.setSize([0, 0, 0], animate && solidMix < 1);
    setFade(item, 0, animate, () => {
      if (!item.removing) return;
      items.delete(item.id);
      sceneCubes.remove(item.cubes.mesh);
      sceneSolid.remove(item.solid.mesh, ...item.walls.map((w) => w.mesh));
      sceneInner.remove(item.inner.mesh);
      item.cubes.dispose();
      item.solid.dispose();
      item.inner.dispose();
      for (const wall of item.walls) wall.dispose();
      item.glow.remove();
      item.floor.remove();
      item.group.remove();
      dirty = true;
    });
  }

  // Eases item[key] to `to` (Separate layers, Hidden cubes).
  function easeValue(item, key, to, animate, onDone) {
    item[`${key}Tween`]?.cancel();
    const from = item[key];
    item[`${key}Tween`] = tween(animate ? DURATION.layers : 0, (t) => {
      item[key] = lerp(from, to, t);
      dirty = true;
    }, { onDone });
  }

  // Layers along another side: separated layers close up, then open the new
  // way, and layer colors fade from the old way to the new.
  function setLayerAxis(item, axis, sep, animate) {
    item.sepAxisGoal = axis;
    const band = item.band;
    if (band.axis !== axis) {
      band.tween?.cancel();
      band.old = band.axis;
      band.axis = axis;
      band.mix = 0;
      band.tween = tween(animate ? DURATION.layers : 0, (t) => { band.mix = t; dirty = true; });
    }
    if (item.sepAxis === axis || item.sep < 1e-4 || !animate) {
      item.sepAxis = axis;
      easeValue(item, 'sep', sep, animate);
      return;
    }
    easeValue(item, 'sep', 0, true, () => {
      item.sepAxis = axis;
      easeValue(item, 'sep', item.sepGoal, true);
    });
  }

  // The cube slots inside notches
  function holeSlots(holes) {
    const out = [];
    for (const { at, size } of holes) {
      for (let k = at[1]; k < at[1] + size[2]; k++) for (let j = at[2]; j < at[2] + size[1]; j++) for (let i = at[0]; i < at[0] + size[0]; i++) {
        if (i < CUBE_LIMIT && j < CUBE_LIMIT && k < CUBE_LIMIT) out.push(cubeSlot(i, j, k));
      }
    }
    return out;
  }

  function setShapes(list, options = {}) {
    if (!list.length && !started) return;
    const animate = (options.animate ?? true) && started;
    shapes = list;
    arrow = options.arrow ?? null;
    const tooBig = list.some((s) => s.size.some((v) => v > CUBE_LIMIT));
    const chiseled = list.some((s) => s.removed?.length);
    const nextStyle = tooBig || (forceSolid && !chiseled) ? 'solid' : 'cubes';
    const ids = new Set(list.map((s) => s.id ?? 'main'));
    let fitMs = DURATION.small3d; // the camera follows the slowest shape change
    for (const item of items.values()) if (!ids.has(item.id)) removeItem(item, animate);

    for (const shape of list) {
      const id = shape.id ?? 'main';
      let item = items.get(id);
      const isNew = !item || item.removing;
      if (!item) {
        item = makeItem(id);
        items.set(id, item);
        item.shown = { at: [...shape.at], size: [...shape.size] };
      }
      item.removing = false;
      setColors(item, shape.colors ?? 'normal');
      item.labels = shape.labels ?? null;
      item.tagName = shape.tag ?? null;
      // A cut-out shows as a see-through ghost of the piece taken away
      item.cut = Boolean(shape.cut);
      item.cubes.noHidden = item.cut;
      labelText(item);

      if (!same(item.goal.at, shape.at)) fitMs = Math.max(fitMs, DURATION.split);
      // A new size or drawing style ends a running build first
      const moved = !same(item.goal.at, shape.at);
      const resized = !same(item.goal.size, shape.size);
      if (item.build && (moved || resized || nextStyle !== style)) cancelBuild(item);

      // Size and place: the solid, labels and glow ease to the new box
      if (moved || resized) {
        item.goal = { at: [...shape.at], size: [...shape.size] };
        item.shownTween?.cancel();
        const from = { at: [...item.shown.at], size: [...item.shown.size] };
        const to = item.goal;
        // A box that moves is Composite's B (Split, Join or a new Attach side)
        item.shownTween = tween(animate ? (moved ? DURATION.split : DURATION.small3d) : 0, (t) => {
          for (let i = 0; i < 3; i++) {
            item.shown.at[i] = lerp(from.at[i], to.at[i], t);
            item.shown.size[i] = lerp(from.size[i], to.size[i], t);
          }
          dirty = true;
        });
      }
      // Notches cut out of this box: [{ at, size }] from its corner; and
      // single cubes taken out (chisel)
      const holes = shape.holes ?? [];
      const removed = shape.removed ?? [];
      const holesKey = JSON.stringify(holes) + removed.join(',');
      const holesChanged = holesKey !== item.holesKey;
      if (holesChanged) {
        item.holes = holes.map(({ at, size }) => ({ lo: [at[0], at[1], at[2]], hi: [at[0] + size[0], at[1] + size[2], at[2] + size[1]] }));
        item.holesKey = holesKey;
      }
      // Cubes only exist up to the cube limit. While hidden they jump; while showing they scale.
      if (!item.build && shape.size.every((v) => v <= CUBE_LIMIT)) {
        item.cubes.size = [...shape.size];
        if (holesChanged) {
          item.cubes.setRemoved([...holeSlots(holes), ...removed], animate && solidMix < 1 && options.instant !== true);
          tellHidden();
        }
        else item.cubes.setSize(shape.size, animate && solidMix < 1);
      }
      if (isNew) setFade(item, 1, animate);

      const axis = shape.layerAxis ?? 2;
      const sep = shape.size[axis] <= LAYERS_MAX ? (shape.sep ?? 0) : 0;
      if (sep !== item.sepGoal || axis !== item.sepAxisGoal) {
        const turning = axis !== item.sepAxisGoal && item.sep > 1e-4;
        fitMs = Math.max(fitMs, DURATION.layers * (turning ? 2 : 1));
        item.sepGoal = sep;
        setLayerAxis(item, axis, sep, animate);
      }
      const ghost = shape.ghost ? 1 : 0;
      if (ghost !== item.ghostGoal) {
        item.ghostGoal = ghost;
        easeValue(item, 'ghost', ghost, animate);
      }
    }

    if (nextStyle !== style) {
      style = nextStyle;
      solidTag?.classList.toggle('is-on', style === 'solid');
      overlay.dataset.draw = style; // Settings "On solids" shows the numbers from here
      mixTween?.cancel();
      const from = solidMix;
      const to = style === 'solid' ? 1 : 0;
      mixTween = tween(animate ? DURATION.crossfade : 0, (t) => {
        solidMix = lerp(from, to, t);
        dirty = true;
      });
    }

    if (!started) {
      started = true;
      refit(false, VIEWS.start);
    } else {
      // Only a new outline moves the camera, so a teacher's zoom survives a toggle
      const b = goalBounds();
      if (b && `${b.min.toArray()} ${b.max.toArray()}` !== fittedTo) refit(animate, aim().q, fitMs);
    }
    dirty = true;
  }

  // ---------- Build ----------

  // Runs the build animation for one shape (section 3.3 of the spec), at a
  // speed multiplier (2 is twice as slow). onEvent gets, in order:
  //   { type: 'land', count }   cubes landed in the base
  //   { type: 'base' }          the base layer is finished
  //   { type: 'rise', ms }      the solid starts rising (it takes ms)
  //   { type: 'layer', k }      layer k landed (or the solid's top passed it)
  //   { type: 'done' }, or { type: 'cancel' } if it ends early
  // wait (seconds at Normal speed) keeps the box empty that much longer after
  // it clears, so Composite's Box B can build after Box A.
  // axis is the side that counts the layers (see layerAxis): 2, the default,
  // builds the base and stacks layers up; 0 or 1 builds the left or back
  // face first, row by row from the floor, then adds layers across.
  // Returns { cancel() }; a new size, style or build also ends it.
  function build({ id = 'main', speed = 1, wait = 0, axis = 2, onEvent = () => {} } = {}) {
    const item = items.get(id);
    if (!item || item.removing) return null;
    cancelBuild(item);
    playback.resume(); // a new build always plays
    const [l, w, h] = item.goal.size;
    const kind = style;
    // The first layer's two sides (along a row, then the next row), and the count of layers
    const [a, b] = { 2: [0, 1], 0: [1, 2], 1: [0, 2] }[axis];
    const size = [l, w, h];
    const plan = buildTimeline([size[a], size[b], size[axis]], kind);
    // Cell p, q of layer m, as a cube slot
    const slotOf = (p, q, m) => {
      const c = [];
      c[a] = p;
      c[b] = q;
      c[axis] = m;
      return cubeSlot(c[0], c[1], c[2]);
    };
    const ms = (seconds) => seconds * 1000 * speed;
    const actions = [];
    const start = plan.lead + wait; // when the new box starts to appear
    const total = plan.total + wait;
    const at = (time, run) => actions.push({ time, run });
    item.cubes.uniforms.uDropDir.value.set(0, 1, 0);

    if (kind === 'cubes') {
      item.cubes.clear(ms(plan.lead));
      const baseCells = plan.base.flatMap((row) => row.cells);
      const layerSlots = (m) => baseCells.map(([p, q]) => slotOf(p, q, m));
      for (const row of plan.base) {
        at(start + row.start, () => item.cubes.dropSlots(row.cells.map(([p, q]) => slotOf(p, q, 0)), ms(plan.drop), BUILD.dropHeight));
        at(start + row.start + plan.drop, () => onEvent({ type: 'land', count: row.cells.length }));
      }
      at(start + plan.baseEnd, () => onEvent({ type: 'base' }));
      for (const layer of plan.layers) {
        at(start + layer.start, () => item.cubes.dropSlots(layerSlots(layer.k - 1), ms(plan.drop), BUILD.dropHeight));
        at(start + layer.land, () => {
          item.cubes.accentSlots(layerSlots(layer.k - 2), 0, DURATION.small3d); // the layer before goes back to normal
          onEvent({ type: 'layer', k: layer.k });
        });
      }
      // The top layer keeps its color for one more beat, like every layer
      // before it, then goes back to normal as the answer lights up: one layer
      // changes at a time, never two together
      at(total, () => item.cubes.accentLayer(null, 0, DURATION.small3d));
    } else {
      const riseAt = start + plan.base;
      at(start, () => { item.solidAccent = 1; });
      at(riseAt, () => onEvent({ type: 'base' }));
      if (plan.rise > 0) at(riseAt, () => onEvent({ type: 'rise', ms: ms(plan.rise) }));
    }
    at(total, () => onEvent({ type: 'done' }));
    actions.sort((a, b) => a.time - b.time);

    let next = 0;
    let nextLayer = 2;
    const run = { cancel: () => cancelBuild(item), onEvent };
    const step = (t) => {
      const now = t * total; // seconds into the build, at Normal speed
      while (next < actions.length && actions[next].time <= now + 1e-9) actions[next++].run();
      if (kind === 'solid') {
        const { lead, base, rise } = plan;
        const s = now - start; // seconds since the new box started
        const n = size[axis]; // how many layers
        const full = [l, h, w]; // world x, y, z
        const d = WORLD[axis];
        if (now < lead) {
          item.clip = { lo: [0, 0, 0], hi: [l, h * (1 - ease(now / lead)), w] }; // the old solid sinks away
        } else if (s < 0) {
          item.clip = { lo: [0, 0, 0], hi: [l, 0, w] }; // waiting its turn: nothing shows
        } else if (s < base) {
          const u = smooth(s / base);
          if (axis === 2) {
            item.clip = { lo: [0, 0, w * (1 - u)], hi: [l, Math.min(1, h), w] }; // the base slab sweeps from front to back
          } else {
            const hi = [...full];
            hi[d] = Math.min(1, n);
            hi[1] = h * u; // the first layer rises from the floor
            item.clip = { lo: [0, 0, 0], hi };
          }
        } else if (s < base + rise) {
          const top = 1 + (n - 1) * smooth((s - base) / rise);
          const hi = [...full];
          hi[d] = top;
          item.clip = { lo: [0, 0, 0], hi };
          while (nextLayer <= n && top >= nextLayer - 1e-6) onEvent({ type: 'layer', k: nextLayer++ });
        } else {
          while (nextLayer <= n) onEvent({ type: 'layer', k: nextLayer++ });
          item.clip = null;
          item.solidAccent = 1 - clamp01((s - base - rise) / BUILD.end);
        }
      }
      dirty = true;
    };
    return startRun(item, run, ms(total), step);
  }

  // Missing side's Reveal: the box grows from its first slice along axis
  // (0 length, 1 width, 2 height), one slice at a time as cubes, or smoothly as
  // a solid. Call it right after setShapes gives the box its full size; the
  // slices past the first clear away first. onEvent gets:
  //   { type: 'rise', ms }   the solid starts growing (it takes ms)
  //   { type: 'slice', k }   slice k is in place (k from 2), or the solid passed it
  //   { type: 'done' }, or { type: 'cancel' } if it ends early
  function grow({ id = 'main', axis, speed = 1, onEvent = () => {} } = {}) {
    const item = items.get(id);
    if (!item || item.removing) return null;
    const from = item.shown.size[axis]; // how far it reaches now (the slice, or the whole box)
    cancelBuild(item);
    playback.resume(); // a new reveal always plays
    const size = [...item.goal.size];
    const n = size[axis];
    const kind = style;
    const plan = growTimeline(n, kind);
    const ms = (seconds) => seconds * 1000 * speed;
    const actions = [];
    const at = (time, run) => actions.push({ time, run });
    // The labels and glow follow the growing box, not the finished one
    item.shownTween?.cancel();
    item.shown = { at: [...item.goal.at], size: [...size] };
    let reach = from;
    const setReach = (v) => {
      reach = v;
      item.shown.size[axis] = v;
    };
    setReach(from);

    if (kind === 'cubes') {
      const cubes = item.cubes;
      const dir = [[1, 0, 0], [0, 0, 1], [0, 1, 0]][axis]; // slices slide in along the arrow
      cubes.uniforms.uDropDir.value.set(...dir);
      cubes.clearSlices(axis, 1, size, ms(plan.lead));
      cubes.accentSlots(cubes.sliceSlots(axis, 0, size), 1, ms(plan.lead));
      let reachTween = null;
      for (const slice of plan.slices) {
        const n0 = slice.k - 1; // its index along the axis
        at(slice.start, () => {
          cubes.dropSlots(cubes.sliceSlots(axis, n0, size), ms(plan.drop), BUILD.dropHeight);
          reachTween?.cancel();
          const r0 = reach;
          reachTween = tween(ms(plan.drop), (t) => { setReach(lerp(r0, slice.k, t)); dirty = true; }, { play: true });
        });
        at(slice.land, () => {
          cubes.accentSlots(cubes.sliceSlots(axis, n0 - 1, size), 0, DURATION.small3d); // the one before goes back to normal
          onEvent({ type: 'slice', k: slice.k });
        });
      }
      // The last slice keeps its color for one more beat, then goes back to
      // normal on its own (never together with the slice before it)
      at(plan.total, () => cubes.accentLayer(null, 0, DURATION.small3d));
      // While the extra slices clear away, the outline shrinks back to the first
      const shrink = tween(ms(plan.lead), (t) => { if (!reachTween) setReach(lerp(from, 1, t)); dirty = true; }, { play: true });
      item.growCleanup = () => { shrink.cancel(); reachTween?.cancel(); };
    } else {
      item.solidAccent = 1;
      if (plan.rise > 0) at(plan.lead, () => onEvent({ type: 'rise', ms: ms(plan.rise) }));
    }
    at(plan.total, () => onEvent({ type: 'done' }));
    actions.sort((a, b) => a.time - b.time);

    let next = 0;
    let nextSlice = 2;
    const run = { cancel: () => cancelBuild(item), onEvent };
    const step = (t) => {
      const now = t * plan.total;
      while (next < actions.length && actions[next].time <= now + 1e-9) actions[next++].run();
      if (kind === 'solid') {
        const { lead, rise } = plan;
        let top;
        if (now < lead) {
          top = lerp(from, 1, ease(Math.min(1, now / BUILD.lead))); // back to the first slice, then a pause
        } else if (now < lead + rise) {
          top = 1 + (n - 1) * smooth((now - lead) / rise);
          while (nextSlice <= n && top >= nextSlice - 1e-6) onEvent({ type: 'slice', k: nextSlice++ });
        } else {
          top = n;
          while (nextSlice <= n) onEvent({ type: 'slice', k: nextSlice++ });
          item.solidAccent = 1 - clamp01((now - lead - rise) / BUILD.end);
        }
        const hi = [size[0], size[2], size[1]];
        hi[[0, 2, 1][axis]] = top;
        item.clip = { lo: [0, 0, 0], hi };
        setReach(top);
      }
      dirty = true;
    };
    return startRun(item, run, ms(plan.total), step);
  }

  // (With reduce motion on, the whole run happens at once, right here.)
  function startRun(item, run, duration, step) {
    item.build = run;
    run.tween = tween(duration, step, {
      easing: linear,
      play: true,
      onDone: () => {
        if (item.build === run) endRun(item);
      },
    });
    tellPlay();
    return run;
  }

  // ---------- Pause ----------

  // Pause holds every build and reveal still (the cubes mid-fall too); the
  // camera stays free, so the class can turn the box while it waits.
  let onPlay = () => {};
  let lastPlay = '';
  const running = () => [...items.values()].some((i) => i.build);
  function tellPlay() {
    if (!running() && playback.paused) playback.resume(); // nothing left to hold
    const state = { running: running(), paused: playback.paused };
    const key = `${state.running} ${state.paused}`;
    if (key === lastPlay) return;
    lastPlay = key;
    onPlay(state);
  }
  function pause(on = !playback.paused) {
    if (on && !running()) return;
    if (on) playback.pause();
    else playback.resume();
    dirty = true;
    tellPlay();
  }

  // A build or grow is over: the box is drawn whole again.
  function endRun(item) {
    item.build = null;
    queueMicrotask(tellPlay); // after the run's own 'done' or 'cancel' event
    item.clip = null;
    item.solidAccent = 0;
    item.growCleanup?.();
    item.growCleanup = null;
    if (!same(item.shown.size, item.goal.size) || !same(item.shown.at, item.goal.at)) {
      const from = { at: [...item.shown.at], size: [...item.shown.size] };
      const to = item.goal;
      item.shownTween?.cancel();
      item.shownTween = tween(DURATION.small3d, (t) => {
        for (let i = 0; i < 3; i++) {
          item.shown.at[i] = lerp(from.at[i], to.at[i], t);
          item.shown.size[i] = lerp(from.size[i], to.size[i], t);
        }
        dirty = true;
      });
    }
    dirty = true;
  }

  // Ends a build early: everything eases into its finished place.
  function cancelBuild(item) {
    const run = item.build;
    if (!run) return;
    playback.resume(); // whatever was paused finishes now
    const from = item.solidAccent;
    run.tween?.cancel();
    endRun(item);
    run.onEvent({ type: 'cancel' });
    item.cubes.settle();
    tween(DURATION.small3d, (t) => {
      if (item.build) return;
      item.solidAccent = from * (1 - t);
      dirty = true;
    });
    dirty = true;
  }

  function setForceSolid(on) {
    if (forceSolid === on) return;
    forceSolid = on;
    if (shapes.length) setShapes(shapes, { arrow });
  }

  function setUnits(next) {
    units = next;
    for (const item of items.values()) labelText(item);
    dirty = true;
  }

  // New side labels for one box, without moving it (Missing side's count).
  function setLabels(id, labels) {
    const item = items.get(id);
    if (!item) return;
    item.labels = labels;
    labelText(item);
    overlayBusy = true;
  }

  // Where a box sits on screen now: { x, y, width, height } in page pixels.
  function screenBox(id = 'main') {
    const item = items.get(id);
    if (!item) return null;
    const { at } = item.shown;
    const size = spread(item.shown.size, item.sep, item.sepAxis);
    const pts = corners(at, size);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  }

  // ---------- Drawing ----------

  function draw() {
    const live = [...items.values()];
    const top = Math.max(1, ...live.map((i) => i.shown.at[1] + i.shown.size[2]));
    for (const item of live) {
      const { at, size } = item.shown;
      const [l, w, h] = size.map((v) => Math.max(v, 1e-3));
      const layered = item.sep > 1e-4 || item.sepGoal > 0;
      const n = [l, w, h][item.sepAxis]; // how many layers
      const dir = WORLD[item.sepAxis];
      // Layer colors: up the whole stage for the base (Composite's boxes share
      // them), or across this box for the side or the front
      const bandTop = (axis) => (axis === 2 ? top : [l, w, h][axis]);
      for (const box of [item.cubes, item.solid, item.inner, ...item.walls]) {
        const bu = box.uniforms;
        setDir(bu.uBandDir.value, item.band.axis);
        setDir(bu.uBandDirOld.value, item.band.old);
        bu.uBandTop.value.set(bandTop(item.band.axis), bandTop(item.band.old));
        bu.uBandMix.value = item.band.mix;
      }
      const cu = item.cubes.uniforms;
      cu.uOffset.value.set(at[0], at[1], at[2]);
      cu.uTop.value = top;
      cu.uSep.value = item.sep;
      setDir(cu.uLayerDir.value, item.sepAxis);
      cu.uGhost.value = item.ghost;
      const clip = item.clip ?? { lo: [0, 0, 0], hi: [l, h, w] };
      item.solid.uniforms.uOffset.value.set(at[0], at[1], at[2]);
      item.solid.uniforms.uTop.value = top;
      item.solid.uniforms.uAccentMix.value = item.solidAccent;
      item.solid.uniforms.uGhost.value = item.ghost;
      item.solid.setShape(clip.lo, clip.hi, layered ? Math.ceil(n) : 0, item.sep, dir);
      // The hidden block: everything but the top layer, front row and right column
      item.inner.uniforms.uOffset.value.set(at[0], at[1], at[2]);
      item.inner.uniforms.uTop.value = top;
      if (item.cut) item.inner.setShape([0, 0, 0], [0, 0, 0], 0, 0);
      else {
        const { lo, hi } = item.inset; // world x, y, z
        item.inner.setShape(lo, [l - hi[0], h - hi[1], w - hi[2]], layered ? Math.ceil(n) : 0, item.sep, dir);
      }
      // Cut-out notches: the box skips them and their walls show inside it
      item.solid.setHoles(item.holes);
      item.walls.forEach((wall, i) => {
        const hole = item.holes[i];
        wall.mesh.visible = Boolean(hole) && !layered;
        if (!hole) return;
        wall.uniforms.uOffset.value.set(at[0], at[1], at[2]);
        wall.uniforms.uTop.value = top;
        wall.uniforms.uHostSize.value.set(l, h, w);
        wall.uniforms.uAccentMix.value = item.solidAccent;
        wall.setShape(hole.lo, hole.hi, 0, 0);
      });
    }

    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    const m = solidMix;
    const ghosting = live.some((i) => i.ghost > 0.001);
    if (ghosting) {
      // Hidden cubes: the hidden part solid, then the rest as see-through ghosts.
      // (No crossfade here: the style that is mostly showing is drawn.)
      if (m >= 0.5) drawGhostSolids(live);
      else drawGhostCubes(live);
      return;
    }
    for (const item of live) item.solid.mesh.visible = true;
    if (m > 0.001) {
      for (const item of live) solidPass(item, 'normal', m * item.fade);
      renderer.render(sceneSolid, camera);
    }
    if (m < 0.999) {
      if (m > 0.001) {
        // Crossfade: each layer adds its own share, so the box stays solid throughout
        renderer.clearDepth();
        for (const item of live) item.cubes.setPass('depth');
        renderer.render(sceneCubes, camera);
        for (const item of live) item.cubes.setPass('add', 1 - m);
        renderer.render(sceneCubes, camera);
      } else {
        // Many cube faces lie behind one another on screen, a dozen or more
        // where the view runs through a big box. So the nearest faces go down
        // first, depth only, and then each pixel's color is worked out just
        // once. (Zoomed in at Retina size, the app fell to 20 frames a second
        // without this.)
        for (const item of live) item.cubes.setPass('depth');
        renderer.render(sceneCubes, camera);
        for (const item of live) item.cubes.setPass('normal');
        renderer.render(sceneCubes, camera);
      }
    }
  }

  // A box's solid and its notch walls draw together
  function solidPass(item, pass, alpha) {
    item.solid.setPass(pass, alpha);
    for (const wall of item.walls) wall.setPass(pass, alpha);
  }

  function drawGhostCubes(live) {
    // Depth first for the hidden cubes too (see draw)
    for (const pass of ['solid-depth', 'solid', 'ghost-depth', 'ghost']) {
      for (const item of live) item.cubes.setPass(pass);
      renderer.render(sceneCubes, camera);
    }
  }

  function drawGhostSolids(live) {
    const ghosts = live.filter((i) => i.ghost > 0.001);
    const walls = new Map(live.map((item) => [item, item.walls.map((w) => w.mesh.visible)]));
    for (const item of live) {
      item.inner.mesh.visible = item.ghost > 0.001;
      item.inner.setPass('normal');
      item.solid.mesh.visible = item.ghost <= 0.001;
      solidPass(item, 'normal', item.fade);
    }
    renderer.render(sceneInner, camera);
    renderer.render(sceneSolid, camera);
    for (const item of live) {
      item.solid.mesh.visible = ghosts.includes(item);
      for (const wall of item.walls) wall.mesh.visible = false;
    }
    for (const pass of ['ghost-depth', 'ghost']) {
      for (const item of ghosts) item.solid.setPass(pass, item.fade);
      renderer.render(sceneSolid, camera);
    }
    for (const item of live) {
      item.solid.mesh.visible = true;
      item.walls.forEach((w, i) => { w.mesh.visible = walls.get(item)[i]; });
    }
  }

  // ---------- Overlay: glow, side labels, A/B tags, the "?" arrow ----------

  const p3 = new THREE.Vector3();
  function toScreen(x, y, z) {
    p3.set(x, y, z).project(camera);
    return [((p3.x + 1) / 2) * layout.W, ((1 - p3.y) / 2) * layout.H];
  }

  function corners(at, size) {
    const out = [];
    for (const x of [0, size[0]]) for (const y of [0, size[2]]) for (const z of [0, size[1]]) {
      out.push(toScreen(at[0] + x, at[1] + y, at[2] + z));
    }
    return out;
  }

  const fmt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

  // The outline a box makes on screen: the convex hull of its corners, in order.
  function hull(points) {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
      const out = [];
      for (const p of list) {
        while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
        out.push(p);
      }
      out.pop();
      return out;
    };
    return [...half(pts), ...half(pts.reverse())];
  }

  // Is p inside a convex outline (from hull)?
  function inside(p, poly) {
    if (poly.length < 3) return false;
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(c) < 1e-9) continue;
      if (sign === 0) sign = Math.sign(c);
      else if (Math.sign(c) !== sign) return false;
    }
    return true;
  }

  // A side label's width on screen, measured again only when its text or the
  // window size changes (and once the font has loaded)
  let fontGen = 0;
  document.fonts?.ready.then(() => { fontGen++; dirty = true; });
  function textWidth(d) {
    const key = `${d.text.textContent}|${layout.u}|${fontGen}`;
    if (d.wKey !== key) {
      const w = d.text.getComputedTextLength();
      if (w > 0) {
        d.w = w;
        d.wKey = key;
      }
    }
    return d.w;
  }

  let lastOverlay = 0;
  function drawOverlay(now) {
    camera.updateMatrixWorld();
    const dt = lastOverlay ? Math.min(100, now - lastOverlay) : 16;
    lastOverlay = now;
    const glide = reducedMotion() ? 1 : 1 - Math.exp(-dt / 70);
    const { u } = layout;
    const toward = Z.clone().applyQuaternion(camera.quaternion).toArray();
    // The floor glow belongs under an upright box; it fades as the box tips over
    upCam.copy(Y).applyQuaternion(qInv.copy(camera.quaternion).invert());
    const upright = smooth(clamp01((upCam.y + 0.1) / 0.6));
    let busy = false;
    const placed = []; // where each box sits on screen, for the A and B tags

    for (const item of items.values()) {
      const { at } = item.shown;
      const size = spread(item.shown.size, item.sep, item.sepAxis);
      const pts = corners(at, size);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const center = toScreen(at[0] + size[0] / 2, at[1] + size[2] / 2, at[2] + size[1] / 2);

      // Glow behind the box and on the floor under it
      if (floor) {
        // A thin rod seen on a diagonal fills little of its bounding box, so
        // its glow shrinks to match the area the shape really covers.
        const [l, w, h] = size;
        const area = (l * w * Math.abs(toward[1]) + l * h * Math.abs(toward[2]) + w * h * Math.abs(toward[0])) * camera.zoom ** 2;
        const boxArea = Math.max(1, (maxX - minX) * (maxY - minY));
        const fill = Math.min(1, Math.max(0.2, Math.sqrt(area / boxArea / 0.7)));
        const gw = (maxX - minX) * 1.55 * fill;
        const gh = (maxY - minY) * 1.45 * fill;
        item.glow.style.transform = `translate(${center[0] - 50}px, ${center[1] - 50}px) scale(${gw / 100}, ${gh / 100})`;
        // A cut-out is empty space: no glow of its own
        const lit = item.cut ? 0 : item.fade;
        item.glow.style.opacity = String(0.42 * lit);
        const base = toScreen(at[0] + size[0] / 2, at[1], at[2] + size[1] / 2);
        const fw = (maxX - minX) * 1.3 * fill;
        const fh = fw * 0.26;
        item.floor.style.transform = `translate(${base[0] - 50}px, ${base[1] + 18 * u - 50}px) scale(${fw / 100}, ${fh / 100})`;
        item.floor.style.opacity = String(0.5 * lit * upright);
      }

      // Side labels go on edges of the outline, never across the box. Of the
      // two outline edges along each side, a length or width label takes the
      // one lower on screen and the height label the one further left, so
      // they stay put in the usual views and still find room upside-down.
      // A label changes edge only once the other is clearly better (no
      // flicker at a tie), and then it fades out and back in at the new edge:
      // it never slides across the box or jumps.
      const vis = item.vis; // 1 if the viewer sees the right, top or front face, −1 the other
      for (let i = 0; i < 3; i++) if (Math.abs(toward[i]) > 1e-3) vis[i] = Math.sign(toward[i]);
      const side = (s, lo, len) => lo + ((s + 1) / 2) * len;
      const [x0, y0, z0] = at;
      const [l, w, h] = size;
      const [sx, sy, sz] = vis;
      // Each side's edge from two signs: length edges pick y and z, width
      // edges x and y, height edges x and z
      const ends = [
        ([a, b]) => [[x0, side(a, y0, h), side(b, z0, w)], [x0 + l, side(a, y0, h), side(b, z0, w)]],
        ([a, b]) => [[side(a, x0, l), side(b, y0, h), z0], [side(a, x0, l), side(b, y0, h), z0 + w]],
        ([a, b]) => [[side(a, x0, l), y0, side(b, z0, w)], [side(a, x0, l), y0 + h, side(b, z0, w)]],
      ];
      const choices = [[[-sy, sz], [sy, -sz]], [[sx, -sy], [-sx, sy]], [[-sx, sz], [sx, -sz]]];
      const score = (i, signs) => {
        const [p, q] = ends[i](signs);
        const m = toScreen((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
        return i === 2 ? -m[0] : m[1]; // lower on screen, or further left
      };
      const sameEdge = (a, b) => Boolean(a) && a[0] === b[0] && a[1] === b[1];
      const off = 26 * u;          // the dimension line's distance from the box
      const pad = LABEL_PAD * u;   // the number's distance from its line
      const fs = 30 * u;           // --fs-dim
      item.dims.forEach((d, i) => {
        const [c0, c1] = choices[i];
        const s0 = score(i, c0);
        const s1 = score(i, c1);
        const stick = LABEL_STICK * u;
        let best = s0 >= s1 ? c0 : c1;
        if (sameEdge(d.want, c0) && s0 > s1 - stick) best = c0;
        else if (sameEdge(d.want, c1) && s1 > s0 - stick) best = c1;
        d.want = best;
        if (!d.shown || reducedMotion()) {
          d.shown = best;
          d.f = 1;
        } else if (!sameEdge(d.shown, best)) {
          d.f = Math.max(0, d.f - dt / DURATION.ui);
          if (d.f === 0) d.shown = best;
          busy = true;
        } else if (d.f < 1) {
          d.f = Math.min(1, d.f + dt / DURATION.ui);
          busy = true;
        }

        const value = item.labels?.[i];
        if (value == null) {
          d.g.style.opacity = '0';
          return;
        }
        const [p, q] = ends[i](d.shown);
        const a = toScreen(...p);
        const b = toScreen(...q);
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let n = len > 1e-3 ? [-(b[1] - a[1]) / len, (b[0] - a[0]) / len] : [0, 1];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        // Away from the box; kept as it was while the edge is end-on
        const away = n[0] * (mid[0] - center[0]) + n[1] * (mid[1] - center[1]);
        if (Math.abs(away) > 2 * u) d.out = Math.sign(away);
        n = [n[0] * d.out, n[1] * d.out];
        // The line runs beside its edge, a fixed distance straight out, and
        // stops short of both corners, so two lines never meet at a corner
        // and nothing reaches far from the box. *(Changed 2026-12-06: the line
        // spanned the whole edge and stood off along the floor, which pushed
        // it far out in low views.)*
        const gap = Math.min(Math.max(len * 0.1, 10 * u), 26 * u);
        const along = len > 1e-3 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [0, 0];
        const A = [a[0] + n[0] * off + along[0] * gap, a[1] + n[1] * off + along[1] * gap];
        const B = [b[0] + n[0] * off - along[0] * gap, b[1] + n[1] * off - along[1] * gap];
        // End ticks: square to the line, except near the usual views, where
        // one of the box's own floor sides runs nearly square to it; there the
        // ticks follow that side, like a drawing on the box.
        const [sa, sb] = d.shown;
        const axes = [[[0, 0, sb]], [[sa, 0, 0]], [[sa, 0, 0], [0, 0, sb]]][i];
        const fit = axes.map((dir) => {
          const e = toScreen(p[0] + dir[0], p[1] + dir[1], p[2] + dir[2]);
          const v = [e[0] - a[0], e[1] - a[1]];
          const lv = Math.hypot(v[0], v[1]);
          return lv > 1e-6 ? { v: [v[0] / lv, v[1] / lv], cos: (v[0] * n[0] + v[1] * n[1]) / lv } : { v: n, cos: 0 };
        }).reduce((best, c) => (c.cos > best.cos ? c : best));
        const k = smoothstep(0.78, 0.86, fit.cos);
        let t = [n[0] + (fit.v[0] - n[0]) * k, n[1] + (fit.v[1] - n[1]) * k];
        const lt = Math.hypot(t[0], t[1]) || 1;
        t = [t[0] / lt, t[1] / lt];
        const tick = 7 * u;
        d.line.setAttribute('points', `${fmt(A)} ${fmt(B)}`);
        d.t1.setAttribute('points', `${fmt([A[0] - t[0] * tick, A[1] - t[1] * tick])} ${fmt([A[0] + t[0] * tick, A[1] + t[1] * tick])}`);
        d.t2.setAttribute('points', `${fmt([B[0] - t[0] * tick, B[1] - t[1] * tick])} ${fmt([B[0] + t[0] * tick, B[1] + t[1] * tick])}`);
        // The number sits beyond its line, centered on the line's middle, as
        // far out as its own size needs: its nearest edge is always 'pad'
        // from the line. This changes smoothly as the box turns (a label used
        // to snap between centered and left or right aligned).
        const tw = textWidth(d);
        const th = 0.7 * fs; // digits, from the baseline to their tops
        const lineMid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
        const reach = pad + Math.abs(n[0]) * tw / 2 + Math.abs(n[1]) * th / 2;
        d.text.setAttribute('x', (lineMid[0] + n[0] * reach).toFixed(1));
        d.text.setAttribute('y', (lineMid[1] + n[1] * reach + th / 2).toFixed(1));
        d.g.style.opacity = String(clamp01((len - 18 * u) / (30 * u)) * item.fade * d.f);
      });

      placed.push({ item, hull: hull(pts), center, minX, maxX, minY, maxY });
    }

    if (placeTags(placed, glide)) busy = true;
    drawArrow(placed, toward);
    return busy;
  }

  // Composite: a large A or B next to each box. Each tag takes the first spot
  // (above, left, right, below) that is clear of the other box and its tag, so
  // "A" never sits on Box B. A tag eases from spot to spot, never jumps.
  function placeTags(placed, glide) {
    const { u } = layout;
    const s = 52 * u;
    const gap = 44 * u;
    const half = s / 2 + 6 * u;
    const taken = [];
    let busy = false;
    for (const box of placed) {
      const { item, center, minX, maxX, minY, maxY } = box;
      if (!item.tagName) {
        item.tag.style.opacity = '0';
        continue;
      }
      const spots = [[center[0], minY - gap], [minX - gap, center[1]], [maxX + gap, center[1]], [center[0], maxY + gap]];
      const clear = ([x, y]) => {
        const probe = [];
        for (const dx of [-half, 0, half]) for (const dy of [-half, 0, half]) probe.push([x + dx, y + dy]);
        if (placed.some((other) => other !== box && probe.some((p) => inside(p, other.hull)))) return false;
        return taken.every(([tx, ty]) => Math.abs(tx - x) > 2 * half || Math.abs(ty - y) > 2 * half);
      };
      const pick = Math.max(0, spots.findIndex(clear));
      item.tagWeights ??= [1, 0, 0, 0];
      const w = item.tagWeights;
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        const want = i === pick ? 1 : 0;
        w[i] += (want - w[i]) * glide;
        if (Math.abs(want - w[i]) > 0.002) busy = true;
        else w[i] = want;
        sum += w[i];
      }
      const cx = spots.reduce((acc, p, i) => acc + p[0] * w[i], 0) / sum;
      const cy = spots.reduce((acc, p, i) => acc + p[1] * w[i], 0) / sum;
      taken.push([cx, cy]);
      item.tagRect.setAttribute('x', (cx - s / 2).toFixed(1));
      item.tagRect.setAttribute('y', (cy - s / 2).toFixed(1));
      item.tagRect.setAttribute('width', s.toFixed(1));
      item.tagRect.setAttribute('height', s.toFixed(1));
      item.tagRect.setAttribute('rx', (13 * u).toFixed(1));
      item.tagText.setAttribute('x', cx.toFixed(1));
      item.tagText.setAttribute('y', cy.toFixed(1));
      item.tag.style.opacity = String(item.fade);
    }
    return busy;
  }

  // Missing side: an arrow with a "?" along the missing direction, always the
  // same length on screen, so nobody can measure the answer.
  const arrowShaft = svg('polyline');
  const arrowTip = svg('polyline');
  const arrowGroup = svg('g', { class: 'stage-arrow' }, arrowShaft, arrowTip);
  const arrowQ = svg('text', { class: 'stage-q', 'dominant-baseline': 'middle', 'text-anchor': 'middle' }, '?');
  overlay.append(arrowGroup, arrowQ);
  // How far a ray from p along d (screen px) runs before it leaves a convex
  // outline; 0 if it never crosses it
  function exitDistance(p, d, poly) {
    let far = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const e = [b[0] - a[0], b[1] - a[1]];
      const den = e[0] * d[1] - e[1] * d[0];
      if (Math.abs(den) < 1e-9) continue;
      const ap = [a[0] - p[0], a[1] - p[1]];
      const t = (e[0] * ap[1] - e[1] * ap[0]) / den;     // along the ray
      const s = (d[0] * ap[1] - d[1] * ap[0]) / den;     // along the edge
      if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) far = Math.max(far, t);
    }
    return far;
  }

  // Missing side's arrow: from the slice, along the missing side, and always
  // well past the box's outline, so the box never hides it. It fades out
  // when it points almost straight at the class (it can't show a way then).
  function drawArrow(placed = [], toward = [0, 0, 1]) {
    let fade = 0;
    if (arrow && items.size) {
      const { at, dir } = arrow;
      const p0 = toScreen(...at);
      const p1 = toScreen(at[0] + dir[0], at[1] + dir[1], at[2] + dir[2]);
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const dLen = Math.hypot(...dir) || 1;
      const along = (dir[0] * toward[0] + dir[1] * toward[1] + dir[2] * toward[2]) / dLen;
      const sideways = Math.sqrt(Math.max(0, 1 - along * along)); // 0 when it points at the class
      fade = clamp01((sideways - 0.05) / 0.1); // gone only within about 3° of pointing at the class
      if (len > 1e-3 && fade > 0) {
        // In the missing side's color: length, width or height
        const kind = dir[0] ? 'len' : dir[2] ? 'wid' : 'hgt';
        arrowGroup.setAttribute('class', `stage-arrow ${kind}`);
        arrowQ.setAttribute('class', `stage-q ${kind}`);
        const { u } = layout;
        const d = [(p1[0] - p0[0]) / len, (p1[1] - p0[1]) / len];
        // Where the arrow leaves the shape on screen, then 110 px beyond it at least
        const out = Math.max(0, ...placed.map((box) => exitDistance(p0, d, box.hull)));
        const L = Math.max(130 * u, out + 110 * u);
        const head = 14 * u;
        const e = [p0[0] + d[0] * L, p0[1] + d[1] * L];
        const back = [e[0] - d[0] * head, e[1] - d[1] * head];
        const nrm = [-d[1], d[0]];
        arrowShaft.setAttribute('points', `${fmt(p0)} ${fmt(e)}`);
        arrowTip.setAttribute('points', `${fmt([back[0] + nrm[0] * head, back[1] + nrm[1] * head])} ${fmt(e)} ${fmt([back[0] - nrm[0] * head, back[1] - nrm[1] * head])}`);
        // The "?" beside the part outside the box, to the right of the arrow
        const s = nrm[0] >= 0 ? 1 : -1;
        const at2 = Math.max(L * 0.55, out + (L - out) * 0.5);
        arrowQ.setAttribute('x', (p0[0] + d[0] * at2 + nrm[0] * s * 44 * u).toFixed(1));
        arrowQ.setAttribute('y', (p0[1] + d[1] * at2 + nrm[1] * s * 44 * u).toFixed(1));
      } else {
        fade = 0;
      }
    }
    arrowGroup.style.opacity = String(fade);
    arrowQ.style.opacity = String(fade);
  }

  // ---------- Frame loop ----------

  let lastFrame = 0;
  onFrame((now) => {
    const dt = lastFrame ? Math.min(50, now - lastFrame) : 16;
    lastFrame = now;
    if (!started) return;
    turner.update(dt); // a flick still turning
    easeZoom(dt);
    const moved = turned;
    turned = false;
    if (moved) {
      reportOrientation();
      updateViewSigns();
    }
    let busy = false;
    const playNow = playback.now(now);
    for (const item of items.values()) busy = item.cubes.update(playNow) || busy;
    // (a running build marks the stage dirty itself, every frame)
    const changed = dirty || moved || busy;
    dirty = false;
    if (changed) draw();
    if (changed || overlayBusy) overlayBusy = drawOverlay(now);
  });

  measure();
  applyView();
  const onResize = () => {
    const before = fitZoom;
    measure();
    if (!started) return;
    const b = goalBounds();
    const o = aim();
    if (!b) return;
    fitZoom = zoomToFit(b, o.q);
    moveCamera({ q: o.q, zoom: o.zoom * (fitZoom / before), target: o.target }, false);
  };
  new ResizeObserver(onResize).observe(stage);
  addEventListener('resize', onResize);

  return {
    ok: true,
    setShapes,
    setForceSolid,
    setView,
    turn,
    tilt,
    level,
    setUnits,
    setTheme,
    setPalette,
    setBackground,
    setBlocks,
    pause,
    // fn({ running, paused }) whenever a build starts or ends, or pauses
    onPlay(fn) { onPlay = fn; lastPlay = ''; tellPlay(); },
    // fn({ angle, level }) whenever the way up on screen changes
    onOrient(fn) { onOrient = fn; reportOrientation(); },
    get paused() { return playback.paused; },
    build,
    grow,
    setLabels,
    screenBox,
    cancelBuild: (id = 'main') => { const item = items.get(id); if (item) cancelBuild(item); },
    get building() { return [...items.values()].some((i) => i.build); },
    get style() { return style; },
    // Hidden cubes from the viewer's side: { present, hidden }; fn() runs when they change
    hiddenCounts,
    lockHidden,
    onHidden(fn) { onHidden = fn; },
    // The chisel: the cube under a page point, lighting cubes up, and
    // fn(pointerdown event) → true to keep a press from turning the box
    pickCube,
    mark,
    setGrab(fn) { grab = fn; },
    dragArea,
    get cubeLimit() { return CUBE_LIMIT; },
    // For checks from the browser console
    debug: { renderer, camera, items, view },
  };
}
