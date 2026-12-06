// Predict mode: a box appears already built, the class predicts its volume,
// then Reveal rebuilds it with the full build animation and the equations.
//
// Hide, as in every mode: before Reveal the volume always reads "?".
// Nothing: Reveal shows it all. Answer: the volume stays "?" after Reveal
// too, so the class finishes the multiplication. All: the side labels and
// fields read "?" as well, and the working stays folded away, so the class
// counts from the picture. H hides (as last chosen) or shows. Big boxes
// (solids, too many cubes to count) leave All out.

import { CUBE_LIMIT, DEFAULTS, DIFFICULTY, SPEEDS, TIMER_TICKS } from '../config.js';
import { randomBox, sameBox } from '../math.js';
import { onFrame, reducedMotion } from '../anim.js';
import { readSides, createVolumeLines, initSegmented } from '../ui.js';
import * as sound from '../sound.js';
import { createFlash } from '../flash.js';

export function createPredictMode({ stage, controls, out, timer, getSpeed, getUnits, getDifficulty }) {
  const sidesBox = controls.querySelector('[data-sides="predict"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];
  const randomBtn = controls.querySelector('[data-action="random"]');
  const revealBtn = controls.querySelector('[data-action="reveal"]');
  let lastHide = 'all';
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'none', (value) => setHide(value));
  timer.addControls(controls);
  // Flash: the box shows for a moment, then hides; after a Reveal it starts over
  const flash = createFlash(controls.querySelector('[data-action="flash"]'), {
    onShow: () => { if (revealed || building) cover(); },
  });

  const lines = createVolumeLines(out, getUnits, { ask: 'What is the volume?' });
  let revealed = false;
  let building = false;
  let active = false;
  let stopRise = () => {};

  const sides = () => readSides(sidesBox);
  // Big boxes show as solids, too many cubes to count, so All is left out
  const isBig = () => sides().some((v) => v > CUBE_LIMIT);
  const hideAll = () => hideSeg.value === 'all';
  const labels = (size = sides()) => (hideAll() ? ['?', '?', '?'] : size);

  function shapes() {
    const size = sides();
    return [{ id: 'main', at: [0, 0, 0], size, labels: labels(size) }];
  }

  function setHide(value) {
    if (value === 'all' && isBig()) value = 'answer';
    if (value !== 'none') lastHide = value;
    hideSeg.set(value);
    lines.setHide(value);
    if (!revealed) {
      cover();
      return;
    }
    // After Reveal: hide or show in place
    steppers.forEach((s) => s.setHidden(hideAll()));
    stage.setLabels('main', labels());
    if (!building) lines.showAll(sides(), true);
  }

  function stopBuild() {
    stopRise();
    stopRise = () => {};
    building = false;
  }

  // Before Reveal: the box is built, and the numbers are hidden as Hide says.
  function cover() {
    if (building) stage.cancelBuild();
    stopBuild();
    const big = isBig();
    hideSeg.setDisabled('all', big);
    if (big && hideAll()) {
      hideSeg.set('answer');
      lines.setHide('answer');
    }
    revealed = false;
    steppers.forEach((s) => s.setHidden(hideAll()));
    lines.showAll(sides(), false);
    lines.mask(true);
    if (active) stage.setShapes(shapes());
  }

  function onEvent(event) {
    if (!reducedMotion()) stopRise = sound.forBuild(event, stage.style) ?? stopRise;
    if (event.type === 'done' || event.type === 'cancel') stopBuild();
    lines.onBuild(event, () => {
      if (event.type === 'done' && !reducedMotion()) sound.chime();
    });
  }

  function reveal() {
    if (!active) return;
    if (building) stage.cancelBuild();
    stopBuild();
    timer.stop();
    flash.clear();
    revealed = true;
    stage.setShapes(shapes());
    lines.startBuild(sides());
    building = true;
    stage.build({ speed: SPEEDS[getSpeed()] ?? 1, onEvent });
  }

  // A new box from the difficulty menu, never the same one twice in a row.
  function newBox() {
    if (!active) return;
    const { min, max } = DIFFICULTY[getDifficulty()];
    const before = sides();
    let next;
    for (let i = 0; i < 20; i++) {
      next = randomBox(min, max);
      if (!sameBox(next, before)) break;
    }
    steppers.forEach((s, i) => s.setValue(next[i], { silent: true }));
    timer.stop();
    cover();
  }

  // H: hide (as last chosen) or show
  function toggleHide() {
    if (active) setHide(hideSeg.value === 'none' ? lastHide : 'none');
  }

  randomBtn.addEventListener('click', newBox);
  revealBtn.addEventListener('click', reveal);

  cover();

  return {
    enter() {
      active = true;
      stage.setShapes(shapes());
      requestAnimationFrame(lines.fit);
    },
    leave() {
      if (building) stage.cancelBuild();
      stopBuild();
      timer.stop();
      flash.clear();
      active = false;
    },
    // A side typed in by hand is a new box to predict
    onSides() {
      if (active) cover();
    },
    // A new difficulty deals a new box at once
    onDifficulty() {
      newBox();
    },
    keys: { ' ': reveal, r: newBox, h: toggleHide, t: () => timer.toggle(), f: () => active && flash.show() },
    stopTimer: () => timer.stop(),
    setUnits: lines.setUnits,
  };
}

// The countdown on the stage: a stopwatch with one segment per second around
// its face and the time in the middle (0:30). Segments go out clockwise from
// the top, each fading through its second. A soft tick in each of the last
// seconds, a chime at zero. It never reveals the answer by itself.
const SVG_NS = 'http://www.w3.org/2000/svg';
const CENTER = [100, 118];
const RADIUS = 79;

// The arc for segment i of n, clockwise from the top, with a small gap
function segmentPath(i, n) {
  const step = (2 * Math.PI) / n;
  const gap = Math.min(step * 0.3, 0.09);
  const a0 = i * step + gap / 2;
  const a1 = (i + 1) * step - gap / 2;
  const at = (a) => `${(CENTER[0] + RADIUS * Math.sin(a)).toFixed(2)} ${(CENTER[1] - RADIUS * Math.cos(a)).toFixed(2)}`;
  return `M${at(a0)} A${RADIUS} ${RADIUS} 0 0 1 ${at(a1)}`;
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// One stopwatch for both Predicts (one box, or Composite): each has its own
// Start button and length choice, kept in step.
export function createTimer(el) {
  const buttons = [];
  const lengthSegs = [];
  const segs = el.querySelector('.timer-segs');
  const track = el.querySelector('.timer-track');
  const num = el.querySelector('.timer-num');
  let length = DEFAULTS.timer;
  let paths = [];
  let startedAt = 0;
  let lastSecond = null;
  let stopFrames = null;

  function makeSegments() {
    const make = (i) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', segmentPath(i, length));
      return path;
    };
    paths = Array.from({ length }, (_, i) => make(i));
    segs.replaceChildren(...paths);
    track.replaceChildren(...Array.from({ length }, (_, i) => make(i)));
  }

  function paint(left) {
    const gone = length - left; // seconds used up
    paths.forEach((path, i) => {
      // The segment for the second now passing fades out through it (or,
      // with reduce motion, goes out all at once)
      const fade = reducedMotion() ? (i < Math.floor(gone + 1e-6) ? 0 : 1) : Math.min(1, Math.max(0, i + 1 - gone));
      path.style.opacity = fade >= 1 ? '' : String(fade);
    });
    const second = Math.ceil(left - 1e-6);
    num.textContent = clock(second);
    el.classList.toggle('is-ending', stopFrames !== null && second <= TIMER_TICKS && second > 0);
    return second;
  }

  function setState(state) {
    el.classList.toggle('is-running', state === 'running');
    el.classList.toggle('is-done', state === 'done');
    if (state !== 'running') el.classList.remove('is-ending');
    for (const button of buttons) {
      button.textContent = state === 'running' ? 'Stop' : 'Start';
      button.setAttribute('aria-pressed', String(state === 'running'));
    }
  }

  // The stopwatch keeps real time, even through a stalled frame
  function frame() {
    const left = Math.max(0, length - (performance.now() - startedAt) / 1000);
    const second = paint(left);
    if (second !== lastSecond) {
      lastSecond = second;
      if (second >= 1 && second <= TIMER_TICKS) sound.tick();
    }
    if (left <= 0) {
      stopFrames?.();
      stopFrames = null;
      setState('done');
      sound.chime();
    }
  }

  function start() {
    startedAt = performance.now();
    lastSecond = length;
    setState('running');
    stopFrames = onFrame(frame);
  }

  // Stops and goes back to full
  function stop() {
    stopFrames?.();
    stopFrames = null;
    setState('idle');
    paint(length);
  }

  function toggle() {
    if (stopFrames) stop();
    else start();
  }

  makeSegments();
  stop();
  function setLength(seconds) {
    length = seconds;
    for (const seg of lengthSegs) if (seg.value !== String(seconds)) seg.set(String(seconds));
    makeSegments();
    stop();
  }
  return {
    toggle,
    stop,
    setLength,
    // A pane's Start button and 15 / 30 / 60 choice
    addControls(pane) {
      const button = pane.querySelector('[data-action="timer"]');
      buttons.push(button);
      button.addEventListener('click', () => toggle());
      lengthSegs.push(initSegmented(pane.querySelector('[data-seg="timer"]'), String(length), (value) => setLength(Number(value))));
      setState(stopFrames ? 'running' : 'idle');
    },
  };
}
