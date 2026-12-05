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
import { readSides, createVolumeLines, card, h } from '../ui.js';
import * as sound from '../sound.js';

export function createBuildMode({ stage, controls, out, getSpeed, getUnits }) {
  const sidesBox = controls.querySelector('[data-sides="build"]');
  const layersBtn = controls.querySelector('[data-toggle="layers"]');
  const hiddenBtn = controls.querySelector('[data-toggle="hidden"]');
  const buildBtn = controls.querySelector('[data-action="build"]');
  const randomBtn = controls.querySelector('[data-action="random"]');
  const resetBtn = controls.querySelector('[data-action="reset"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];

  let layers = false;
  let hidden = false;
  let building = false;
  let active = false;
  let stopRise = () => {};

  // ---------- The lines ----------

  const lines = createVolumeLines(out, getUnits);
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
    return [{ id: 'main', at: [0, 0, 0], size, labels: size, sep: layers ? LAYER_GAP : 0, ghost: hidden }];
  }

  function showLayerButton() {
    const tooTall = sides()[2] > LAYERS_MAX;
    if (tooTall && layers) setLayers(false);
    layersBtn.classList.toggle('is-gone', tooTall);
    layersBtn.disabled = tooTall;
  }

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
    stage.build({ speed: SPEEDS[getSpeed()] ?? 1, onEvent });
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
