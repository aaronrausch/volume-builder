// Predict mode: a box appears already built, the class predicts its volume,
// then Reveal rebuilds it with the full build animation and the equations.
//
// Hide: "Total only" shows the side lengths and puts "?" in the equations.
// "Everything" also turns the side labels and fields into "?", so the class
// counts from the picture. Big boxes (drawn as solids) leave it out.

import { CUBE_LIMIT, DEFAULTS, DIFFICULTY, SPEEDS, TIMER_TICKS } from '../config.js';
import { randomBox, sameBox } from '../math.js';
import { onFrame, reducedMotion } from '../anim.js';
import { readSides, createVolumeLines, initSegmented } from '../ui.js';
import * as sound from '../sound.js';

export function createPredictMode({ stage, controls, out, timerEl, getSpeed, getUnits, getDifficulty }) {
  const sidesBox = controls.querySelector('[data-sides="predict"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];
  const randomBtn = controls.querySelector('[data-action="random"]');
  const revealBtn = controls.querySelector('[data-action="reveal"]');
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'total', () => cover());
  const timer = createTimer(timerEl, controls.querySelector('[data-action="timer"]'));
  initSegmented(controls.querySelector('[data-seg="timer"]'), String(DEFAULTS.timer), (value) => timer.setLength(Number(value)));

  const lines = createVolumeLines(out, getUnits);
  let revealed = false;
  let building = false;
  let active = false;
  let stopRise = () => {};

  const sides = () => readSides(sidesBox);
  // Big boxes show as solids, too many cubes to count, so "Everything" is left out
  const isBig = () => sides().some((v) => v > CUBE_LIMIT);
  const hideAll = () => hideSeg.value === 'all' && !revealed;

  function shapes() {
    const size = sides();
    return [{ id: 'main', at: [0, 0, 0], size, labels: hideAll() ? ['?', '?', '?'] : size }];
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
    if (big && hideSeg.value === 'all') hideSeg.set('total');
    revealed = false;
    steppers.forEach((s) => s.setHidden(hideSeg.value === 'all'));
    lines.showAll(sides(), false);
    lines.mask(true);
    if (active) stage.setShapes(shapes());
  }

  function onEvent(event) {
    if (!reducedMotion()) stopRise = sound.forBuild(event, stage.style) ?? stopRise;
    // The numbers come back while their lines are faded out
    if (event.type === 'base' || event.type === 'cancel') lines.mask(false);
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
    revealed = true;
    steppers.forEach((s) => s.setHidden(false));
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

  // H: switch between "Total only" and "Everything"
  function toggleHide() {
    if (!active || isBig()) return;
    hideSeg.set(hideSeg.value === 'all' ? 'total' : 'all');
    cover();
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
    keys: { ' ': reveal, r: newBox, h: toggleHide, t: () => timer.toggle() },
    setUnits: lines.setUnits,
  };
}

// The countdown on the stage: a ring that empties smoothly, with the seconds
// in the middle. A soft tick in each of the last seconds, a chime at zero. It
// never reveals the answer by itself.
function createTimer(el, button) {
  const ring = el.querySelector('.timer-ring');
  const num = el.querySelector('.timer-num');
  let length = DEFAULTS.timer;
  let startedAt = 0;
  let lastSecond = null;
  let stopFrames = null;

  function paint(left) {
    // Reduce motion: the ring steps once a second instead of gliding
    const shown = reducedMotion() ? Math.ceil(left) : left;
    ring.style.strokeDashoffset = String(-(1 - shown / length));
    const second = Math.ceil(left - 1e-6);
    num.textContent = String(second);
    return second;
  }

  function setState(state) {
    el.classList.toggle('is-running', state === 'running');
    el.classList.toggle('is-done', state === 'done');
    button.textContent = state === 'running' ? 'Stop' : 'Start';
    button.setAttribute('aria-pressed', String(state === 'running'));
  }

  function frame(now) {
    const left = Math.max(0, length - (now - startedAt) / 1000);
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

  button.addEventListener('click', () => toggle());
  function toggle() {
    if (stopFrames) stop();
    else start();
  }

  stop();
  return {
    toggle,
    stop,
    setLength(seconds) {
      length = seconds;
      stop();
    },
  };
}
