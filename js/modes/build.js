// Build mode: change the sides, run the build, separate the layers, show the
// hidden cubes, and keep the equations in the right column in step.
//
// The right column always keeps its space (no layout shift); its parts fade
// in and out. When a side changes, the numbers count to their new values.
// During a build the Volume card counts every cube as it lands, the base and
// layer lines appear in step, and the highlighter fills the card at the end.

import { LAYERS_MAX, LAYER_GAP, SPEEDS } from '../config.js';
import { randomBuildBox, sameBox } from '../math.js';
import { cubeSlot } from '../cubes.js';
import { reducedMotion } from '../anim.js';
import { readSides, createVolumeLines, card, h, layerIcon, LAYER_NAMES, initSegmented } from '../ui.js';
import * as sound from '../sound.js';

export function createBuildMode({ stage, controls, out, getSpeed, getUnits, layerAxis = 2, onLayerAxis = () => {} }) {
  const sidesBox = controls.querySelector('[data-sides="build"]');
  const layerSplit = controls.querySelector('[data-layer-split]');
  const layersBtn = controls.querySelector('[data-toggle="layers"]');
  const layerMenuBtn = controls.querySelector('[data-action="layer-menu"]');
  const layerMenu = controls.querySelector('.layer-menu');
  const hiddenBtn = controls.querySelector('[data-toggle="hidden"]');
  const lockBtn = controls.querySelector('[data-toggle="hidden-lock"]');
  const buildBtn = controls.querySelector('[data-action="build"]');
  const randomBtn = controls.querySelector('[data-action="random"]');
  const resetBtn = controls.querySelector('[data-action="reset"]');
  const chiselBtn = controls.querySelector('[data-toggle="chisel"]');
  const undoBtn = controls.querySelector('[data-action="undo"]');
  const restoreBtn = controls.querySelector('[data-action="restore"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];

  let layers = false;
  let axis = [0, 1, 2].includes(layerAxis) ? layerAxis : 2; // the side that counts the layers
  let hidden = false;
  let locked = false; // Hidden cubes keep the cubes hidden when locked, however the box turns
  let chisel = false;
  let cuts = [];     // the chisel's cuts, oldest first: each a list of cube slots
  let building = false;
  let active = false;
  let stopRise = () => {};

  // ---------- The lines ----------

  const lines = createVolumeLines(out, getUnits);
  lines.setAxis(axis);
  // Hide: Nothing, Answer (the volume reads "?") or All (the working folds
  // away and the side labels read "?" too, so the class counts from the
  // picture), for the class to work it out before the teacher shows it.
  // The side fields stay: they're the teacher's.
  let lastHide = 'all';
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'none', (value) => setHide(value));
  function setHide(value) {
    if (value !== 'none') lastHide = value;
    hideSeg.set(value);
    lines.setHide(value);
    stage.setLabels('main', labels());
    if (!building) showAll(true);
  }
  // H: hide (as last chosen) or show
  function toggleHide() {
    if (!active) return;
    setHide(hideSeg.value === 'none' ? lastHide : 'none');
  }
  const r = lines.readout;
  // Hidden cubes: how many the viewer sees, and how many hide inside (they
  // change as the box turns, or as the chisel opens it up)
  out.append(r.step(h('div', { class: 'card-pair' },
    card({ label: 'Seen', value: r.num('seen') }),
    card({ label: 'Hidden', value: r.num('hid'), kind: 'accent' })), 'hidden'));

  const sides = () => readSides(sidesBox);

  function showHiddenNote(animate = false) {
    const { present, hidden: hid } = stage.hiddenCounts();
    r.set({ seen: present - hid, hid }, animate);
    r.show(['hidden'], hidden);
  }

  // Every line showing, numbers counting to the box's values.
  function showAll(animate) {
    lines.setTaken(taken().length);
    lines.showAll(sides(), animate);
    showHiddenNote(animate);
  }

  // ---------- The box ----------

  // The side labels on the box: "?" while Hide is All
  const labels = (size = sides()) => (hideSeg.value === 'all' ? ['?', '?', '?'] : size);

  function shapes() {
    const size = sides();
    return [{ id: 'main', at: [0, 0, 0], size, labels: labels(size), sep: layers ? LAYER_GAP : 0, layerAxis: axis, ghost: hidden, removed: taken() }];
  }

  // Too many layers to pull apart: the button (and its menu) step aside
  function showLayerButton() {
    const tooMany = sides()[axis] > LAYERS_MAX;
    if (tooMany && layers) setLayers(false);
    if (tooMany) toggleLayerMenu(false);
    layerSplit.classList.toggle('is-gone', tooMany);
    layersBtn.disabled = tooMany;
    layerMenuBtn.disabled = tooMany;
  }

  // ---------- Chisel ----------
  // Click a cube to take it out, or drag from one cube to another to take
  // out the block between them. A drag that starts off the box still turns
  // it. Undo puts back the last cut; Put back brings every cube back. The
  // Volume card reads l × w × h − the cubes taken out. Cubes only: a big box
  // (drawn as a solid) or Solid turns the chisel off.

  const taken = () => cuts.flat();
  const canChisel = () => sides().every((v) => v <= stage.cubeLimit) && (stage.style === 'cubes' || taken().length > 0);

  function paintChisel() {
    const ok = canChisel();
    if (!ok && chisel) setChisel(false);
    chiselBtn.disabled = !ok;
    undoBtn.disabled = !cuts.length;
    restoreBtn.disabled = !cuts.length;
  }

  function setChisel(on) {
    chisel = on;
    chiselBtn.setAttribute('aria-pressed', String(on));
    if (!on) {
      stage.mark([]);
      stage.dragArea.classList.remove('is-carving');
    }
  }

  // The cubes still in the box from cell a to cell b (corners of a block)
  function blockSlots(a, b) {
    const out = [];
    const gone = new Set(taken());
    const [lo, hi] = [a.map((v, i) => Math.min(v, b[i])), a.map((v, i) => Math.max(v, b[i]))];
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const s = cubeSlot(i, j, k);
      if (!gone.has(s)) out.push(s);
    }
    return out;
  }

  // Changes from the chisel: any build stops and the box and lines follow
  function cutsChanged() {
    if (building) stage.cancelBuild();
    stopBuild();
    stage.setShapes(shapes());
    paintChisel();
    showAll(true);
  }

  function cut(slots) {
    const [l, w, hh] = sides();
    if (!slots.length) return;
    if (taken().length + slots.length >= l * w * hh) {
      if (!reducedMotion()) sound.low(); // at least one cube stays
      return;
    }
    cuts.push(slots);
    if (!reducedMotion()) sound.click();
    cutsChanged();
  }

  function undo() {
    if (!active || !cuts.length) return;
    cuts.pop();
    cutsChanged();
  }

  function restore() {
    if (!active || !cuts.length) return;
    cuts = [];
    cutsChanged();
  }

  // A new size keeps the cuts that still fall inside the box
  function keepCuts() {
    const [l, w, hh] = sides();
    const L = stage.cubeLimit;
    const inside = (s) => s % L < l && Math.floor(s / L) % L < w && Math.floor(s / (L * L)) < hh;
    cuts = cuts.map((group) => group.filter(inside)).filter((group) => group.length);
    if (taken().length >= l * w * hh) cuts = []; // never an empty box
  }

  // A press on a cube while the chisel is on starts a cut; anywhere else, the
  // box turns as usual
  stage.setGrab((event) => {
    if (!active || !chisel || building) return false;
    const start = stage.pickCube(event.clientX, event.clientY);
    if (!start) return false;
    const area = stage.dragArea;
    area.setPointerCapture(event.pointerId);
    let end = start;
    stage.mark(blockSlots(start, end));
    const move = (e) => {
      if (e.pointerId !== event.pointerId) return;
      const at = stage.pickCube(e.clientX, e.clientY);
      if (at && at.some((v, i) => v !== end[i])) {
        end = at;
        stage.mark(blockSlots(start, end));
      }
    };
    const finish = (e) => {
      if (e.pointerId !== event.pointerId) return;
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerup', finish);
      area.removeEventListener('pointercancel', finish);
      const slots = e.type === 'pointerup' ? blockSlots(start, end) : [];
      stage.mark([]);
      cut(slots);
    };
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerup', finish);
    area.addEventListener('pointercancel', finish);
    return true;
  });

  // While the chisel is on, the cube under the pointer lights up
  stage.dragArea.addEventListener('pointermove', (event) => {
    if (!active || !chisel || building || event.buttons) return;
    const at = stage.pickCube(event.clientX, event.clientY);
    stage.mark(at ? [cubeSlot(...at)] : []);
    stage.dragArea.classList.toggle('is-carving', Boolean(at));
  });
  stage.dragArea.addEventListener('pointerleave', () => {
    if (!chisel) return;
    stage.mark([]);
    stage.dragArea.classList.remove('is-carving');
  });

  function toggleChisel() {
    if (!active || chiselBtn.disabled) return;
    setChisel(!chisel);
  }

  chiselBtn.addEventListener('click', toggleChisel);
  undoBtn.addEventListener('click', undo);
  restoreBtn.addEventListener('click', restore);

  // Turning the box (or a cut) changes which cubes hide
  stage.onHidden(() => {
    if (active) showHiddenNote(true);
  });

  // ---------- Which way the layers go ----------
  // Base (the default) stacks layers up; Side and Front stand them up across
  // the length or the width. Separate layers, layer colors, the build and the
  // Base × Layers lines all follow. The small button shows the choice.

  const layerItems = [2, 0, 1].map((a) => {
    const item = h('button', { class: 'pal-btn', role: 'menuitemradio', 'data-value': String(a), 'aria-checked': String(a === axis) },
      layerIcon(a), h('span', {}, LAYER_NAMES[a]));
    item.addEventListener('click', () => {
      setAxis(a);
      toggleLayerMenu(false);
      layerMenuBtn.focus({ preventScroll: true });
    });
    return item;
  });
  layerMenu.append(...layerItems);

  function paintLayerButton() {
    layerMenuBtn.replaceChildren(layerIcon(axis));
    for (const item of layerItems) item.setAttribute('aria-checked', String(Number(item.dataset.value) === axis));
  }

  let menuTimer = null;
  function toggleLayerMenu(open = layerMenu.hidden) {
    if (open === !layerMenu.hidden) return;
    clearTimeout(menuTimer);
    layerMenuBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      layerMenu.hidden = false;
      requestAnimationFrame(() => layerMenu.classList.add('is-open'));
      (layerItems.find((i) => Number(i.dataset.value) === axis) ?? layerItems[0]).focus({ preventScroll: true });
    } else {
      layerMenu.classList.remove('is-open');
      menuTimer = setTimeout(() => { layerMenu.hidden = true; }, 160);
    }
  }

  function setAxis(next) {
    if (next === axis) return;
    axis = next;
    onLayerAxis(next);
    paintLayerButton();
    if (building) stage.cancelBuild();
    stopBuild();
    lines.setAxis(axis);
    showLayerButton();
    stage.setShapes(shapes());
    showAll(true);
  }

  layerMenuBtn.addEventListener('click', () => toggleLayerMenu());
  document.addEventListener('pointerdown', (event) => {
    if (!layerMenu.hidden && !event.target.closest('[data-layer-split]')) toggleLayerMenu(false);
  });
  layerMenu.addEventListener('keydown', (event) => {
    const i = layerItems.indexOf(document.activeElement);
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move && i >= 0) {
      event.preventDefault();
      event.stopPropagation();
      layerItems[(i + move + layerItems.length) % layerItems.length].focus();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      toggleLayerMenu(false);
      layerMenuBtn.focus();
    }
  });
  paintLayerButton();

  function setLayers(on) {
    layers = on;
    layersBtn.setAttribute('aria-pressed', String(on));
  }

  function setHidden(on) {
    hidden = on;
    hiddenBtn.setAttribute('aria-pressed', String(on));
    lockBtn.disabled = !on;
    if (!on) setLock(false);
  }

  function stopBuild() {
    stopRise();
    stopRise = () => {};
    building = false;
  }

  // ---------- Build ----------

  function onEvent(event) {
    if (!reducedMotion()) stopRise = sound.forBuild(event, stage.style) ?? stopRise;
    if (event.type === 'done' || event.type === 'cancel') stopBuild();
    lines.onBuild(event);
    if (event.type === 'cancel') showHiddenNote(true);
  }

  function build() {
    if (!active) return;
    // A build already running stops first; its 'cancel' must not bring the
    // lines back after they fade below.
    if (building) stage.cancelBuild();
    stopBuild();
    // A build always makes the whole box: the chisel's cuts go
    if (cuts.length) {
      cuts = [];
      setChisel(false);
      paintChisel();
      lines.setTaken(0);
      stage.setShapes(shapes());
    }
    if (hidden) {
      setHidden(false);
      showHiddenNote();
      stage.setShapes(shapes());
    }
    // Every line fades away; they come back in step with the build
    lines.startBuild(sides());
    building = true;
    stage.build({ speed: SPEEDS[getSpeed()] ?? 1, axis, onEvent });
  }

  // ---------- Random and Reset ----------

  // New sides from code: any build stops and the box eases to its new size
  function setSides(next) {
    steppers.forEach((s, i) => s.setValue(next[i], { silent: true }));
    cuts = [];
    paintChisel();
    showLayerButton();
    if (building) stage.cancelBuild();
    stage.setShapes(shapes());
    showAll(true);
  }

  // Mostly small boxes, now and then a big one; never the same box twice in a row
  function randomBox() {
    if (!active) return;
    const before = sides();
    let next;
    for (let i = 0; i < 20; i++) {
      next = randomBuildBox();
      if (!sameBox(next, before)) break;
    }
    setSides(next);
  }

  // Back to one cube, seen from the start view, with the layers together and
  // Hidden cubes off
  function reset() {
    if (!active) return;
    setLayers(false);
    setHidden(false);
    setChisel(false);
    setSides([1, 1, 1]);
    stage.setView('start');
  }

  // ---------- Wiring ----------

  buildBtn.addEventListener('click', build);
  randomBtn.addEventListener('click', randomBox);
  resetBtn.addEventListener('click', reset);
  layersBtn.addEventListener('click', () => toggleLayers());
  hiddenBtn.addEventListener('click', () => toggleHidden());
  lockBtn.addEventListener('click', () => toggleLock());

  function toggleLayers() {
    if (!active || layersBtn.disabled) return;
    setLayers(!layers);
    stage.setShapes(shapes());
  }

  function setLock(on) {
    locked = on;
    lockBtn.setAttribute('aria-pressed', String(on));
    stage.lockHidden(on);
  }

  function toggleLock() {
    if (!active || !hidden) return;
    setLock(!locked);
  }

  function toggleHidden() {
    if (!active) return;
    setHidden(!hidden);
    showHiddenNote();
    stage.setShapes(shapes());
  }

  showLayerButton();
  paintChisel();
  showAll(false);

  return {
    // This mode is now on screen
    enter() {
      active = true;
      showLayerButton();
      stage.setShapes(shapes());
      paintChisel();
      showHiddenNote();
      requestAnimationFrame(lines.fit);
    },
    // Another mode takes over: a build in progress finishes at once
    leave() {
      if (building) stage.cancelBuild();
      toggleLayerMenu(false);
      setChisel(false);
      setLock(false); // other modes' hidden cubes follow the view
      active = false;
      stopBuild();
      showAll(false);
    },
    // A side changed: any build stops, and the box eases to its new size.
    onSides() {
      if (!active) return;
      keepCuts();
      showLayerButton();
      if (building) stage.cancelBuild(); // shows every line through 'cancel'
      stage.setShapes(shapes());
      paintChisel();
      showAll(true);
    },
    // Auto or Solid changed: the chisel works on cubes only
    onDraw() {
      if (active) paintChisel();
    },
    keys: { ' ': build, l: toggleLayers, x: toggleHidden, X: toggleLock, h: toggleHide, r: randomBox, k: toggleChisel, z: undo },
    setUnits: lines.setUnits,
  };
}
