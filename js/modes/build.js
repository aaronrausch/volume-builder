// Build mode: change the sides, run the build, separate the layers, show the
// hidden cubes, and keep the equations in the right column in step.
//
// The right column always keeps its space (no layout shift); its parts fade
// in and out. When a side changes, the numbers count to their new values.
// During a build the Volume card counts every cube as it lands, the base and
// layer lines appear in step, and the highlighter fills the card at the end.

import { LAYERS_MAX, LAYER_GAP, SPEEDS } from '../config.js';
import { volume, hiddenCount, randomBuildBox, sameBox } from '../math.js';
import { reducedMotion } from '../anim.js';
import { readSides, createVolumeLines, card, h, layerIcon, LAYER_NAMES } from '../ui.js';
import * as sound from '../sound.js';

export function createBuildMode({ stage, controls, out, getSpeed, getUnits, layerAxis = 2, onLayerAxis = () => {} }) {
  const sidesBox = controls.querySelector('[data-sides="build"]');
  const layerSplit = controls.querySelector('[data-layer-split]');
  const layersBtn = controls.querySelector('[data-toggle="layers"]');
  const layerMenuBtn = controls.querySelector('[data-action="layer-menu"]');
  const layerMenu = controls.querySelector('.layer-menu');
  const hiddenBtn = controls.querySelector('[data-toggle="hidden"]');
  const buildBtn = controls.querySelector('[data-action="build"]');
  const randomBtn = controls.querySelector('[data-action="random"]');
  const resetBtn = controls.querySelector('[data-action="reset"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];

  let layers = false;
  let axis = [0, 1, 2].includes(layerAxis) ? layerAxis : 2; // the side that counts the layers
  let hidden = false;
  let building = false;
  let active = false;
  let stopRise = () => {};

  // ---------- The lines ----------

  const lines = createVolumeLines(out, getUnits);
  lines.setAxis(axis);
  const r = lines.readout;
  // Hidden cubes: how many show from the start view, and how many hide inside
  out.append(r.step(h('div', { class: 'card-pair' },
    card({ label: 'Seen', value: r.num('seen') }),
    card({ label: 'Hidden', value: r.num('hid'), kind: 'accent' })), 'hidden'));

  const sides = () => readSides(sidesBox);

  function showHiddenNote(animate = false) {
    const [l, w, hh] = sides();
    const hid = hiddenCount(l, w, hh);
    r.set({ seen: volume(l, w, hh) - hid, hid }, animate);
    r.show(['hidden'], hidden);
  }

  // Every line showing, numbers counting to the box's values.
  function showAll(animate) {
    lines.showAll(sides(), animate);
    showHiddenNote(animate);
  }

  // ---------- The box ----------

  function shapes() {
    const size = sides();
    return [{ id: 'main', at: [0, 0, 0], size, labels: size, sep: layers ? LAYER_GAP : 0, layerAxis: axis, ghost: hidden }];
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
    setSides([1, 1, 1]);
    stage.setView('start');
  }

  // ---------- Wiring ----------

  buildBtn.addEventListener('click', build);
  randomBtn.addEventListener('click', randomBox);
  resetBtn.addEventListener('click', reset);
  layersBtn.addEventListener('click', () => toggleLayers());
  hiddenBtn.addEventListener('click', () => toggleHidden());

  function toggleLayers() {
    if (!active || layersBtn.disabled) return;
    setLayers(!layers);
    stage.setShapes(shapes());
  }

  function toggleHidden() {
    if (!active) return;
    setHidden(!hidden);
    showHiddenNote();
    stage.setShapes(shapes());
  }

  showLayerButton();
  showAll(false);

  return {
    // This mode is now on screen
    enter() {
      active = true;
      showLayerButton();
      stage.setShapes(shapes());
      requestAnimationFrame(lines.fit);
    },
    // Another mode takes over: a build in progress finishes at once
    leave() {
      if (building) stage.cancelBuild();
      toggleLayerMenu(false);
      active = false;
      stopBuild();
      showAll(false);
    },
    // A side changed: any build stops, and the box eases to its new size.
    onSides() {
      if (!active) return;
      showLayerButton();
      if (building) stage.cancelBuild(); // shows every line through 'cancel'
      stage.setShapes(shapes());
      showAll(true);
    },
    keys: { ' ': build, l: toggleLayers, x: toggleHidden, r: randomBox },
    setUnits: lines.setUnits,
  };
}
