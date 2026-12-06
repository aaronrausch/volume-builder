// Flash mode: quick images. The box is hidden from the start, so the class
// never sees it set up. Flash (Space) shows it for the chosen time, then
// hides it; Show and Hide (H) keep it up as long as the teacher likes. While
// it is a picture to count from, it has no side labels. Reveal builds it
// again with its sides and the working, as in Solve. New box (R) deals
// another, hidden at once. There are no side fields: on the projector they
// would give the box away. *(Added 2026-12-06.)*

import { DIFFICULTY, SPEEDS } from '../config.js';
import { randomBox, sameBox } from '../math.js';
import { reducedMotion } from '../anim.js';
import { createVolumeLines, initSegmented } from '../ui.js';
import * as sound from '../sound.js';
import { createFlash } from '../flash.js';

// The time choices and the shared setting (each Flash pane has its own buttons)
export function flashControls(controls, { getSeconds, setSeconds }) {
  const seconds = initSegmented(controls.querySelector('[data-seg="flash-time"]'), String(getSeconds()), (v) => setSeconds(Number(v)));
  return {
    sync: () => seconds.set(String(getSeconds())),
    ms: () => getSeconds() * 1000,
  };
}

export function createFlashMode({ stage, controls, out, getSpeed, getUnits, getDifficulty, getSeconds, setSeconds }) {
  const time = flashControls(controls, { getSeconds, setSeconds });
  const lines = createVolumeLines(out, getUnits, { ask: 'How many cubes?' });
  let box = randomBox(DIFFICULTY[getDifficulty()].min, DIFFICULTY[getDifficulty()].max);
  let revealed = false;
  let building = false;
  let active = false;
  let stopRise = () => {};

  const cover = createFlash({
    flashBtn: controls.querySelector('[data-action="flash"]'),
    showBtn: controls.querySelector('[data-action="show"]'),
    getMs: time.ms,
    // A flash after Reveal starts the box over: a picture again, no answer
    onFlash: () => { if (revealed || building) reset(); },
  });

  const shapes = () => [{ id: 'main', at: [0, 0, 0], size: box, labels: revealed ? box : null }];

  function stopBuild() {
    if (building) stage.cancelBuild();
    stopRise();
    stopRise = () => {};
    building = false;
  }

  // The box as a picture to count from: no labels, the volume "?"
  function reset() {
    stopBuild();
    revealed = false;
    lines.showAll(box, false);
    lines.mask(true);
    if (active) stage.setShapes(shapes());
  }

  function newBox() {
    if (!active) return;
    const { min, max } = DIFFICULTY[getDifficulty()];
    const before = box;
    for (let i = 0; i < 20; i++) {
      box = randomBox(min, max);
      if (!sameBox(box, before)) break;
    }
    cover.hide(true); // hidden at once, before it changes
    reset();
  }

  function onEvent(event) {
    if (!reducedMotion()) stopRise = sound.forBuild(event, stage.style) ?? stopRise;
    if (event.type === 'done' || event.type === 'cancel') {
      stopRise = () => {};
      building = false;
    }
    lines.onBuild(event, () => {
      if (event.type === 'done' && !reducedMotion()) sound.chime();
    });
  }

  function reveal() {
    if (!active) return;
    stopBuild();
    cover.show();
    revealed = true;
    stage.setShapes(shapes());
    lines.startBuild(box);
    building = true;
    stage.build({ speed: SPEEDS[getSpeed()] ?? 1, onEvent });
  }

  controls.querySelector('[data-action="random"]').addEventListener('click', newBox);
  controls.querySelector('[data-action="reveal"]').addEventListener('click', reveal);
  reset();

  return {
    enter() {
      active = true;
      time.sync();
      cover.hide(true);
      reset();
      requestAnimationFrame(lines.fit);
    },
    leave() {
      stopBuild();
      cover.clear();
      active = false;
    },
    onSides() {},
    onDifficulty: newBox,
    syncTime: time.sync,
    keys: { ' ': () => active && cover.flash(), h: () => active && cover.toggle(), r: newBox, a: reveal },
    setUnits: lines.setUnits,
  };
}
