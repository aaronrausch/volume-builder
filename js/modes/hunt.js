// Hunt mode: the class looks for every box that holds the target volume.
// The teacher enters a student's box and presses Check. A new correct box
// builds on the stage, then a small picture of it glides onto the Found shelf.
// Turned boxes count as the same box (sorted sides are compared).
//
// The stage always shows the box in the side fields, so the class sees each
// guess as it is entered.

import { START_VIEW, HUNT_MAX, SPEEDS, DURATION } from '../config.js';
import { projectPoint, boxesWithVolume, sameBox, sortedSides, volume, boxText, formatNumber } from '../math.js';
import { reducedMotion } from '../anim.js';
import { h, stepper, readSides, createReadout, flip, prompt, initSegmented, DIMS, CSS_EASE } from '../ui.js';
import * as sound from '../sound.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createHuntMode({ stage, controls, out, getSpeed, getUnits, worst = false }) {
  const slot = controls.querySelector('[data-stepper]');
  const target = stepper({ name: 'Volume', value: Number(worst ? slot.dataset.worstValue : slot.dataset.value), max: HUNT_MAX });
  slot.replaceWith(target);
  const picks = [...controls.querySelectorAll('.picks .btn')];
  const sidesBox = controls.querySelector('[data-sides="hunt"]');
  const checkBtn = controls.querySelector('[data-action="check"]');
  // Hide: Nothing, or How many (the class doesn't know how many boxes there
  // are to find: "3 of ? found"). H hides or shows.
  const hideSeg = initSegmented(controls.querySelector('[data-seg="hide"]'), 'none', (value) => {
    hideSeg.set(value);
    r.veil(value === 'count' ? ['total'] : []);
  });
  const toggleHide = () => {
    if (!active) return;
    const next = hideSeg.value === 'none' ? 'count' : 'none';
    hideSeg.set(next);
    r.veil(next === 'count' ? ['total'] : []);
  };

  // ---------- The right column ----------

  const r = createReadout(out, getUnits);
  // The result of a Check: right (green, a check mark), wrong (a cross) or
  // already found. It keeps its space while empty.
  const ICONS = {
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    wrong: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    known: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16"/></svg>',
  };
  const resultIcon = h('span', { class: 'callout-icon' });
  const resultText = h('p', { class: 'callout-text' });
  const result = r.step(h('div', { class: 'callout' }, resultIcon, resultText), 'result');
  const counting = h('span', {}, r.num('found'), ' of ', r.num('total'), ' found');
  const noBox = h('span', {}, 'No box fits with sides up to 100.');
  const progress = h('p', { class: 'progress' }, counting);
  const shelf = h('div', { class: 'shelf', role: 'list', 'aria-label': 'Found' });
  const restBtn = h('button', { class: 'btn', 'aria-pressed': 'false' }, 'Show the rest');
  const newBtn = h('button', { class: 'btn' }, 'Start over');
  out.append(
    prompt('Find every box with volume ', h('span', { class: 'pill' }, r.num('goal')), '.'),
    progress, result, shelf, h('div', { class: 'row' }, restBtn, newBtn));

  let goal = 0;
  let all = [];         // every box with the target volume, sorted triples
  let found = [];       // { box: sorted, entered } in the order found
  let showRest = false;
  let pending = null;   // a correct box still building: { box, entered }
  const gliding = new Set(); // correct boxes on their way to the shelf
  let active = false;
  let stopRise = () => {};
  let resultTimer = null;

  const sides = () => readSides(sidesBox);
  const shapes = () => {
    const size = sides();
    return [{ id: 'main', at: [0, 0, 0], size, labels: size }];
  };
  const showBox = () => stage.setShapes(shapes());

  // ---------- The result line and progress ----------

  // kind is 'right', 'wrong' or 'known'; parts are the words and numbers
  function say(kind, ...parts) {
    clearTimeout(resultTimer);
    const shownNow = result.classList.contains('is-shown');
    const put = () => {
      result.className = `callout seq ${kind}`;
      resultIcon.innerHTML = ICONS[kind];
      resultText.replaceChildren(...parts);
      r.show(['result']);
      r.fit();
    };
    if (shownNow && !reducedMotion()) {
      r.show(['result'], false);
      resultTimer = setTimeout(put, DURATION.ui);
    } else {
      put();
    }
  }

  function quiet() {
    clearTimeout(resultTimer);
    r.show(['result'], false);
  }

  function showProgress(animate) {
    progress.replaceChildren(all.length ? counting : noBox);
    r.set({ found: found.length, total: all.length }, animate);
  }

  // ---------- The shelf ----------

  function shelfItem(box, missing) {
    const item = h('button', { class: `shelf-item${missing ? ' is-missing' : ''}`, role: 'listitem' },
      boxThumb(box), h('span', {}, boxText(box)));
    item.box = box;
    item.addEventListener('click', () => pick(item));
    return item;
  }

  const items = () => [...shelf.children];
  const itemFor = (box) => items().find((el) => sameBox(el.box, box));

  // A box on the shelf goes onto the stage, large
  function pick(item) {
    if (!active) return;
    const entry = found.find((f) => sameBox(f.box, item.box));
    const box = entry?.entered ?? item.box;
    sidesBox.querySelectorAll('.stepper').forEach((s, i) => s.setValue(box[i], { silent: true }));
    quiet();
    showBox();
  }

  function setRest(on) {
    showRest = on;
    restBtn.setAttribute('aria-pressed', String(on));
    restBtn.textContent = on ? 'Hide the rest' : 'Show the rest';
    const missing = all.filter((box) => !found.some((f) => sameBox(f.box, box)) && !(pending && sameBox(pending.box, box)));
    if (on) {
      flip(shelf, () => {
        for (const box of missing) if (!itemFor(box)) shelf.append(appear(shelfItem(box, true)));
      });
    } else {
      for (const el of items().filter((x) => x.classList.contains('is-missing'))) vanish(el);
    }
  }

  function appear(el) {
    if (!reducedMotion()) el.animate([{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }], { duration: DURATION.small3d, easing: CSS_EASE });
    return el;
  }

  function vanish(el) {
    if (reducedMotion()) {
      el.remove();
      return;
    }
    el.style.pointerEvents = 'none';
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DURATION.ui, easing: CSS_EASE }).onfinish = () => {
      flip(shelf, () => el.remove());
    };
  }

  function pulse(el) {
    el.classList.remove('is-pulse');
    void el.offsetWidth; // restart the animation
    el.classList.add('is-pulse');
    scrollTo(el);
  }

  // Scrolls the shelf (smoothly) so el is in view. Returns how far it scrolls.
  function scrollTo(el) {
    const view = shelf.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    let by = 0;
    if (box.bottom > view.bottom) by = box.bottom - view.bottom;
    else if (box.top < view.top) by = box.top - view.top;
    by = Math.max(-shelf.scrollTop, Math.min(by, shelf.scrollHeight - shelf.clientHeight - shelf.scrollTop));
    if (Math.abs(by) > 0.5) shelf.scrollBy({ top: by, behavior: reducedMotion() ? 'instant' : 'smooth' });
    return by;
  }

  // A correct box joins the shelf after the found ones (and before any
  // outlines), gliding there from the stage.
  function place(entry, glide) {
    const item = shelfItem(entry.box, false);
    item.classList.add('is-arriving');
    flip(shelf, () => {
      itemFor(entry.box)?.remove(); // its outline, if the rest was showing
      const firstMissing = items().find((el) => el.classList.contains('is-missing'));
      shelf.insertBefore(item, firstMissing ?? null);
    });
    const land = () => {
      gliding.delete(entry);
      item.classList.remove('is-arriving');
      found.push(entry);
      showProgress(true);
    };
    const by = scrollTo(item);
    const from = glide && !reducedMotion() ? stage.screenBox('main') : null;
    if (!from || from.width < 1) {
      land();
      return;
    }
    // A copy of the picture starts over the box on the stage and shrinks into its place
    const to = item.querySelector('svg').getBoundingClientRect();
    const ghost = h('div', { class: 'glide', 'aria-hidden': 'true' }, boxThumb(entry.box));
    Object.assign(ghost.style, { left: `${to.left}px`, top: `${to.top - by}px`, width: `${to.width}px`, height: `${to.height}px` });
    document.body.append(ghost);
    const scale = Math.max(1, Math.min(from.width / to.width, from.height / to.height));
    const dx = from.x + from.width / 2 - (to.left + to.width / 2);
    const dy = from.y + from.height / 2 - (to.top - by + to.height / 2);
    const move = ghost.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0 },
      { opacity: 1, offset: 0.1 },
      { transform: 'none', opacity: 1 },
    ], { duration: 700, easing: CSS_EASE });
    entry.finishGlide = () => {
      if (!ghost.isConnected) return;
      move.cancel();
      ghost.remove();
      land();
    };
    gliding.add(entry);
    move.onfinish = entry.finishGlide;
  }

  // ---------- Check ----------

  function stopBuild() {
    stopRise();
    stopRise = () => {};
  }

  // A box still building (or gliding) lands at once
  function settle() {
    if (pending) stage.cancelBuild();
    for (const entry of [...gliding]) entry.finishGlide();
  }

  function check() {
    if (!active) return;
    settle();
    const box = sides();
    const v = volume(...box);
    const sorted = sortedSides(box);
    if (v !== goal) {
      if (!reducedMotion()) sound.low();
      say('wrong', ...product(box, v), h('span', { class: 'not' }, `, not ${formatNumber(goal)}`));
      return;
    }
    const known = found.find((f) => sameBox(f.box, sorted));
    if (known) {
      say('known', `Already found: ${boxText(sorted)}`);
      pulse(itemFor(sorted));
      return;
    }
    if (!reducedMotion()) sound.chime();
    say('right', ...product(box, v));
    const entry = { box: sorted, entered: box };
    pending = entry;
    stage.build({
      speed: SPEEDS[getSpeed()] ?? 1,
      onEvent: (event) => {
        if (!reducedMotion()) stopRise = sound.forBuild(event, stage.style) ?? stopRise;
        if (event.type !== 'done' && event.type !== 'cancel') return;
        stopBuild();
        if (pending !== entry) return;
        pending = null;
        place(entry, event.type === 'done');
      },
    });
  }

  // "2 × 3 × 4 = 24", each side in its color
  function product(box, v) {
    const parts = [];
    box.forEach((n, i) => {
      if (i) parts.push(' × ');
      parts.push(h('span', { class: `n ${DIMS[i]}` }, formatNumber(n)));
    });
    parts.push(' = ', h('span', { class: 'n' }, formatNumber(v)));
    return parts;
  }

  // ---------- Target and new hunt ----------

  function newHunt() {
    settle();
    goal = Number(target.querySelector('.num').dataset.value);
    all = boxesWithVolume(goal);
    found = [];
    pending = null;
    shelf.replaceChildren();
    shelf.scrollTop = 0;
    setRest(false);
    quiet();
    showProgress(false);
    r.set({ goal });
    for (const b of picks) b.setAttribute('aria-pressed', String(Number(b.textContent) === goal));
  }

  for (const b of picks) {
    b.addEventListener('click', () => {
      if (Number(b.textContent) === goal) return;
      target.setValue(Number(b.textContent)); // fires side-change, which starts a new hunt
    });
  }
  checkBtn.addEventListener('click', check);
  restBtn.addEventListener('click', () => setRest(!showRest));
  newBtn.addEventListener('click', () => {
    if (found.length || pending || showRest) newHunt();
  });

  newHunt();
  if (worst) {
    // `?worst`: a full shelf, to check the layout
    found = all.slice(0, 5).map((box) => ({ box, entered: box }));
    shelf.replaceChildren(...found.map((f) => shelfItem(f.box, false)));
    setRest(true);
    showProgress(false);
    say('wrong', ...product([100, 100, 100], 1_000_000), h('span', { class: 'not' }, `, not ${formatNumber(goal)}`));
  }

  return {
    enter() {
      active = true;
      showBox();
      requestAnimationFrame(r.fit);
    },
    leave() {
      settle();
      stopBuild();
      active = false;
    },
    onSides(event) {
      if (!active) return;
      if (target.contains(event.target)) {
        newHunt();
        return;
      }
      settle();
      quiet(); // the last result was about another box
      showBox();
    },
    keys: { ' ': check, h: toggleHide },
    setUnits: r.refresh,
  };
}

// A small drawing of a box in the same view as the stage. Colors come from the
// theme (CSS). sides may be in any order; the longest side runs left to right.
export function boxThumb(sides) {
  const [a, b, c] = [...sides].sort((x, y) => x - y);
  const [l, w, hgt] = [c, a, b];
  const project = (p) => {
    const [x, y] = projectPoint(p, START_VIEW.turn, START_VIEW.tilt);
    return [x, -y];
  };

  const faces = {
    top: [[0, hgt, w], [l, hgt, w], [l, hgt, 0], [0, hgt, 0]],
    front: [[0, 0, w], [l, 0, w], [l, hgt, w], [0, hgt, w]],
    side: [[l, 0, w], [l, 0, 0], [l, hgt, 0], [l, hgt, w]],
  };
  const projected = Object.entries(faces).map(([name, pts]) => [name, pts.map(project)]);
  const every = projected.flatMap(([, pts]) => pts);
  const xs = every.map((p) => p[0]);
  const ys = every.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;

  const boxW = 96;
  const boxH = 76;
  const pad = 4;
  const scale = Math.min((boxW - pad * 2) / width, (boxH - pad * 2) / height);
  const offX = (boxW - width * scale) / 2;
  const offY = (boxH - height * scale) / 2;
  const toSvg = ([x, y]) => `${((x - minX) * scale + offX).toFixed(2)},${((y - minY) * scale + offY).toFixed(2)}`;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${boxW} ${boxH}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, pts] of projected) {
    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', pts.map(toSvg).join(' '));
    poly.setAttribute('class', `thumb-${name}`);
    svg.append(poly);
  }
  return svg;
}
