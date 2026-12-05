// Composite mode: two boxes joined into one shape. Box A uses the normal
// colors and Box B the highlight colors, each with a large "A" or "B" label.
// B attaches to A's right, back or top. Split slides B away and back. Build
// builds A, then B.

import { BUILD, DEFAULTS, MAX_SIDE, SPEEDS } from '../config.js';
import { buildTimeline } from '../math.js';
import { reducedMotion } from '../anim.js';
import { h, readSides, createReadout, answerMark, initSegmented, plural } from '../ui.js';
import * as sound from '../sound.js';

const chip = (name) => h('span', { class: `chip ${name.toLowerCase()}`, 'aria-label': `Box ${name}` }, name);

export function createCompositeMode({ stage, controls, out, getSpeed, getUnits }) {
  const grid = controls.querySelector('[data-sides-ab]');
  // In page order: A length, B length, A width, B width, A height, B height
  const steppers = [...grid.querySelectorAll('.stepper')];
  const buildBtn = controls.querySelector('[data-action="build"]');
  const splitBtn = controls.querySelector('[data-toggle="split"]');
  const attachSeg = initSegmented(controls.querySelector('[data-seg="attach"]'), DEFAULTS.composite.attach, () => onAttach());

  // ---------- The lines ----------

  const r = createReadout(out, getUnits);
  const mark = answerMark(r.num('V'), ' ', r.word((v, u) => plural(v.V, ...u.volume)));
  out.append(
    h('div', { class: 'out' },
      r.step(h('p', { class: 'line' }, chip('A'), r.num('la'), ' × ', r.num('wa'), ' × ', r.num('ha'), ' = ', r.num('Va')), 'a'),
      r.step(h('p', { class: 'line' }, chip('B'), r.num('lb'), ' × ', r.num('wb'), ' × ', r.num('hb'), ' = ', r.num('Vb')), 'b')),
    h('div', { class: 'eq-stack' },
      r.step(h('span', {}, 'Total'), 'total'), r.step(h('span', {}, '= ', r.num('Va'), ' + ', r.num('Vb')), 'total'),
      r.step(h('span'), 'sum'), r.step(h('span', { class: 'result' }, '= ', mark), 'sum')),
  );
  const STEPS = ['a', 'b', 'total', 'sum'];

  let split = false;
  let building = false;
  let active = false;
  let timers = [];
  let stops = [];

  function boxes() {
    const v = readSides(grid);
    return [[v[0], v[2], v[4]], [v[1], v[3], v[5]]];
  }

  function values() {
    const [[la, wa, ha], [lb, wb, hb]] = boxes();
    const Va = la * wa * ha;
    const Vb = lb * wb * hb;
    return { la, wa, ha, Va, lb, wb, hb, Vb, V: Va + Vb };
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  function showAll(animate) {
    clearTimers();
    r.set(values(), animate);
    r.show(STEPS);
    mark.classList.remove('is-off');
  }

  // ---------- The shape ----------

  // On top, B can't be longer or wider than A, so nothing hangs over the edge
  function fitB() {
    const [a] = boxes();
    const top = attachSeg.value === 'top';
    steppers[1].setMax(top ? a[0] : MAX_SIDE);
    steppers[3].setMax(top ? a[1] : MAX_SIDE);
  }

  function shapes() {
    const [a, b] = boxes();
    const attach = attachSeg.value;
    // Right: on the floor against A's right face, lined up with A's front edge.
    // Back: on the floor against A's back face, lined up with A's left edge.
    // Top: on A, lined up with A's back-left corner.
    const at = { right: [a[0], 0, a[1] - b[1]], back: [0, 0, -b[1]], top: [0, a[2], 0] }[attach];
    if (split) {
      // 1.5 units apart, more for big boxes so the gap stays clear
      const gap = Math.max(1.5, 0.1 * Math.max(...a, ...b));
      const away = { right: [1, 0, 0], back: [0, 0, -1], top: [0, 1, 0] }[attach];
      for (let i = 0; i < 3; i++) at[i] += away[i] * gap;
    }
    return [
      { id: 'main', at: [0, 0, 0], size: a, tag: 'A' },
      { id: 'b', at, size: b, colors: 'highlight', tag: 'B' },
    ];
  }

  function stopBuild() {
    for (const stop of stops) stop();
    stops = [];
    building = false;
  }

  // Ends a build early: both boxes finish at once
  function cancel() {
    if (!building) return;
    building = false;
    stage.cancelBuild('main');
    stage.cancelBuild('b');
    stopBuild();
  }

  // ---------- Build ----------

  function build() {
    if (!active) return;
    cancel();
    clearTimers();
    r.show(STEPS, false);
    mark.classList.add('is-off');
    stage.setShapes(shapes());
    const style = stage.style;
    const [a, b] = boxes();
    const planA = buildTimeline(a, style);
    const planB = buildTimeline(b, style);
    // B starts as A's last layer lands. Together they stay within the usual
    // time for one build, so they speed up a little when both are long.
    const wait = planA.total - BUILD.end - planB.lead;
    const total = wait + planB.total;
    const speed = (SPEEDS[getSpeed()] ?? 1) * Math.min(1, BUILD.maxSeconds / total);
    const quiet = reducedMotion();
    const onEvent = (name) => (event) => {
      if (!quiet) {
        const stop = sound.forBuild(event, style);
        if (stop) stops.push(stop);
      }
      if (event.type === 'cancel') {
        if (building) cancel();
        showAll(true);
      } else if (event.type === 'done') {
        r.set(values());
        r.show([name]);
        if (name === 'b') {
          building = false;
          // Then the total, and the answer gets the highlighter
          const stagger = quiet ? 0 : 170;
          timers.push(setTimeout(() => r.show(['total']), stagger));
          timers.push(setTimeout(() => r.show(['sum']), 2 * stagger));
          timers.push(setTimeout(() => mark.classList.remove('is-off'), 2 * stagger + (quiet ? 0 : 120)));
        }
      }
    };
    building = true;
    stage.build({ id: 'main', speed, onEvent: onEvent('a') });
    stage.build({ id: 'b', speed, wait, onEvent: onEvent('b') });
  }

  // ---------- Wiring ----------

  function update(animate = true) {
    if (!active) return;
    cancel();
    fitB();
    stage.setShapes(shapes());
    showAll(animate);
  }

  function onAttach() {
    update();
  }

  function toggleSplit() {
    if (!active) return;
    split = !split;
    splitBtn.setAttribute('aria-pressed', String(split));
    splitBtn.textContent = split ? 'Join' : 'Split';
    update();
  }

  buildBtn.addEventListener('click', build);
  splitBtn.addEventListener('click', toggleSplit);

  fitB();
  showAll(false);

  return {
    enter() {
      active = true;
      fitB();
      stage.setShapes(shapes());
      requestAnimationFrame(r.fit);
    },
    leave() {
      cancel();
      active = false;
      showAll(false);
    },
    onSides() {
      update();
    },
    keys: { ' ': build, l: toggleSplit },
    setUnits: r.refresh,
  };
}
