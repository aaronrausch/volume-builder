// Composite: shapes made of up to three boxes, A, B and C, joined on any side
// or cut out of A. The Composite toggle turns it on in Build, Predict and
// Missing side; each has its own panel here. The shapes themselves (placing,
// checking, random shapes) live in composite.js.
//
// Box A uses the box colors, B the partner colors and C the third colors,
// each with a large A, B or C tag on the stage. A cut-out shows as a
// see-through ghost of the piece taken away, in its notch.

import { BUILD, DIFFICULTY, MAX_SIDE, SPEEDS } from '../config.js';
import { buildTimeline } from '../math.js';
import { tween, reducedMotion } from '../anim.js';
import { h, readSides, createReadout, initSegmented, plural, prompt, workRow, card, DIMS } from '../ui.js';
import { placeParts, compositeVolume, sizeLimits, isValid, findSpot, randomComposite, otherSplit, TAGS } from '../composite.js';
import * as sound from '../sound.js';
import { createFlash } from '../flash.js';
import { flashControls } from './flash.js';

const IDS = ['main', 'b', 'c'];
const COLORS = ['normal', 'highlight', 'third'];
const AWAY = { right: [1, 0, 0], left: [-1, 0, 0], back: [0, 0, -1], front: [0, 0, 1], top: [0, 1, 0] };
const vol = ([l, w, hh]) => l * w * hh;
const copy = (boxes) => boxes.map((b) => ({ ...b, size: [...b.size] }));
const chip = (i, cut = false) => h('span', { class: `chip ${TAGS[i].toLowerCase()}${cut ? ' cut' : ''}`, 'aria-label': `Box ${TAGS[i]}` }, TAGS[i]);

export const START_BOXES = [{ size: [4, 3, 2] }, { size: [2, 3, 4], to: 0, face: 'right', slide: 'start', cut: false }];

// ---------- What the stage draws ----------

// cut: how many cut-outs are taken out of A so far (all of them, unless a
// build is under way); a taken-out piece shows as a ghost in its notch,
// except the one numbered solid, which shows in its own color just before it
// goes. split: B and C stand apart from A, along the side they join (a
// cut-out lifts out of its notch).
export function stageShapes(boxes, { split = false, cut = Infinity, solid = -1 } = {}) {
  const parts = placeParts(boxes);
  let n = 0;
  const rank = parts.map((p) => (p.cut ? n++ : -1));
  const gap = Math.max(1.5, 0.1 * Math.max(...parts.flatMap((p) => p.size)));
  const moved = parts.map(() => [0, 0, 0]);
  if (split) {
    parts.forEach((p, i) => {
      if (i === 0) return;
      const base = p.cut ? [0, 0, 0] : moved[p.to];
      moved[i] = base.map((v, k) => v + AWAY[p.face][k] * gap);
    });
  }
  const notches = parts.filter((p, i) => p.cut && rank[i] < cut).map((p) => ({ at: p.at, size: p.size }));
  return parts.flatMap((p, i) => {
    if (p.cut && rank[i] >= cut) return [];
    return [{
      id: IDS[i], at: p.at.map((v, k) => v + moved[i][k]), size: p.size, colors: COLORS[i], tag: p.tag,
      holes: i === 0 ? notches : undefined, cut: p.cut, ghost: p.cut && rank[i] !== solid,
    }];
  });
}

// Another way (W): the same shape split into other boxes (otherSplit in
// composite.js), with its own working and the same total. The button is off
// when there is no other way in three boxes or fewer.
function createOtherWay(button, onToggle) {
  let other = null;
  const self = {
    get boxes() { return other; },
    // A new shape: back to its own boxes
    reset(boxes) {
      other = null;
      button.setAttribute('aria-pressed', 'false');
      button.disabled = !otherSplit(boxes);
    },
    toggle(boxes) {
      other = other ? null : otherSplit(boxes);
      button.setAttribute('aria-pressed', String(Boolean(other)));
      onToggle();
    },
  };
  return self;
}

// Builds the shape on the stage: A, then each joined box as the one before
// lands, then each cut-out: its cubes take its own color, then turn to a
// ghost, taken away. onPart(i) as box i is done, onDone() at the end.
// Returns { cancel() }.
function runBuild({ stage, boxes, speed, onPart, onDone }) {
  const parts = placeParts(boxes);
  const joined = parts.map((_, i) => i).filter((i) => !parts[i].cut);
  const cuts = parts.map((_, i) => i).filter((i) => parts[i].cut);
  stage.setShapes(stageShapes(boxes, { cut: 0 }));
  const style = stage.style;
  const plans = joined.map((i) => buildTimeline(parts[i].size, style));
  const waits = [];
  let wait = 0;
  plans.forEach((plan, k) => {
    waits.push(wait);
    wait += plan.total - BUILD.end - (plans[k + 1]?.lead ?? 0);
  });
  const total = waits[waits.length - 1] + plans[plans.length - 1].total;
  const k = (SPEEDS[speed] ?? 1) * Math.min(1, BUILD.maxSeconds / total);
  const quiet = reducedMotion();
  let stops = [];
  let left = joined.length;
  let over = false;
  const later = [];
  // Steps after the builds run on the playback clock, so Pause holds them too
  const after = (ms, fn) => later.push(tween(quiet ? 0 : ms, () => {}, { play: true, onDone: () => { if (!over) fn(); } }));

  function finish() {
    over = true;
    for (const stop of stops) stop();
    stops = [];
    onDone();
  }

  function cutAway(n) {
    if (n >= cuts.length) {
      finish();
      return;
    }
    // The cut-out's cubes take its own color in A's place...
    stage.setShapes(stageShapes(boxes, { cut: n + 1, solid: n }), { animate: false });
    if (!quiet) sound.thump();
    after(650, () => {
      // ...then go to a ghost: taken away
      stage.setShapes(stageShapes(boxes, { cut: n + 1 }));
      if (!quiet) sound.low();
      onPart(cuts[n]);
      after(450, () => cutAway(n + 1));
    });
  }

  joined.forEach((i, n) => {
    stage.build({
      id: IDS[i],
      speed: k,
      wait: waits[n],
      onEvent(event) {
        if (over) return;
        if (!quiet) {
          const stop = sound.forBuild(event, style);
          if (stop) stops.push(stop);
        }
        if (event.type === 'done') {
          onPart(i);
          left -= 1;
          if (left === 0) {
            if (cuts.length) after(300, () => cutAway(0));
            else finish();
          }
        } else if (event.type === 'cancel') {
          cancel();
        }
      },
    });
  });

  function cancel() {
    if (over) return;
    over = true;
    for (const t of later) t.cancel();
    for (const stop of stops) stop();
    stops = [];
    for (const i of joined) stage.cancelBuild(IDS[i]);
    onDone(true);
  }
  return { cancel, get over() { return over; } };
}

// ---------- The lines on the right ----------

// The total card, then one line per box: A 4 × 3 × 2 = 24. Rebuilt when the
// shape gains or loses a box, or a box turns into a cut-out.
function createCompositeLines(out, getUnits, { ask }) {
  let r = null;
  let answer = null;
  let key = '';
  let values = {};
  // Hide, as in every mode: 'none', 'answer' (the total reads "?") or 'all'
  // (the boxes' lines and the sum fold away too, leaving the question and
  // the "?" total, so the class counts from the picture)
  let hide = 'none';
  const veiled = (boxes) => (hide === 'none' ? [] : ['V', ...(hide === 'all' ? boxes.map((_, i) => `V${i}`) : [])]);
  const lineSteps = (boxes) => boxes.map((_, i) => `b${i}`);

  function valuesFor(boxes) {
    const v = {};
    boxes.forEach((b, i) => {
      [v[`l${i}`], v[`w${i}`], v[`h${i}`]] = b.size;
      v[`V${i}`] = vol(b.size);
    });
    v.V = compositeVolume(placeParts(boxes));
    return v;
  }

  function render(boxes) {
    const next = boxes.map((b) => (b.cut ? 'c' : 'j')).join('');
    if (next === key) return false;
    key = next;
    out.replaceChildren();
    r = createReadout(out, getUnits);
    // Total = 24 + 24 − 6, a + for each box joined and a − for each cut out
    const sum = [];
    boxes.forEach((b, i) => {
      if (i > 0) sum.push(b.cut ? ' − ' : ' + ');
      sum.push(r.num(`V${i}`));
    });
    answer = card({ label: 'Total', value: r.num('V'), unit: r.word((v, u) => plural(v.V, ...u.volume)), work: sum, kind: 'answer is-off' });
    r.step(answer.querySelector('.card-work'), 'sum');
    r.step(answer.querySelector('.card-value'), 'total');
    out.append(
      prompt(ask),
      answer,
      h('div', { class: 'work-list' }, ...boxes.map((b, i) => r.step(
        workRow(null, chip(i, b.cut), r.side(`l${i}`, 0), ' × ', r.side(`w${i}`, 1), ' × ', r.side(`h${i}`, 2), ' = ', r.num(`V${i}`)),
        `b${i}`,
      ))),
    );
    r.set(values);
    requestAnimationFrame(r.fit);
    return true;
  }

  const steps = (boxes) => [...boxes.map((_, i) => `b${i}`), 'sum', 'total'];

  return {
    // Everything showing, counting to this shape's numbers
    showAll(boxes, animate) {
      const fresh = render(boxes);
      values = valuesFor(boxes);
      r.mask(false);
      r.veil(veiled(boxes));
      r.set(values, animate && !fresh);
      r.show(steps(boxes));
      if (hide === 'all') r.show([...lineSteps(boxes), 'sum'], false);
      answer.classList.toggle('is-off', hide !== 'none'); // a hidden total stays an empty, dashed card
    },
    // Hide (see above); call showAll (or cover) after, unless a build is running
    setHide(next, boxes) {
      hide = next;
      r?.veil(veiled(boxes));
    },
    // Solve before Reveal: the boxes' sides show, every volume reads "?".
    // With All, the boxes' lines fold away too: only the question and the
    // "?" total, so the class counts from the picture.
    cover(boxes) {
      render(boxes);
      values = valuesFor(boxes);
      r.mask(false);
      r.set(values);
      r.show(true, false);
      r.show([...(hide === 'all' ? [] : lineSteps(boxes)), 'total']);
      for (const el of out.querySelectorAll('.work-list .n:not(.len):not(.wid):not(.hgt), .card-value .n')) el.textContent = '?';
      answer.classList.add('is-off');
    },
    // A build starts: the lines fade away
    start(boxes) {
      render(boxes);
      values = valuesFor(boxes);
      r.veil(veiled(boxes));
      r.set(values);
      r.show(true, false);
      answer.classList.add('is-off');
    },
    // Box i is in place: its line appears (unless Hide is All)
    part(i) {
      r.set(values);
      r.show([`b${i}`], hide !== 'all');
    },
    // Then the sum, and the highlighter fills the card
    end(boxes, onAnswer) {
      const quiet = reducedMotion();
      const stagger = quiet ? 0 : 170;
      r.show(lineSteps(boxes), hide !== 'all'); // in case Hide changed during the build
      setTimeout(() => r.show(['sum'], hide !== 'all'), stagger);
      setTimeout(() => r.show(['total']), 2 * stagger);
      setTimeout(() => {
        answer.classList.toggle('is-off', hide !== 'none');
        onAnswer?.();
      }, 2 * stagger + (quiet ? 0 : 120));
    },
    fit: () => r?.fit(),
    setUnits: () => r?.refresh(),
  };
}

// ---------- The box editor (Build) ----------

// Tabs for A, B and C (+ adds C), the selected box's sides, and how it
// joins: on which box, which side, and where along it; or cut out of A.
// Choices that would make boxes overlap are turned off.
function createComposer(root, { onChange }) {
  const tabs = [...root.querySelectorAll('[data-box]')];
  const sidesBox = root.querySelector('[data-sides="composer"]');
  const steppers = [...sidesBox.querySelectorAll('.stepper')];
  const joinBox = root.querySelector('.join');
  const toField = root.querySelector('.to-field');
  const removeBtn = root.querySelector('[data-action="remove"]');
  const slideButtons = [...root.querySelectorAll('[data-seg="slide"] button')];
  const SLIDE_WORDS = {
    right: ['Front', 'Middle', 'Back'], left: ['Front', 'Middle', 'Back'],
    back: ['Left', 'Middle', 'Right'], front: ['Left', 'Middle', 'Right'],
    top: ['Back', 'Middle', 'Front'],
  };
  let boxes = copy(START_BOXES);
  let sel = 0;

  const howSeg = initSegmented(root.querySelector('[data-seg="how"]'), 'join', (v) => change({ cut: v === 'cut' }));
  const toSeg = initSegmented(root.querySelector('[data-seg="to"]'), '0', (v) => change({ to: Number(v) }));
  const faceSeg = initSegmented(root.querySelector('[data-seg="face"]'), 'right', (v) => change({ face: v }));
  const slideSeg = initSegmented(root.querySelector('[data-seg="slide"]'), 'start', (v) => change({ slide: v }));

  // A cut-out fits inside A and leaves a notch: it can match A on one side,
  // but a cut as long and as tall as A (say) would only leave a smaller box
  function fitCut(next, i) {
    const a = next[0].size;
    const size = next[i].size.map((v, k) => Math.min(v, a[k]));
    const full = () => [0, 1, 2].filter((k) => size[k] === a[k] && a[k] > 1);
    while (full().length > 1) {
      const k = full().reduce((m, j) => (size[j] > size[m] ? j : m));
      size[k] -= 1;
    }
    if (size.every((v, k) => v === a[k])) {
      const k = size.indexOf(Math.max(...size));
      size[k] = Math.max(1, size[k] - 1);
    }
    next[i].size = size;
  }

  // Sides that are too big for their box shrink, and boxes that would
  // overlap move to the first free spot. Returns the sound shape, or null.
  function settle(next, first) {
    for (let i = 1; i < next.length; i++) {
      if (next[i].cut) fitCut(next, i);
      if (!next[i].cut && next[next[i].to]?.cut) next[i].to = 0;
      const limits = sizeLimits(next, i, MAX_SIDE);
      next[i].size = next[i].size.map((v, k) => Math.min(v, limits[k]));
    }
    if (isValid(next)) return next;
    const order = [first, ...next.map((_, i) => i).filter((i) => i > 0 && i !== first)].filter((i) => i > 0);
    for (const i of order) {
      const spot = findSpot(next, i);
      if (spot) Object.assign(next[i], spot);
      if (isValid(next)) return next;
    }
    return null;
  }

  function change(patch) {
    const next = copy(boxes);
    Object.assign(next[sel], patch);
    const done = settle(next, sel);
    if (done) boxes = done;
    show();
    onChange();
  }

  function onSides() {
    const next = copy(boxes);
    next[sel].size = readSides(sidesBox);
    const done = settle(next, sel);
    if (done) boxes = done;
    show();
    onChange();
  }

  function select(i) {
    if (i === 2 && boxes.length < 3) {
      // + C: a small box in the first free spot
      for (const size of [[2, 2, 2], [1, 1, 1]]) {
        const next = [...copy(boxes), { size, to: 0, face: 'left', slide: 'start', cut: false }];
        const spot = findSpot(next, 2);
        if (spot) {
          Object.assign(next[2], spot);
          boxes = next;
          break;
        }
      }
      if (boxes.length < 3) return;
      onChange();
    }
    sel = i;
    show();
  }

  function remove() {
    if (boxes.length < 3) return;
    boxes = boxes.slice(0, 2);
    sel = 1;
    show();
    onChange();
  }

  // Is the selected box sound with this patch (after settling sizes)?
  const works = (patch) => {
    const next = copy(boxes);
    Object.assign(next[sel], patch);
    for (let i = 1; i < next.length; i++) if (next[i].cut) fitCut(next, i);
    return isValid(next);
  };

  // The panel shows the selected box
  function show() {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === sel));
      tab.classList.toggle('is-empty', i >= boxes.length);
      tab.querySelector('.chip').classList.toggle('cut', Boolean(boxes[i]?.cut));
    });
    const box = boxes[sel];
    const limits = sizeLimits(boxes, sel, MAX_SIDE);
    steppers.forEach((s, k) => {
      s.setMax(limits[k]);
      s.setValue(box.size[k], { silent: true });
    });
    joinBox.classList.toggle('is-off', sel === 0);
    if (sel === 0) return;
    howSeg.set(box.cut ? 'cut' : 'join');
    toField.classList.toggle('is-off', sel < 2 || box.cut);
    toSeg.set(String(box.to ?? 0));
    toSeg.setDisabled('1', Boolean(boxes[1].cut));
    faceSeg.set(box.face);
    slideSeg.set(box.slide);
    SLIDE_WORDS[box.face].forEach((word, k) => { slideButtons[k].textContent = word; });
    slideSeg.set(box.slide, false);
    // Turn off the choices that can't work
    for (const face of ['right', 'left', 'back', 'front', 'top']) {
      faceSeg.setDisabled(face, face !== box.face && !['start', 'middle', 'end'].some((slide) => works({ face, slide })));
    }
    for (const slide of ['start', 'middle', 'end']) slideSeg.setDisabled(slide, slide !== box.slide && !works({ slide }));
    howSeg.setDisabled('cut', !box.cut && (boxes.some((b, i) => i !== sel && b.to === sel && !b.cut && i > sel)));
    removeBtn.hidden = sel !== 2;
  }

  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));
  removeBtn.addEventListener('click', remove);
  show();

  return {
    get boxes() { return boxes; },
    set(next) {
      boxes = copy(next);
      sel = Math.min(sel, boxes.length - 1);
      show();
    },
    onSides,
    // Tab cycles through the boxes' tabs from the keyboard (left to the browser)
    show,
  };
}

// ---------- Build ----------

export function createCompositeBuild({ stage, controls, out, getSpeed, getUnits }) {
  const buildBtn = controls.querySelector('[data-action="build"]');
  const splitBtn = controls.querySelector('[data-toggle="split"]');
  const randomBtn = controls.querySelector('[data-action="random"]');
  const resetBtn = controls.querySelector('[data-action="reset"]');
  const lines = createCompositeLines(out, getUnits, { ask: 'What is the total volume?' });
  const otherBtn = controls.querySelector('[data-toggle="other"]');
  const other = createOtherWay(otherBtn, () => update());
  // A change to the boxes shows them as made, not split another way
  const composer = createComposer(controls.querySelector('[data-composer]'), { onChange: () => { other.reset(composer.boxes); update(); } });
  // Hide: Nothing, Total or All; H hides (as last chosen) or shows
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'none', (value) => setHide(value));
  let lastHide = 'all';
  let split = false;
  let run = null;
  let active = false;

  // The boxes on show: as made, or split another way
  const shown = () => other.boxes ?? composer.boxes;
  const shapes = () => stageShapes(shown(), { split });

  function stopRun() {
    run?.cancel();
    run = null;
  }

  function update(animate = true) {
    if (!active) return;
    stopRun();
    stage.setShapes(shapes());
    lines.showAll(shown(), animate);
  }

  function build() {
    if (!active) return;
    stopRun();
    if (split) setSplit(false, false);
    const boxes = shown();
    lines.start(boxes);
    run = runBuild({
      stage,
      boxes,
      speed: getSpeed(),
      onPart: (i) => lines.part(i),
      onDone: (cancelled) => {
        run = null;
        if (cancelled) {
          stage.setShapes(shapes());
          lines.showAll(boxes, true);
        } else {
          lines.end(boxes, () => { if (!reducedMotion()) sound.chime(); });
        }
      },
    });
  }

  function setHide(value) {
    if (value !== 'none') lastHide = value;
    hideSeg.set(value);
    lines.setHide(value, shown());
    if (active && !run) lines.showAll(shown(), false);
  }
  function toggleHide() {
    if (active) setHide(hideSeg.value === 'none' ? lastHide : 'none');
  }

  function setSplit(on, redraw = true) {
    split = on;
    splitBtn.setAttribute('aria-pressed', String(split));
    splitBtn.textContent = split ? 'Join' : 'Split';
    if (redraw) update();
  }

  function random() {
    if (!active) return;
    let next;
    const before = JSON.stringify(composer.boxes);
    for (let i = 0; i < 10; i++) {
      next = randomComposite(Math.random, { min: 1, max: 6 });
      if (JSON.stringify(next) !== before) break;
    }
    composer.set(next);
    other.reset(next);
    update();
  }

  buildBtn.addEventListener('click', build);
  otherBtn.addEventListener('click', () => other.toggle(composer.boxes));
  other.reset(composer.boxes);
  splitBtn.addEventListener('click', () => setSplit(!split));
  randomBtn.addEventListener('click', random);
  resetBtn.addEventListener('click', () => {
    composer.set(START_BOXES);
    other.reset(START_BOXES);
    if (split) setSplit(false, false);
    update();
    stage.setView('start');
  });

  return {
    enter() {
      active = true;
      stage.setShapes(shapes());
      lines.showAll(shown(), false);
      requestAnimationFrame(lines.fit);
    },
    leave() {
      stopRun();
      active = false;
    },
    onSides(event) {
      if (!active || !controls.contains(event.target)) return;
      composer.onSides();
    },
    keys: { ' ': build, l: () => active && setSplit(!split), r: random, h: toggleHide, w: () => active && !otherBtn.disabled && other.toggle(composer.boxes) },
    setUnits: lines.setUnits,
  };
}

// ---------- Predict ----------

export function createCompositePredict({ stage, controls, out, timer, getSpeed, getUnits, getDifficulty }) {
  const revealBtn = controls.querySelector('[data-action="reveal"]');
  const randomBtn = controls.querySelector('[data-action="random"]');
  const kindSeg = initSegmented(controls.querySelector('[data-seg="kind"]'), 'any', () => newShape());
  // Split pulls the boxes apart (L); Reveal joins them again
  const splitBtn = controls.querySelector('[data-toggle="split"]');
  let split = false;
  // Hide, as in every mode: Nothing, Answer (the total stays "?" after
  // Reveal) or All (the boxes' lines stay folded away too, so the class
  // counts from the picture). H hides (as last chosen) or shows.
  let lastHide = 'all';
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'none', (value) => setHide(value));
  timer.addControls(controls);
  let revealed = false;
  const lines = createCompositeLines(out, getUnits, { ask: 'What is the total volume?' });
  let dealt = getDifficulty(); // the difficulty this shape was dealt at
  let boxes = randomComposite(Math.random, DIFFICULTY[dealt], 'any');
  let run = null;
  let active = false;
  // Another way (W): the same shape split into other boxes, before or after
  // Reveal; after, its working shows at once, to the same total
  const otherBtn = controls.querySelector('[data-toggle="other"]');
  const other = createOtherWay(otherBtn, () => {
    if (!revealed) {
      cover();
      return;
    }
    stopRun();
    if (active) stage.setShapes(stageShapes(shown(), { split }));
    lines.showAll(shown(), true);
  });
  const shown = () => other.boxes ?? boxes;

  function stopRun() {
    run?.cancel();
    run = null;
  }

  function cover() {
    stopRun();
    revealed = false;
    lines.cover(shown());
    if (active) stage.setShapes(stageShapes(shown(), { split }));
  }

  function setSplit(on) {
    split = on;
    splitBtn.setAttribute('aria-pressed', String(split));
    splitBtn.textContent = split ? 'Join' : 'Split';
    if (active && !run) stage.setShapes(stageShapes(shown(), { split }));
  }

  function newShape() {
    if (!active) return;
    const before = JSON.stringify(boxes);
    dealt = getDifficulty();
    for (let i = 0; i < 10; i++) {
      boxes = randomComposite(Math.random, DIFFICULTY[dealt], kindSeg.value);
      if (JSON.stringify(boxes) !== before) break;
    }
    other.reset(boxes);
    timer.stop();
    cover();
  }

  function reveal() {
    if (!active) return;
    stopRun();
    timer.stop();
    revealed = true;
    if (split) setSplit(false);
    const now = shown();
    lines.start(now);
    run = runBuild({
      stage,
      boxes: now,
      speed: getSpeed(),
      onPart: (i) => lines.part(i),
      onDone: (cancelled) => {
        run = null;
        if (cancelled) lines.showAll(now, true);
        else lines.end(now, () => { if (!reducedMotion()) sound.chime(); });
      },
    });
  }

  function setHide(value) {
    if (value !== 'none') lastHide = value;
    hideSeg.set(value);
    lines.setHide(value, shown());
    if (!revealed) cover();
    else if (!run) lines.showAll(shown(), true);
  }
  // H: hide (as last chosen) or show
  function toggleHide() {
    if (active) setHide(hideSeg.value === 'none' ? lastHide : 'none');
  }

  revealBtn.addEventListener('click', reveal);
  randomBtn.addEventListener('click', newShape);
  splitBtn.addEventListener('click', () => setSplit(!split));
  otherBtn.addEventListener('click', () => other.toggle(boxes));
  other.reset(boxes);
  cover();

  return {
    enter() {
      active = true;
      // The difficulty changed in another mode: a new shape to match
      if (dealt !== getDifficulty()) newShape();
      else stage.setShapes(stageShapes(shown(), { split }));
      requestAnimationFrame(lines.fit);
    },
    leave() {
      stopRun();
      timer.stop();
      active = false;
      cover();
    },
    onSides() {},
    onDifficulty: newShape,
    keys: { ' ': reveal, r: newShape, h: toggleHide, l: () => active && setSplit(!split), t: () => timer.toggle(),
      w: () => active && !otherBtn.disabled && other.toggle(boxes) },
    stopTimer: () => timer.stop(),
    setUnits: lines.setUnits,
  };
}

// ---------- Flash ----------

// Flash mode with Composite on: the shape is hidden from the start; Flash
// shows it for the chosen time, Show and Hide keep it up. While it is a
// picture to count from, every box is in A's colors with no tags and no
// cut-out ghosts, so the class decides for itself how to split it. Reveal
// builds it in its boxes' colors with the working; then Split and Another
// way show other ways to see it. *(Added 2026-12-06.)*
export function createCompositeFlash({ stage, controls, out, getSpeed, getUnits, getDifficulty, getSeconds, setSeconds }) {
  const time = flashControls(controls, { getSeconds, setSeconds });
  const kindSeg = initSegmented(controls.querySelector('[data-seg="kind"]'), 'any', () => newShape());
  const splitBtn = controls.querySelector('[data-toggle="split"]');
  const otherBtn = controls.querySelector('[data-toggle="other"]');
  const lines = createCompositeLines(out, getUnits, { ask: 'How many cubes?' });
  let dealt = getDifficulty();
  let boxes = randomComposite(Math.random, DIFFICULTY[dealt], 'any');
  let revealed = false;
  let split = false;
  let run = null;
  let active = false;
  const other = createOtherWay(otherBtn, () => {
    if (!revealed) return;
    stopRun();
    if (active) stage.setShapes(stageShapes(shown(), { split }));
    lines.showAll(shown(), true);
  });
  const shown = () => other.boxes ?? boxes;

  const cover = createFlash({
    flashBtn: controls.querySelector('[data-action="flash"]'),
    showBtn: controls.querySelector('[data-action="show"]'),
    getMs: time.ms,
    onFlash: () => { if (revealed) reset(); },
  });

  // One shape in one color: no tags, no ghosts of the cut-outs
  const picture = () => stageShapes(boxes).filter((s) => !s.cut).map((s) => ({ ...s, colors: 'normal', tag: null }));

  function stopRun() {
    run?.cancel();
    run = null;
  }

  // Split and Another way wait for Reveal: the class splits it first
  function setRevealed(on) {
    revealed = on;
    splitBtn.disabled = !on;
    if (!on) {
      split = false;
      splitBtn.setAttribute('aria-pressed', 'false');
      splitBtn.textContent = 'Split';
      other.reset(boxes);
    }
    otherBtn.disabled = !on || !otherSplit(boxes);
  }

  function reset() {
    stopRun();
    setRevealed(false);
    lines.setHide('all', boxes);
    lines.cover(boxes);
    if (active) stage.setShapes(picture());
  }

  function newShape() {
    if (!active) return;
    const before = JSON.stringify(boxes);
    dealt = getDifficulty();
    for (let i = 0; i < 10; i++) {
      boxes = randomComposite(Math.random, DIFFICULTY[dealt], kindSeg.value);
      if (JSON.stringify(boxes) !== before) break;
    }
    cover.hide(true);
    reset();
  }

  function reveal() {
    if (!active) return;
    stopRun();
    cover.show();
    setRevealed(true);
    if (split) setSplit(false);
    const now = shown();
    lines.setHide('none', now);
    lines.start(now);
    run = runBuild({
      stage,
      boxes: now,
      speed: getSpeed(),
      onPart: (i) => lines.part(i),
      onDone: (cancelled) => {
        run = null;
        if (cancelled) lines.showAll(now, true);
        else lines.end(now, () => { if (!reducedMotion()) sound.chime(); });
      },
    });
  }

  function setSplit(on) {
    if (!revealed) return;
    split = on;
    splitBtn.setAttribute('aria-pressed', String(split));
    splitBtn.textContent = split ? 'Join' : 'Split';
    if (active && !run) stage.setShapes(stageShapes(shown(), { split }));
  }

  controls.querySelector('[data-action="random"]').addEventListener('click', newShape);
  controls.querySelector('[data-action="reveal"]').addEventListener('click', reveal);
  splitBtn.addEventListener('click', () => setSplit(!split));
  otherBtn.addEventListener('click', () => other.toggle(boxes));
  reset();

  return {
    enter() {
      active = true;
      time.sync();
      cover.hide(true);
      if (dealt !== getDifficulty()) newShape();
      else reset();
      requestAnimationFrame(lines.fit);
    },
    leave() {
      stopRun();
      cover.clear();
      active = false;
    },
    onSides() {},
    onDifficulty: newShape,
    syncTime: time.sync,
    keys: {
      ' ': () => active && cover.flash(), h: () => active && cover.toggle(), r: newShape, a: reveal,
      l: () => active && setSplit(!split), w: () => active && !otherBtn.disabled && other.toggle(boxes),
    },
    setUnits: lines.setUnits,
  };
}

// ---------- Missing side ----------

// The total is given, and every side but one. Reveal works the missing
// box's volume out from the total, then the side from the volume.
export function createCompositeMissing({ stage, controls, out, getSpeed, getUnits, getDifficulty }) {
  const revealBtn = controls.querySelector('[data-action="reveal"]');
  const newBtn = controls.querySelector('[data-action="new-problem"]');
  const kindSeg = initSegmented(controls.querySelector('[data-seg="kind"]'), 'any', () => newProblem());
  // Split pulls the boxes apart (L); Reveal joins them again
  const splitBtn = controls.querySelector('[data-toggle="split"]');
  let split = false;
  // Hide: Nothing, Answer (the missing side stays "?" after Reveal) or All
  // (the working stays hidden too: the box builds and the class counts)
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'none', (value) => setHide(value));
  let lastHide = 'all';
  let revealed = false; // the steps are out (a reveal has finished)
  let dealt = getDifficulty();
  let problem = makeProblem(DIFFICULTY[dealt], 'any');
  let r = null;
  let answer = null;
  let active = false;
  let buildRun = null;
  let stopSound = () => {};
  let timers = [];

  function makeProblem(range, kind) {
    const boxes = randomComposite(Math.random, range, kind);
    const box = Math.floor(Math.random() * boxes.length);
    const axis = Math.floor(Math.random() * 3);
    return { boxes, box, axis };
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  // The lines: the total (given), one line per box with "?" for the missing
  // side and its box's volume, then the two steps that find it
  function render() {
    const { boxes, box: m, axis } = problem;
    const parts = placeParts(boxes);
    const total = compositeVolume(parts);
    const sign = (i) => (i === 0 || !boxes[i].cut ? 1 : -1);
    out.replaceChildren();
    r = createReadout(out, getUnits);
    const given = createReadout(out, getUnits);
    const values = { total, Vm: vol(boxes[m].size), side: boxes[m].size[axis] };
    answer = card({ label: 'Total', value: given.num('total'), unit: given.word((v, u) => plural(v.total, ...u.volume)), kind: 'given' });
    const rows = boxes.map((b, i) => {
      const sides = b.size.map((v, k) => {
        if (i === m && k === axis) return r.side('side', k);
        values[`s${i}${k}`] = v;
        return given.side(`s${i}${k}`, k);
      });
      values[`V${i}`] = vol(b.size);
      const V = i === m ? r.num('Vm') : given.num(`V${i}`);
      return workRow(null, chip(i, b.cut), sides[0], ' × ', sides[1], ' × ', sides[2], ' = ', V);
    });
    // The missing box's volume from the total: take away the other boxes
    // joined, add back the ones cut out (or the other way round for a cut-out)
    const others = boxes.map((_, i) => i).filter((i) => i !== m);
    const fromTotal = sign(m) > 0
      ? [given.num('total'), ...others.flatMap((i) => [sign(i) > 0 ? ' − ' : ' + ', given.num(`V${i}`)])]
      : [...others.flatMap((i, n) => [n === 0 ? '' : sign(i) > 0 ? ' + ' : ' − ', given.num(`V${i}`)]), ' − ', given.num('total')];
    const [p, q] = [0, 1, 2].filter((k) => k !== axis);
    values[`p`] = boxes[m].size[p];
    values[`q`] = boxes[m].size[q];
    out.append(
      prompt('What is the missing side?'),
      answer,
      h('div', { class: 'work-list' }, ...rows,
        r.step(workRow(h('span', {}, 'Box ', chip(m, boxes[m].cut)), ...fromTotal, ' = ', r.num('Vm')), 'vol'),
        r.step(workRow(null, r.num('Vm'), ' ÷ (', given.side('p', p), ' × ', given.side('q', q), ') = ', r.side('side', axis)), 'side')),
    );
    given.set(values);
    r.set(values);
    r.mask(true);
    requestAnimationFrame(() => { r.fit(); given.fit(); });
  }

  function cover() {
    stopReveal();
    revealed = false;
    render();
    if (active) stage.setShapes(stageShapes(problem.boxes, { split }));
  }

  function setSplit(on) {
    split = on;
    splitBtn.setAttribute('aria-pressed', String(split));
    splitBtn.textContent = split ? 'Join' : 'Split';
    if (active && !buildRun) stage.setShapes(stageShapes(problem.boxes, { split }));
  }

  // After a reveal: the two steps, as far as Hide allows
  function showSteps(stagger = 0) {
    revealed = true;
    const hide = hideSeg.value;
    r.veil(hide === 'answer' ? ['side'] : []);
    r.mask(hide === 'all');
    if (hide === 'all') {
      r.show(['vol', 'side'], false);
      return;
    }
    r.show(['vol']);
    if (stagger) timers.push(setTimeout(() => r.show(['side']), stagger));
    else r.show(['side']);
  }

  function setHide(value) {
    if (value !== 'none') lastHide = value;
    hideSeg.set(value);
    if (revealed) showSteps();
  }
  function toggleHide() {
    if (active) setHide(hideSeg.value === 'none' ? lastHide : 'none');
  }

  function stopReveal() {
    clearTimers();
    buildRun?.cancel?.();
    buildRun = null;
    stopSound();
    stopSound = () => {};
  }

  function newProblem() {
    if (!active) return;
    const before = JSON.stringify(problem.boxes);
    dealt = getDifficulty();
    for (let i = 0; i < 10; i++) {
      problem = makeProblem(DIFFICULTY[dealt], kindSeg.value);
      if (JSON.stringify(problem.boxes) !== before) break;
    }
    cover();
  }

  // The box with the missing side builds again, then the steps appear
  function reveal() {
    if (!active) return;
    stopReveal();
    render();
    if (split) setSplit(false);
    stage.setShapes(stageShapes(problem.boxes));
    const quiet = reducedMotion();
    const stagger = quiet ? 0 : 420;
    const finish = () => {
      showSteps(stagger);
      timers.push(setTimeout(() => { if (!quiet) sound.chime(); }, stagger + 120));
    };
    buildRun = stage.build({
      id: IDS[problem.box],
      speed: SPEEDS[getSpeed()] ?? 1,
      onEvent(event) {
        if (!quiet) stopSound = sound.forBuild(event, stage.style) ?? stopSound;
        if (event.type === 'done' || event.type === 'cancel') {
          buildRun = null;
          finish();
        }
      },
    });
    if (!buildRun) finish();
  }

  revealBtn.addEventListener('click', reveal);
  newBtn.addEventListener('click', newProblem);
  splitBtn.addEventListener('click', () => setSplit(!split));
  render();

  return {
    enter() {
      active = true;
      if (dealt !== getDifficulty()) newProblem();
      else stage.setShapes(stageShapes(problem.boxes, { split }));
      requestAnimationFrame(() => r.fit());
    },
    leave() {
      stopReveal();
      active = false;
      revealed = false;
      render();
    },
    onSides() {},
    onDifficulty: newProblem,
    keys: { ' ': reveal, r: newProblem, h: toggleHide, l: () => active && setSplit(!split) },
    setUnits: () => r?.refresh(),
  };
}

export { DIMS };
