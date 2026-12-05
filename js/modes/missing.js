// Missing side: the class sees a volume and two side lengths, and finds the
// third. Before Reveal the stage shows one slice (the face made by the two
// known sides) and a "?" arrow along the missing direction, with no outline
// of the whole box, so nobody can count to the answer. Reveal stacks slices
// along that direction while a running count climbs to the volume.

import { DEFAULTS, DIFFICULTY, SPEEDS } from '../config.js';
import { randomBox, randomInt, sameBox, skipCount } from '../math.js';
import { reducedMotion } from '../anim.js';
import { h, readSides, createReadout, answerMark, initSegmented, plural } from '../ui.js';
import * as sound from '../sound.js';

const AXES = { length: 0, width: 1, height: 2 };

export function createMissingMode({ stage, controls, out, getSpeed, getUnits, getDifficulty }) {
  const sidesBox = controls.querySelector('[data-sides="missing"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];
  const newBtn = controls.querySelector('[data-action="new-problem"]');
  const revealBtn = controls.querySelector('[data-action="reveal"]');
  // Clicking the chosen side again hides it again (after a Reveal, that's how
  // a problem set by hand gets its "?")
  const whichSeg = initSegmented(controls.querySelector('[data-seg="which"]'), DEFAULTS.missingWhich, (value) => {
    axis = pickAxis(value);
    cover();
  }, { repeat: true });

  // ---------- The lines ----------

  const r = createReadout(out, getUnits);
  const mark = answerMark(r.num('m'), ' ', r.word((v, u) => plural(v.m, ...u.side)));
  const count = r.step(h('p', { class: 'line quiet' }), 'count');
  out.append(
    h('div', { class: 'out' },
      h('p', { class: 'line' }, 'V = ', r.num('V'), ' ', r.word((v, u) => plural(v.V, ...u.volume))),
      r.step(h('p', { class: 'line' }, r.word((v) => (v.axis === 2 ? 'Base' : 'Layer')), ': ',
        r.num('s1'), ' × ', r.num('s2'), ' = ', r.num('S'), ' ', r.word((v) => plural(v.S, 'cube', 'cubes'))), 'slice'),
      count),
    h('div', { class: 'out' },
      r.step(h('p', { class: 'eq' }, r.num('V'), ' ÷ ', r.num('S'), ' = ', r.num('m')), 'div'),
      r.step(h('p', { class: 'result' }, 'Missing side: ', mark), 'answer')),
  );

  let axis = pickAxis(DEFAULTS.missingWhich);
  let revealed = false;
  let growing = false;
  let active = false;
  let timers = [];
  let stopRise = () => {};

  function pickAxis(which) {
    return which === 'random' ? randomInt(0, 2) : AXES[which];
  }

  const sides = () => readSides(sidesBox);

  function values() {
    const s = sides();
    const [s1, s2] = s.filter((_, i) => i !== axis);
    return { axis, V: s[0] * s[1] * s[2], s1, s2, S: s1 * s2, m: s[axis] };
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  function stopGrow() {
    stopRise();
    stopRise = () => {};
    growing = false;
  }

  // ---------- The stage ----------

  // Before Reveal: one slice and the "?" arrow. After: the whole box.
  function scene() {
    const s = sides();
    if (revealed) return { shapes: [{ id: 'main', at: [0, 0, 0], size: s, labels: s }] };
    const size = s.map((v, i) => (i === axis ? 1 : v));
    const labels = s.map((v, i) => (i === axis ? null : v));
    // The arrow starts just off the slice's face and points the way it grows
    const center = [size[0] / 2, size[2] / 2, size[1] / 2];
    const extent = [size[0], size[2], size[1]];
    const dir = [[1, 0, 0], [0, 0, 1], [0, 1, 0]][axis];
    const at = center.map((c, i) => c + dir[i] * (extent[i] / 2 + 0.15));
    return { shapes: [{ id: 'main', at: [0, 0, 0], size, labels }], arrow: { at, dir } };
  }

  function showStage() {
    const { shapes, arrow } = scene();
    stage.setShapes(shapes, { arrow });
  }

  // The finished lines, after a Reveal
  function showRevealed(animate) {
    clearTimers();
    const v = values();
    r.set(v, animate);
    count.textContent = skipCount(v.S, v.m);
    r.show(true);
    mark.classList.remove('is-off');
  }

  // Before Reveal: the volume, the known sides, and a "?" for the missing one
  function cover() {
    if (growing) stage.cancelBuild();
    stopGrow();
    clearTimers();
    revealed = false;
    steppers.forEach((s, i) => s.setHidden(i === axis));
    r.set(values());
    r.show(true, false);
    mark.classList.add('is-off');
    if (active) showStage();
  }

  // ---------- Reveal ----------

  function onEvent(event) {
    const quiet = reducedMotion();
    const v = values();
    const labels = sides();
    if (event.type === 'rise') {
      if (!quiet) stopRise = sound.rise(event.ms);
    } else if (event.type === 'slice') {
      count.textContent = skipCount(v.S, event.k);
      r.fit();
      stage.setLabels('main', labels.map((x, i) => (i === axis ? event.k : x)));
      if (!quiet && stage.style === 'cubes') sound.thump();
    } else if (event.type === 'done') {
      stopGrow();
      // Then the division, and the answer gets the highlighter
      const stagger = quiet ? 0 : 170;
      timers.push(setTimeout(() => r.show(['div']), stagger));
      timers.push(setTimeout(() => r.show(['answer']), 2 * stagger));
      timers.push(setTimeout(() => {
        mark.classList.remove('is-off');
        if (!quiet) sound.chime();
      }, 2 * stagger + (quiet ? 0 : 120)));
    } else if (event.type === 'cancel') {
      stopGrow();
      stage.setLabels('main', labels);
      showRevealed(true);
    }
  }

  function reveal() {
    if (!active) return;
    if (growing) stage.cancelBuild();
    stopGrow();
    clearTimers();
    revealed = true;
    steppers.forEach((s) => s.setHidden(false));
    const s = sides();
    const v = values();
    // The whole box, its missing side counting up as the slices stack
    stage.setShapes([{ id: 'main', at: [0, 0, 0], size: s, labels: s.map((x, i) => (i === axis ? 1 : x)) }]);
    r.set(v);
    r.show(['div', 'answer'], false);
    mark.classList.add('is-off');
    count.textContent = skipCount(v.S, 1);
    r.show(['slice', 'count']);
    r.fit();
    growing = true;
    stage.grow({ axis, speed: SPEEDS[getSpeed()] ?? 1, onEvent });
  }

  // A new problem from the difficulty menu, never the same one twice in a row
  function newProblem() {
    if (!active) return;
    const { min, max } = DIFFICULTY[getDifficulty()];
    const before = sides();
    let next;
    for (let i = 0; i < 20; i++) {
      next = randomBox(min, max);
      if (!sameBox(next, before)) break;
    }
    steppers.forEach((s, i) => s.setValue(next[i], { silent: true }));
    axis = pickAxis(whichSeg.value);
    cover();
  }

  newBtn.addEventListener('click', newProblem);
  revealBtn.addEventListener('click', reveal);

  cover();

  return {
    enter() {
      active = true;
      showStage();
      requestAnimationFrame(r.fit);
    },
    leave() {
      if (growing) stage.cancelBuild();
      stopGrow();
      active = false;
    },
    // Before Reveal, a known side changes the slice and the volume. After,
    // the whole box and every line follow.
    onSides() {
      if (!active) return;
      if (growing) stage.cancelBuild();
      if (revealed) {
        showStage();
        showRevealed(true);
      } else {
        r.set(values(), true);
        showStage();
      }
    },
    onDifficulty() {
      newProblem();
    },
    keys: { ' ': reveal, r: newProblem },
    setUnits: r.refresh,
  };
}
