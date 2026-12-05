// Build mode: change the sides, run the build, separate the layers, show the
// hidden cubes, and keep the equations in the right column in step.
//
// Equation lines always keep their space (no layout shift); they fade in and
// out. When a side changes, the numbers count to their new values. During a
// build the lines appear in order: the base, a running count of layers, then
// V = l × w × h one step per line, then V = B × h.

import { LAYERS_MAX, LAYER_GAP, SPEEDS } from '../config.js';
import { volume, hiddenCount } from '../math.js';
import { reducedMotion } from '../anim.js';
import { readSides, createVolumeLines, h } from '../ui.js';
import * as sound from '../sound.js';

export function createBuildMode({ stage, controls, out, getSpeed, getUnits }) {
  const sidesBox = controls.querySelector('[data-sides="build"]');
  const layersBtn = controls.querySelector('[data-toggle="layers"]');
  const hiddenBtn = controls.querySelector('[data-toggle="hidden"]');
  const buildBtn = controls.querySelector('[data-action="build"]');

  let layers = false;
  let hidden = false;
  let building = false;
  let active = false;
  let stopRise = () => {};

  // ---------- The lines ----------

  const lines = createVolumeLines(out, getUnits);
  const r = lines.readout;
  const someHidden = h('span', {}, 'From the start view: ', r.num('seen'), ' cubes you can see, ', r.num('hid'), ' hidden.');
  const noneHidden = h('span', {}, 'No hidden cubes.');
  const hiddenNote = r.step(h('p', { class: 'note' }, someHidden), 'hidden');
  out.append(hiddenNote);

  const sides = () => readSides(sidesBox);

  function showHiddenNote(animate = false) {
    const [l, w, hh] = sides();
    const hid = hiddenCount(l, w, hh);
    r.set({ seen: volume(l, w, hh) - hid, hid }, animate);
    hiddenNote.replaceChildren(hid > 0 ? someHidden : noneHidden);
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

  // ---------- Wiring ----------

  buildBtn.addEventListener('click', build);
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
    keys: { ' ': build, l: toggleLayers, x: toggleHidden },
    setUnits: lines.setUnits,
  };
}
