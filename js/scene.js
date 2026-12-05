// The 3D stage: an orthographic camera in the textbook view, drag to turn,
// wheel or pinch to zoom, eased view moves, auto-fit, the cubes-or-solid
// crossfade, the soft glow, and the side labels drawn as a crisp overlay.
//
// A shape is { id, at: [x, y, z], size: [l, w, h], colors, labels, tag, sep, ghost }:
//   at      the corner nearest the origin; x runs along the length, y up, z along the width
//   colors  'normal' | 'accent' | 'highlight'
//   labels  [l, w, h], each a number, '?' or null (no line); or null for no labels
//   tag     'A' | 'B' for Composite
//   sep     space between layers, in cubes (Separate layers); 0 when joined
//   ghost   true to show the hidden cubes inside a see-through box (Hidden cubes)
// An arrow is { at: [x, y, z], dir: [x, y, z] }: the Missing side "?" arrow.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CUBE_LIMIT, DURATION, START_VIEW, THEMES, MAX_PIXEL_RATIO, UNITS, FIT, ZOOM, GRID_MIN_PX, LAYERS_MAX, BUILD } from './config.js';
import { sideLabel, formatNumber, buildTimeline, growTimeline } from './math.js';
import { tween, onFrame, reducedMotion, lerp, ease } from './anim.js';
import { CubeBox } from './cubes.js';
import { SolidBox } from './solid.js';
import { colorSet, backgroundColor } from './shading.js';

const DEG = Math.PI / 180;
const TOP_PHI = 0.002; // "straight down", but keeps the turn when you tilt all the way up
export const VIEWS = {
  start: { theta: START_VIEW.turn * DEG, phi: (90 - START_VIEW.tilt) * DEG },
  top: { theta: 0, phi: TOP_PHI },
  front: { theta: 0, phi: Math.PI / 2 },
  side: { theta: Math.PI / 2, phi: Math.PI / 2 },
};
const RADIUS = 1000; // camera distance; an orthographic camera only needs it out of the way
const NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (t) => t * t * (3 - 2 * t);
const linear = (t) => t;
// How tall a box of height h stands with sep cubes between its layers
const standing = (h, sep) => h + Math.max(0, h - 1) * sep;

export function createStage({ host, stage, dragArea, solidTag, theme = 'dark' }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    const note = document.createElement('p');
    note.className = 'no-webgl';
    note.textContent = "This computer can't show 3D. Try Chrome or Edge.";
    stage.append(note);
    const nothing = () => {};
    return { ok: false, setShapes: nothing, setForceSolid: nothing, setView: nothing, turn: nothing, tilt: nothing, setUnits: nothing, setLabels: nothing, screenBox: () => null, build: () => null, grow: () => null, cancelBuild: nothing, style: 'cubes', building: false };
  }

  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const canvas = renderer.domElement;
  canvas.className = 'stage-gl';
  const glowLayer = document.createElement('div');
  glowLayer.className = 'stage-glow';
  const overlay = svg('svg', { class: 'stage-overlay', 'aria-hidden': 'true' });
  host.append(glowLayer, canvas, overlay);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, RADIUS * 3);
  const controls = new OrbitControls(camera, dragArea);
  controls.enablePan = false;
  controls.enableDamping = !reducedMotion();
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.9;
  controls.zoomSpeed = 0.9;
  controls.minPolarAngle = TOP_PHI;
  controls.maxPolarAngle = Math.PI / 2; // down to the floor, never under the box

  const sceneCubes = new THREE.Scene();
  const sceneSolid = new THREE.Scene();
  const sceneInner = new THREE.Scene(); // the hidden block inside a ghosted solid
  const palette = THEMES[theme];
  const bg = backgroundColor(theme);
  const accent = colorSet(theme, 'accent');

  let units = UNITS.units;
  let forceSolid = false;
  let shapes = [];
  let arrow = null;
  let style = 'cubes';
  let solidMix = 0;
  let mixTween = null;
  let dirty = true;
  let overlayBusy = false;
  let started = false;
  const items = new Map();

  // The camera, as the turn (theta), the tilt from straight down (phi), zoom
  // (pixels per unit) and the point it looks at.
  const view = { theta: VIEWS.start.theta, phi: VIEWS.start.phi, zoom: 1, target: new THREE.Vector3() };
  let goal = null;        // where the current camera move ends
  let camTween = null;
  let fitZoom = 1;
  let fittedTo = '';      // the bounds the camera last fitted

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
    for (const solid of [item.solid, item.inner]) {
      solid.uniforms.uEdgePx.value = (theme === 'dark' ? 1.1 : 1.4) * scale;
      solid.uniforms.uLinePx.value = Math.max(1, layout.dpr * Math.max(layout.u, 0.7));
      solid.uniforms.uMinPx.value = GRID_MIN_PX * layout.dpr;
    }
  }

  // ---------- Camera ----------

  function readControls() {
    view.theta = controls.getAzimuthalAngle();
    view.phi = controls.getPolarAngle();
    view.zoom = camera.zoom;
    view.target.copy(controls.target);
  }

  function applyView() {
    controls._sphericalDelta?.set(0, 0, 0); // drop any leftover drag momentum
    const { theta, phi, target } = view;
    camera.position.set(
      target.x + RADIUS * Math.sin(phi) * Math.sin(theta),
      target.y + RADIUS * Math.cos(phi),
      target.z + RADIUS * Math.sin(phi) * Math.cos(theta),
    );
    controls.target.copy(target);
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
  }

  function setZoomLimits() {
    const b = goalBounds();
    const diag = b ? b.max.distanceTo(b.min) : 1;
    const room = 2 * Math.min(layout.cx, layout.W - layout.cx, layout.cy, layout.H - layout.cy);
    const max = Math.max(fitZoom, Math.min(fitZoom * ZOOM.max, room / diag));
    controls.minZoom = Math.min(fitZoom * ZOOM.min, camera.zoom);
    controls.maxZoom = Math.max(max, camera.zoom);
  }

  // Eases the camera to next ({ theta, phi, zoom, target }; any left out stay).
  function moveCamera(next, animate = true) {
    if (camTween) camTween.cancel();
    else readControls();
    camTween = null;
    const from = { theta: view.theta, phi: view.phi, zoom: view.zoom, target: view.target.clone() };
    let theta = next.theta ?? from.theta;
    // Turn the short way round
    theta = from.theta + ((((theta - from.theta + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
    goal = { theta, phi: next.phi ?? from.phi, zoom: next.zoom ?? from.zoom, target: (next.target ?? from.target).clone() };
    const to = goal;
    controls.minZoom = 0;
    controls.maxZoom = Infinity;
    const handle = tween(animate ? DURATION.camera : 0, (t) => {
      view.theta = lerp(from.theta, to.theta, t);
      view.phi = lerp(from.phi, to.phi, t);
      view.zoom = from.zoom * (to.zoom / from.zoom) ** t;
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

  controls.addEventListener('start', () => {
    // The teacher takes over: stop any eased move where it is
    if (camTween) {
      camTween.cancel();
      camTween = null;
      goal = null;
    }
    setZoomLimits();
  });

  // Where the camera is headed, or where it is.
  function aim() {
    if (camTween && goal) return goal;
    readControls();
    return view;
  }

  function goalBounds() {
    const live = [...items.values()].filter((i) => !i.removing);
    if (!live.length) return null;
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const { goal: g, sepGoal } of live) {
      min.min(new THREE.Vector3(g.at[0], g.at[1], g.at[2]));
      max.max(new THREE.Vector3(g.at[0] + g.size[0], g.at[1] + standing(g.size[2], sepGoal), g.at[2] + g.size[1]));
    }
    return { min, max };
  }

  // Pixels per unit that make the shape fill its share of the stage in this view.
  function zoomToFit(b, theta, phi) {
    const right = [Math.cos(theta), 0, -Math.sin(theta)];
    const up = [-Math.cos(phi) * Math.sin(theta), Math.sin(phi), -Math.cos(phi) * Math.cos(theta)];
    const xs = [];
    const ys = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      xs.push(x * right[0] + y * right[1] + z * right[2]);
      ys.push(x * up[0] + y * up[1] + z * up[2]);
    }
    const width = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
    const height = Math.max(1e-6, Math.max(...ys) - Math.min(...ys));
    return Math.min((FIT.width * layout.sw) / width, (FIT.height * layout.sh) / height);
  }

  function refit(animate, orientation = aim()) {
    const b = goalBounds();
    if (!b) return;
    const { theta, phi } = orientation;
    fittedTo = `${b.min.toArray()} ${b.max.toArray()}`;
    fitZoom = zoomToFit(b, theta, phi);
    const target = b.min.clone().add(b.max).multiplyScalar(0.5);
    moveCamera({ theta, phi, zoom: fitZoom, target }, animate);
  }

  function setView(name) {
    const v = VIEWS[name];
    if (v) refit(true, v);
  }

  function turn(degrees) {
    const from = aim();
    moveCamera({ theta: from.theta + degrees * DEG, phi: from.phi, zoom: from.zoom, target: from.target });
  }

  function tilt(degrees) {
    const from = aim();
    const phi = Math.min(Math.PI / 2, Math.max(TOP_PHI, from.phi - degrees * DEG));
    moveCamera({ theta: from.theta, phi, zoom: from.zoom, target: from.target });
  }

  // ---------- Shapes ----------

  function makeItem(id) {
    const cubes = new CubeBox({ colors: colorSet(theme, 'normal'), accent, bg });
    const solid = new SolidBox({ colors: colorSet(theme, 'normal'), accent });
    const inner = new SolidBox({ colors: accent, accent });
    sceneCubes.add(cubes.mesh);
    sceneSolid.add(solid.mesh);
    sceneInner.add(inner.mesh);

    const glow = document.createElement('div');
    glow.className = 'glow';
    const floor = document.createElement('div');
    floor.className = 'glow floor';
    if (palette.floor) {
      floor.style.setProperty('--c', palette.floor);
      glowLayer.append(floor, glow);
    }

    const group = svg('g', { class: 'item' });
    const dims = [0, 1, 2].map(() => {
      const line = svg('polyline', { class: 'dim-line' });
      const t1 = svg('polyline', { class: 'dim-line' });
      const t2 = svg('polyline', { class: 'dim-line' });
      const num = svg('tspan', { class: 'n' });
      const unit = svg('tspan');
      const text = svg('text', { class: 'dim-text', 'dominant-baseline': 'middle' }, num, unit);
      const g = svg('g', { class: 'dim' }, line, t1, t2, text);
      group.append(g);
      return { g, line, t1, t2, text, num, unit };
    });
    const tagRect = svg('rect');
    const tagText = svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    const tag = svg('g', { class: 'box-tag' }, tagRect, tagText);
    group.append(tag);
    overlay.prepend(group);

    const item = {
      id, cubes, solid, inner, glow, floor, group, dims, tag, tagRect, tagText,
      colors: null, labels: null, tagName: null,
      sep: 0, sepGoal: 0, sepTween: null,          // Separate layers
      ghost: 0, ghostGoal: 0, ghostTween: null,    // Hidden cubes
      build: null, clip: null, solidAccent: 0,     // a running build
      goal: { at: [0, 0, 0], size: [0, 0, 0] },
      shown: { at: [0, 0, 0], size: [0, 0, 0] },
      fade: 0, fadeTween: null, shownTween: null, removing: false,
      // Which edges carry the labels (−1 or 1 for each choice), eased as the view turns
      sel: { len: 1, wid: 1, hx: -1, hz: 1 },
    };
    styleItem(item);
    return item;
  }

  function setColors(item, name) {
    if (item.colors === name) return;
    item.colors = name;
    const set = colorSet(theme, name);
    item.cubes.uniforms.uColors.value = set;
    item.solid.uniforms.uColors.value = set;
    const glowColor = palette[name]?.glow;
    if (glowColor) item.glow.style.setProperty('--c', glowColor);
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
    item.tag.classList.toggle('b', item.tagName === 'B');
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
      sceneSolid.remove(item.solid.mesh);
      sceneInner.remove(item.inner.mesh);
      item.cubes.dispose();
      item.solid.dispose();
      item.inner.dispose();
      item.glow.remove();
      item.floor.remove();
      item.group.remove();
      dirty = true;
    });
  }

  // Eases item[key] to `to` (Separate layers, Hidden cubes).
  function easeValue(item, key, to, animate) {
    item[`${key}Tween`]?.cancel();
    const from = item[key];
    item[`${key}Tween`] = tween(animate ? DURATION.layers : 0, (t) => {
      item[key] = lerp(from, to, t);
      dirty = true;
    });
  }

  function setShapes(list, options = {}) {
    if (!list.length && !started) return;
    const animate = (options.animate ?? true) && started;
    shapes = list;
    arrow = options.arrow ?? null;
    const nextStyle = forceSolid || list.some((s) => s.size.some((v) => v > CUBE_LIMIT)) ? 'solid' : 'cubes';
    const ids = new Set(list.map((s) => s.id ?? 'main'));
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
      labelText(item);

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
      // Cubes only exist up to the cube limit. While hidden they jump; while showing they scale.
      if (!item.build && shape.size.every((v) => v <= CUBE_LIMIT)) item.cubes.setSize(shape.size, animate && solidMix < 1);
      if (isNew) setFade(item, 1, animate);

      const sep = shape.size[2] <= LAYERS_MAX ? (shape.sep ?? 0) : 0;
      if (sep !== item.sepGoal) {
        item.sepGoal = sep;
        easeValue(item, 'sep', sep, animate);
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
      if (b && `${b.min.toArray()} ${b.max.toArray()}` !== fittedTo) refit(animate);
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
  // Returns { cancel() }; a new size, style or build also ends it.
  function build({ id = 'main', speed = 1, wait = 0, onEvent = () => {} } = {}) {
    const item = items.get(id);
    if (!item || item.removing) return null;
    cancelBuild(item);
    const [l, w, h] = item.goal.size;
    const kind = style;
    const plan = buildTimeline([l, w, h], kind);
    const ms = (seconds) => seconds * 1000 * speed;
    const actions = [];
    const start = plan.lead + wait; // when the new box starts to appear
    const total = plan.total + wait;
    const at = (time, run) => actions.push({ time, run });
    item.cubes.uniforms.uDropDir.value.set(0, 1, 0);

    if (kind === 'cubes') {
      item.cubes.clear(ms(plan.lead));
      const baseCells = plan.base.flatMap((b) => b.cells);
      for (const b of plan.base) {
        at(start + b.start, () => item.cubes.dropCells(b.cells, 0, ms(plan.drop), BUILD.dropHeight));
        at(start + b.start + plan.drop, () => onEvent({ type: 'land', count: b.cells.length }));
      }
      at(start + plan.baseEnd, () => onEvent({ type: 'base' }));
      for (const layer of plan.layers) {
        at(start + layer.start, () => item.cubes.dropCells(baseCells, layer.k - 1, ms(plan.drop), BUILD.dropHeight));
        at(start + layer.land, () => {
          item.cubes.accentLayer(layer.k - 2, 0, DURATION.small3d); // the layer below goes back to normal
          onEvent({ type: 'layer', k: layer.k });
        });
      }
      const last = start + (plan.layers.length ? plan.layers[plan.layers.length - 1].land : plan.baseEnd);
      at(last, () => item.cubes.accentLayer(null, 0, ms(BUILD.end)));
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
        if (now < lead) {
          item.clip = { lo: [0, 0, 0], hi: [l, h * (1 - ease(now / lead)), w] }; // the old solid sinks away
        } else if (s < 0) {
          item.clip = { lo: [0, 0, 0], hi: [l, 0, w] }; // waiting its turn: nothing shows
        } else if (s < base) {
          const u = smooth(s / base); // the base slab sweeps from front to back
          item.clip = { lo: [0, 0, w * (1 - u)], hi: [l, Math.min(1, h), w] };
        } else if (s < base + rise) {
          const top = 1 + (h - 1) * smooth((s - base) / rise);
          item.clip = { lo: [0, 0, 0], hi: [l, top, w] };
          while (nextLayer <= h && top >= nextLayer - 1e-6) onEvent({ type: 'layer', k: nextLayer++ });
        } else {
          while (nextLayer <= h) onEvent({ type: 'layer', k: nextLayer++ });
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
          reachTween = tween(ms(plan.drop), (t) => { setReach(lerp(r0, slice.k, t)); dirty = true; });
        });
        at(slice.land, () => {
          cubes.accentSlots(cubes.sliceSlots(axis, n0 - 1, size), 0, DURATION.small3d); // the one before goes back to normal
          onEvent({ type: 'slice', k: slice.k });
        });
      }
      const last = plan.slices.length ? plan.slices[plan.slices.length - 1].land : plan.lead;
      at(last, () => cubes.accentLayer(null, 0, ms(BUILD.end)));
      // While the extra slices clear away, the outline shrinks back to the first
      const shrink = tween(ms(plan.lead), (t) => { if (!reachTween) setReach(lerp(from, 1, t)); dirty = true; });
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
      onDone: () => {
        if (item.build === run) endRun(item);
      },
    });
    return run;
  }

  // A build or grow is over: the box is drawn whole again.
  function endRun(item) {
    item.build = null;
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
    const size = [item.shown.size[0], item.shown.size[1], standing(item.shown.size[2], item.sep)];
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
      const cu = item.cubes.uniforms;
      cu.uOffset.value.set(at[0], at[1], at[2]);
      cu.uTop.value = top;
      cu.uSep.value = item.sep;
      cu.uGhost.value = item.ghost;
      const clip = item.clip ?? { lo: [0, 0, 0], hi: [l, h, w] };
      item.solid.uniforms.uOffset.value.set(at[0], at[1], at[2]);
      item.solid.uniforms.uTop.value = top;
      item.solid.uniforms.uAccentMix.value = item.solidAccent;
      item.solid.uniforms.uGhost.value = item.ghost;
      item.solid.setShape(clip.lo, clip.hi, layered ? Math.ceil(h) : 0, item.sep);
      // The hidden block: everything but the top layer, front row and right column
      item.inner.uniforms.uOffset.value.set(at[0], at[1], at[2]);
      item.inner.uniforms.uTop.value = top;
      item.inner.setShape([0, 0, 0], [l - 1, h - 1, w - 1], layered ? Math.ceil(h - 1) : 0, item.sep);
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
      for (const item of live) item.solid.setPass('normal', m * item.fade);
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
        for (const item of live) item.cubes.setPass('normal');
        renderer.render(sceneCubes, camera);
      }
    }
  }

  function drawGhostCubes(live) {
    for (const pass of ['solid', 'ghost-depth', 'ghost']) {
      for (const item of live) item.cubes.setPass(pass);
      renderer.render(sceneCubes, camera);
    }
  }

  function drawGhostSolids(live) {
    const ghosts = live.filter((i) => i.ghost > 0.001);
    for (const item of live) {
      item.inner.mesh.visible = item.ghost > 0.001;
      item.inner.setPass('normal');
      item.solid.mesh.visible = item.ghost <= 0.001;
      item.solid.setPass('normal', item.fade);
    }
    renderer.render(sceneInner, camera);
    renderer.render(sceneSolid, camera);
    for (const item of live) item.solid.mesh.visible = ghosts.includes(item);
    for (const pass of ['ghost-depth', 'ghost']) {
      for (const item of ghosts) item.solid.setPass(pass, item.fade);
      renderer.render(sceneSolid, camera);
    }
    for (const item of live) item.solid.mesh.visible = true;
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

  let lastOverlay = 0;
  function drawOverlay(now) {
    camera.updateMatrixWorld();
    const dt = lastOverlay ? Math.min(100, now - lastOverlay) : 16;
    lastOverlay = now;
    const glide = reducedMotion() ? 1 : 1 - Math.exp(-dt / 70);
    const { u } = layout;
    const theta = controls.getAzimuthalAngle();
    const phi = controls.getPolarAngle();
    const toward = [Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)];
    let busy = false;
    const placed = []; // where each box sits on screen, for the A and B tags

    for (const item of items.values()) {
      const { at } = item.shown;
      const size = [item.shown.size[0], item.shown.size[1], standing(item.shown.size[2], item.sep)];
      const pts = corners(at, size);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const center = toScreen(at[0] + size[0] / 2, at[1] + size[2] / 2, at[2] + size[1] / 2);

      // Glow behind the box and on the floor under it
      if (palette.floor) {
        // A thin rod seen on a diagonal fills little of its bounding box, so
        // its glow shrinks to match the area the shape really covers.
        const [l, w, h] = size;
        const area = (l * w * Math.abs(toward[1]) + l * h * Math.abs(toward[2]) + w * h * Math.abs(toward[0])) * camera.zoom ** 2;
        const boxArea = Math.max(1, (maxX - minX) * (maxY - minY));
        const fill = Math.min(1, Math.max(0.2, Math.sqrt(area / boxArea / 0.7)));
        const gw = (maxX - minX) * 1.55 * fill;
        const gh = (maxY - minY) * 1.45 * fill;
        item.glow.style.transform = `translate(${center[0] - 50}px, ${center[1] - 50}px) scale(${gw / 100}, ${gh / 100})`;
        item.glow.style.opacity = String(0.42 * item.fade);
        const base = toScreen(at[0] + size[0] / 2, at[1], at[2] + size[1] / 2);
        const fw = (maxX - minX) * 1.3 * fill;
        const fh = fw * 0.26;
        item.floor.style.transform = `translate(${base[0] - 50}px, ${base[1] + 18 * u - 50}px) scale(${fw / 100}, ${fh / 100})`;
        item.floor.style.opacity = String(0.5 * item.fade);
      }

      // Side labels on the edges nearest the viewer
      const sel = item.sel;
      const want = {
        len: Math.abs(toward[2]) > 1e-3 ? Math.sign(toward[2]) : sel.len,
        wid: Math.abs(toward[0]) > 1e-3 ? Math.sign(toward[0]) : sel.wid,
        hx: Math.abs(Math.cos(theta)) > 1e-3 ? -Math.sign(Math.cos(theta)) : sel.hx,
        hz: Math.abs(Math.sin(theta)) > 1e-3 ? Math.sign(Math.sin(theta)) : sel.hz,
      };
      for (const key of Object.keys(sel)) {
        sel[key] += (want[key] - sel[key]) * glide;
        if (Math.abs(want[key] - sel[key]) > 0.002) busy = true;
        else sel[key] = want[key];
      }
      const side = (s, lo, len) => lo + ((s + 1) / 2) * len;
      const [x0, y0, z0] = at;
      const [l, w, h] = size;
      const edges = [
        [[x0, y0, side(sel.len, z0, w)], [x0 + l, y0, side(sel.len, z0, w)]],
        [[side(sel.wid, x0, l), y0, z0], [side(sel.wid, x0, l), y0, z0 + w]],
        [[side(sel.hx, x0, l), y0, side(sel.hz, z0, w)], [side(sel.hx, x0, l), y0 + h, side(sel.hz, z0, w)]],
      ];
      const off = 26 * u;
      item.dims.forEach((d, i) => {
        const value = item.labels?.[i];
        if (value == null) {
          d.g.style.opacity = '0';
          return;
        }
        const a = toScreen(...edges[i][0]);
        const b = toScreen(...edges[i][1]);
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let n = len > 1e-3 ? [-(b[1] - a[1]) / len, (b[0] - a[0]) / len] : [0, 1];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (n[0] * (mid[0] - center[0]) + n[1] * (mid[1] - center[1]) < 0) n = [-n[0], -n[1]];
        const A = [a[0] + n[0] * off, a[1] + n[1] * off];
        const B = [b[0] + n[0] * off, b[1] + n[1] * off];
        const tick = 8 * u;
        d.line.setAttribute('points', `${fmt(A)} ${fmt(B)}`);
        d.t1.setAttribute('points', `${fmt([A[0] - n[0] * tick, A[1] - n[1] * tick])} ${fmt([A[0] + n[0] * tick, A[1] + n[1] * tick])}`);
        d.t2.setAttribute('points', `${fmt([B[0] - n[0] * tick, B[1] - n[1] * tick])} ${fmt([B[0] + n[0] * tick, B[1] + n[1] * tick])}`);
        const anchor = n[0] > 0.42 ? 'start' : n[0] < -0.42 ? 'end' : 'middle';
        const gap = anchor === 'middle' ? 28 * u : 14 * u;
        d.text.setAttribute('x', (mid[0] + n[0] * (off + gap)).toFixed(1));
        d.text.setAttribute('y', (mid[1] + n[1] * (off + gap)).toFixed(1));
        d.text.setAttribute('text-anchor', anchor);
        d.g.style.opacity = String(clamp01((len - 18 * u) / (30 * u)) * item.fade);
      });

      placed.push({ item, hull: hull(pts), center, minX, maxX, minY, maxY });
    }

    if (placeTags(placed, glide)) busy = true;
    drawArrow();
    return busy;
  }

  // Composite: a large A or B next to each box. Each tag takes the first spot
  // (above, left, right, below) that is clear of the other box and its tag, so
  // "A" never sits on Box B. A tag eases from spot to spot, never jumps.
  function placeTags(placed, glide) {
    const { u } = layout;
    const s = 40 * u;
    const gap = 34 * u;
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
      item.tagRect.setAttribute('rx', (10 * u).toFixed(1));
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
  function drawArrow() {
    let visible = false;
    if (arrow && items.size) {
      const { at, dir } = arrow;
      const p0 = toScreen(...at);
      const p1 = toScreen(at[0] + dir[0], at[1] + dir[1], at[2] + dir[2]);
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len > 1e-3) {
        visible = true;
        const { u } = layout;
        const d = [(p1[0] - p0[0]) / len, (p1[1] - p0[1]) / len];
        const L = 120 * u;
        const head = 12 * u;
        const e = [p0[0] + d[0] * L, p0[1] + d[1] * L];
        const back = [e[0] - d[0] * head, e[1] - d[1] * head];
        const nrm = [-d[1], d[0]];
        arrowShaft.setAttribute('points', `${fmt(p0)} ${fmt(e)}`);
        arrowTip.setAttribute('points', `${fmt([back[0] + nrm[0] * head, back[1] + nrm[1] * head])} ${fmt(e)} ${fmt([back[0] - nrm[0] * head, back[1] - nrm[1] * head])}`);
        const s = nrm[0] >= 0 ? 1 : -1; // put the "?" to the right of the arrow
        arrowQ.setAttribute('x', (p0[0] + d[0] * L * 0.55 + nrm[0] * s * 30 * u).toFixed(1));
        arrowQ.setAttribute('y', (p0[1] + d[1] * L * 0.55 + nrm[1] * s * 30 * u).toFixed(1));
      }
    }
    arrowGroup.style.opacity = visible ? '1' : '0';
    arrowQ.style.opacity = visible ? '1' : '0';
  }

  // ---------- Frame loop ----------

  onFrame((now) => {
    if (!started) return;
    const moved = controls.update();
    let busy = false;
    for (const item of items.values()) busy = item.cubes.update(now) || busy;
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
    fitZoom = zoomToFit(b, o.theta, o.phi);
    moveCamera({ theta: o.theta, phi: o.phi, zoom: o.zoom * (fitZoom / before), target: o.target }, false);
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
    setUnits,
    build,
    grow,
    setLabels,
    screenBox,
    cancelBuild: (id = 'main') => { const item = items.get(id); if (item) cancelBuild(item); },
    get building() { return [...items.values()].some((i) => i.build); },
    get style() { return style; },
    // For checks from the browser console
    debug: { renderer, camera, controls, items, view },
  };
}
