// Build mode: change the sides, run the build, separate the layers, show the
// hidden cubes, and keep the equations in the right column in step.
//
// Equation lines always keep their space (no layout shift); they fade in and
// out. When a side changes, the numbers count to their new values. During a
// build the lines appear in order: the base, a running count of layers, then
// V = l × w × h one step per line, then V = B × h.

import { DURATION, LAYERS_MAX, LAYER_GAP, SPEEDS } from '../config.js';
import { volume, hiddenCount, formatNumber } from '../math.js';
import { tween, reducedMotion } from '../anim.js';
import { readSides, fitWidth } from '../ui.js';
import * as sound from '../sound.js';

const STEPS = ['base', 'layers', 'v1', 'v2', 'v3', 'bh', 'hidden'];
const plural = (n, one, many) => (n === 1 ? one : many);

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
  let timers = [];

  // ---------- The lines ----------

  const counters = new Map(); // every number on screen, by name
  const num = (name) => {
    const el = document.createElement('span');
    el.className = 'n';
    if (!counters.has(name)) counters.set(name, []);
    counters.get(name).push(el);
    return el;
  };
  const word = (name) => {
    const el = document.createElement('span');
    el.dataset.word = name;
    return el;
  };
  const html = (tag, attrs, ...parts) => {
    const el = document.createElement(tag);
    Object.assign(el, attrs);
    for (const part of parts) el.append(part);
    return el;
  };
  const step = (el, name) => {
    el.classList.add('seq');
    el.dataset.step = name;
    return el;
  };

  const mark = html('mark', { className: 'hl' }, num('V'), ' ', word('volume'));
  const hiddenNote = step(html('p', { className: 'note' }), 'hidden');
  const someHidden = html('span', {}, 'From the start view: ', num('seen'), ' cubes you can see, ', num('hid'), ' hidden.');
  const noneHidden = html('span', {}, 'No hidden cubes.');
  hiddenNote.append(someHidden);
  out.replaceChildren(
    html('div', { className: 'out' },
      step(html('p', { className: 'line' }, 'Base: ', num('l'), ' × ', num('w'), ' = ', num('B'), ' ', word('cubes')), 'base'),
      step(html('p', { className: 'line' }, num('B'), ' × ', num('k'), ' ', word('layers'), ' = ', num('Vk')), 'layers')),
    html('div', { className: 'eq-stack' },
      step(html('span', {}, 'V'), 'v1'), step(html('span', {}, '= l × w × h'), 'v1'),
      step(html('span'), 'v2'), step(html('span', {}, '= ', num('l'), ' × ', num('w'), ' × ', num('h')), 'v2'),
      step(html('span'), 'v3'), step(html('span', { className: 'result' }, '= ', mark), 'v3')),
    step(html('p', { className: 'line quiet' }, 'V = B × h = ', num('B'), ' × ', num('h'), ' = ', num('V')), 'bh'),
    hiddenNote,
  );
  const mathLines = out.querySelectorAll('.line, .eq-stack');
  const fit = () => mathLines.forEach(fitWidth);

  // The value each number shows, and its count tween
  const shown = new Map();
  const tweens = new Map();
  function setNumber(name, value, animate) {
    const els = counters.get(name) ?? [];
    tweens.get(name)?.cancel();
    const from = shown.get(name) ?? value;
    shown.set(name, value);
    const paint = (v) => {
      const text = formatNumber(Math.round(v));
      for (const el of els) el.textContent = text;
    };
    if (!animate || from === value) {
      paint(value);
      return;
    }
    tweens.set(name, tween(DURATION.count, (t) => {
      paint(from + (value - from) * t);
      fit();
    }));
  }

  function setWords(values) {
    const units = getUnits();
    const words = {
      cubes: plural(values.B, 'cube', 'cubes'),
      layers: plural(values.k, 'layer', 'layers'),
      volume: plural(values.V, units.volume[0], units.volume[1]),
    };
    for (const el of out.querySelectorAll('[data-word]')) el.textContent = words[el.dataset.word];
  }

  function setValues(values, animate) {
    for (const [name, value] of Object.entries(values)) setNumber(name, value, animate);
    setWords(values);
    fit();
  }

  function valuesFor([l, w, h], k = h) {
    const B = l * w;
    const hid = hiddenCount(l, w, h);
    return { l, w, h, B, k, Vk: B * k, V: volume(l, w, h), seen: volume(l, w, h) - hid, hid };
  }

  function showSteps(names, on = true) {
    for (const el of out.querySelectorAll('.seq')) {
      if (!names.includes(el.dataset.step)) continue;
      el.classList.toggle('is-shown', on);
      el.toggleAttribute('aria-hidden', !on); // screen readers skip lines not shown
    }
  }

  function showHiddenNote() {
    const { hid } = valuesFor(sides());
    hiddenNote.replaceChildren(hid > 0 ? someHidden : noneHidden);
    showSteps(['hidden'], hidden);
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  // Every line showing, numbers counting to the box's values.
  function showAll(animate) {
    clearTimers();
    setValues(valuesFor(sides()), animate);
    showSteps(STEPS.filter((s) => s !== 'hidden'));
    mark.classList.remove('is-off');
    showHiddenNote();
  }

  // ---------- The box ----------

  const sides = () => readSides(sidesBox);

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
    const quiet = reducedMotion();
    const values = valuesFor(sides());
    switch (event.type) {
      case 'land':
        if (!quiet) sound.click();
        break;
      case 'base':
        setValues({ ...values, k: 1, Vk: values.B }, false);
        showSteps(['base']);
        if (!quiet && stage.style === 'solid') sound.thump();
        break;
      case 'rise':
        if (!quiet) stopRise = sound.rise(event.ms);
        break;
      case 'layer':
        setValues({ ...values, k: event.k, Vk: values.B * event.k }, false);
        showSteps(['layers']);
        if (!quiet && stage.style === 'cubes') sound.thump();
        break;
      case 'done': {
        stopBuild();
        setValues(values, false);
        // V = l × w × h, then the numbers, then the answer, one line at a time
        const stagger = quiet ? 0 : 170;
        ['layers', 'v1', 'v2', 'v3'].forEach((name, i) => {
          timers.push(setTimeout(() => showSteps([name]), i * stagger));
        });
        timers.push(setTimeout(() => mark.classList.remove('is-off'), 3 * stagger + (quiet ? 0 : 120)));
        timers.push(setTimeout(() => showSteps(['bh']), 4 * stagger + (quiet ? 0 : 300)));
        break;
      }
      case 'cancel':
        stopBuild();
        showAll(true);
        break;
      default:
    }
  }

  function build() {
    if (!active) return;
    // A build already running stops first; its 'cancel' must not bring the
    // lines back after they fade below.
    if (building) stage.cancelBuild();
    clearTimers();
    stopBuild();
    if (hidden) {
      setHidden(false);
      showHiddenNote();
      stage.setShapes(shapes());
    }
    // Every line fades away; they come back in step with the build
    showSteps(STEPS, false);
    mark.classList.add('is-off');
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

  // A side changed: any build stops, and the box eases to its new size.
  function onSides() {
    if (!active) return;
    showLayerButton();
    if (building) stage.cancelBuild(); // shows every line through 'cancel'
    stage.setShapes(shapes());
    showAll(true);
  }

  showLayerButton();
  showAll(false);

  return {
    // This mode is now on screen
    enter() {
      active = true;
      showLayerButton();
      stage.setShapes(shapes());
      requestAnimationFrame(fit);
    },
    // Another mode takes over: a build in progress finishes at once
    leave() {
      if (building) stage.cancelBuild();
      active = false;
      stopBuild();
      showAll(false);
    },
    onSides,
    build,
    toggleLayers,
    toggleHidden,
    setUnits() {
      setWords(valuesFor(sides()));
      fit();
    },
    fit,
  };
}
