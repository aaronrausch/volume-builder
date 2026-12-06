// Panel building blocks: side controls, segmented controls, and the lines of
// math in the right column (numbers that count, "?" before a reveal, lines
// that fade in step with a build).

import { MIN_SIDE, MAX_SIDE, DURATION, EASE } from './config.js';
import { formatNumber, parseSide } from './math.js';
import { tween, reducedMotion } from './anim.js';

const ICONS = {
  minus: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h10"/></svg>',
  plus: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h10M7 2v10"/></svg>',
};

const SIDE_NAMES = ['Length', 'Width', 'Height'];

let nextId = 0;

export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children) {
    if (child != null) node.append(child);
  }
  return node;
}

// − n +  in one pill, with a "Use 1 to 100" bubble under it.
// Holding − or + repeats after a short delay, then speeds up. Typing applies
// on Enter or click-away. ↑ and ↓ in the field step by one, Escape undoes.
// A hidden side shows "?" and locks its buttons until Reveal.
// The number lives in the field's data-value; a change fires a bubbling
// "side-change" event. root.setValue(n) and root.setHidden(bool) change it from code.
export function stepper({ name, value, hidden = false, min = MIN_SIDE, max = MAX_SIDE }) {
  const input = h('input', {
    class: 'num',
    id: `num-${nextId++}`,
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-label': name,
  });
  // Tab goes from field to field; in a field, ↑ and ↓ do what − and + do
  const minus = h('button', { class: 'step', tabindex: '-1', 'aria-label': `${name} down`, html: ICONS.minus });
  const plus = h('button', { class: 'step', tabindex: '-1', 'aria-label': `${name} up`, html: ICONS.plus });
  const error = h('div', { class: 'field-error', role: 'status' }, `Use ${min} to ${formatNumber(max)}`);
  const root = h('div', { class: 'stepper' }, minus, input, plus, error);
  let current = Number(value);
  let isHidden = false;
  let errorTimer = null;

  const show = () => {
    input.dataset.value = String(current);
    input.value = isHidden ? '?' : formatNumber(current);
  };
  const hideError = () => {
    clearTimeout(errorTimer);
    error.classList.remove('is-on');
  };
  const showError = () => {
    error.classList.add('is-on');
    clearTimeout(errorTimer);
    errorTimer = setTimeout(hideError, 2500);
  };
  // Sets the side and tells the page. Returns false if nothing changed.
  const commit = (next) => {
    next = Math.min(max, Math.max(min, next));
    if (next === current) {
      show();
      return false;
    }
    current = next;
    show();
    root.dispatchEvent(new CustomEvent('side-change', { bubbles: true, detail: { value: next } }));
    return true;
  };
  const stepBy = (by) => !isHidden && commit(current + by);

  // Hold to repeat: one step at once, then repeats that start slow and speed up.
  const holdable = (button, by) => {
    let timer = null;
    let fromPointer = false;
    const stop = () => {
      clearTimeout(timer);
      timer = null;
    };
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || button.disabled) return;
      fromPointer = true;
      stop();
      if (!stepBy(by)) return;
      let delay = 150;
      const repeat = () => {
        if (!stepBy(by)) return stop();
        delay = Math.max(28, delay * 0.86);
        timer = setTimeout(repeat, delay);
      };
      timer = setTimeout(repeat, 420);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, stop);
    button.addEventListener('pointerup', () => setTimeout(() => { fromPointer = false; }, 0));
    // A click from the keyboard (Enter or Space on the button) steps once
    button.addEventListener('click', () => {
      if (!fromPointer) stepBy(by);
    });
  };
  holdable(minus, -1);
  holdable(plus, 1);

  // Typing
  const apply = (fromEnter) => {
    if (isHidden) return;
    const typed = parseSide(input.value, min, max);
    if (typed == null) {
      if (input.value.trim() !== formatNumber(current)) showError();
      if (fromEnter) input.select();
      else show();
      return;
    }
    hideError();
    commit(typed);
    if (fromEnter) input.select();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      apply(true);
    } else if (event.key === 'Escape') {
      hideError();
      show();
      input.blur();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      stepBy(event.key === 'ArrowUp' ? 1 : -1);
      input.select();
    }
  });
  input.addEventListener('input', hideError);
  input.addEventListener('blur', () => apply(false));
  input.addEventListener('focus', () => requestAnimationFrame(() => {
    if (document.activeElement === input) input.select();
  }));

  root.setValue = (next, { silent = false } = {}) => {
    hideError();
    if (silent) {
      current = Math.min(max, Math.max(min, next));
      show();
    } else {
      commit(next);
    }
  };
  // A new largest value (Composite's Box B on top of A). A side over it
  // shrinks to fit without telling the page; the caller redraws once.
  root.setMax = (next) => {
    max = next;
    error.textContent = `Use ${min} to ${formatNumber(max)}`;
    if (current > max) {
      current = max;
      show();
    }
  };
  root.setHidden = (on) => {
    isHidden = on;
    input.readOnly = on;
    input.classList.toggle('is-hidden', on);
    minus.disabled = on;
    plus.disabled = on;
    root.classList.toggle('is-locked', on);
    hideError();
    show();
  };
  root.setHidden(hidden);
  return root;
}

// The numbers in a group of steppers, in page order.
export function readSides(container) {
  return [...container.querySelectorAll('.num')].map((input) => Number(input.dataset.value));
}

// Length, Width and Height rows. hidden is a side index, "all", or -1.
export function renderSides(container, values, hidden = -1) {
  container.replaceChildren(
    ...values.map((value, i) => h('div', { class: 'side-row' },
      h('span', { class: `side-label ${DIMS[i]}` }, SIDE_NAMES[i]),
      stepper({ name: SIDE_NAMES[i], value, hidden: hidden === 'all' || hidden === i }))),
  );
}

// Segmented control (also the mode tabs). Returns { set(value, animate),
// value, setDisabled(value, on) }. With repeat, clicking the chosen option
// calls onChange again (Missing side hides the same side again).
export function initSegmented(seg, value, onChange, { repeat = false } = {}) {
  const thumb = h('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  seg.prepend(thumb);
  const buttons = [...seg.querySelectorAll('button')];
  const stateAttr = seg.getAttribute('role') === 'tablist' ? 'aria-selected' : 'aria-checked';
  let current = String(value);

  function place(animate) {
    const button = buttons.find((b) => b.dataset.value === current);
    if (!button) return;
    thumb.classList.toggle('animate', animate);
    thumb.style.width = `${button.offsetWidth}px`;
    thumb.style.transform = `translateX(${button.offsetLeft}px)`;
  }

  function set(next, animate = true) {
    current = String(next);
    for (const b of buttons) b.setAttribute(stateAttr, String(b.dataset.value === current));
    place(animate);
  }

  for (const b of buttons) {
    b.addEventListener('click', () => {
      if (b.dataset.value === current && !repeat) return;
      set(b.dataset.value);
      onChange?.(current);
    });
  }
  new ResizeObserver(() => place(false)).observe(seg);
  set(current, false);
  return {
    set,
    get value() { return current; },
    setDisabled(name, on) {
      const button = buttons.find((b) => b.dataset.value === name);
      if (button) button.disabled = on;
    },
  };
}

// Shrinks a line of math that is wider than its column (only big numbers do
// this), so it never runs past the edge. Lines that fit are left alone. The
// scale eases (see .fit in styles.css), so a line never jumps in size.
export function fitWidth(el) {
  const room = el.clientWidth;
  const need = el.scrollWidth;
  const k = room && need > room + 0.5 ? Math.floor((room / need) * 1000) / 1000 : 1;
  if (el.fitScale === k) return;
  el.fitScale = k;
  el.classList.add('fit');
  el.style.transform = k < 1 ? `scale(${k})` : '';
}

// True while the teacher is typing, so shortcuts stay quiet.
export function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export const plural = (n, one, many) => (n === 1 ? one : many);

// The numbers and words in one mode's right column. Each number has a name and
// can appear in several places; set() makes them count to new values. While
// masked, every number reads "?" (Predict before Reveal). Parts made with
// step() keep their space and fade in and out with show().
export function createReadout(root, getUnits) {
  const counters = new Map(); // name -> [span, ...]
  const shown = new Map();    // name -> the value on screen
  const tweens = new Map();
  const words = [];           // [span, (values, units) => text]
  let values = {};
  let masked = false;
  let veiled = new Set(); // numbers that read "?" on their own (Build's Hide)

  const fit = () => root.querySelectorAll(FIT_LINES).forEach(fitWidth);

  function num(name) {
    const el = h('span', { class: 'n' });
    if (!counters.has(name)) counters.set(name, []);
    counters.get(name).push(el);
    return el;
  }

  function word(text) {
    const el = h('span');
    words.push([el, text]);
    return el;
  }

  function step(el, name) {
    el.classList.add('seq');
    el.dataset.step = name;
    el.setAttribute('aria-hidden', '');
    return el;
  }

  function paint(name, value) {
    const text = masked || veiled.has(name) ? '?' : formatNumber(Math.round(value));
    for (const el of counters.get(name)) el.textContent = text;
  }

  function paintWords() {
    const units = getUnits();
    const open = Object.fromEntries(Object.entries(values).filter(([name]) => !veiled.has(name)));
    for (const [el, text] of words) el.textContent = text(masked ? {} : open, units);
  }

  function set(next, animate = false) {
    values = { ...values, ...next };
    for (const [name, value] of Object.entries(next)) {
      if (!counters.has(name)) continue;
      tweens.get(name)?.cancel();
      const from = shown.get(name) ?? value;
      shown.set(name, value);
      if (!animate || masked || veiled.has(name) || from === value) {
        paint(name, value);
        continue;
      }
      tweens.set(name, tween(DURATION.count, (t) => {
        paint(name, from + (value - from) * t);
        fit();
      }));
    }
    paintWords();
    fit();
  }

  function mask(on) {
    masked = on;
    for (const name of counters.keys()) {
      tweens.get(name)?.cancel();
      paint(name, shown.get(name) ?? 0);
    }
    paintWords();
    fit();
  }

  // These numbers read "?" (and the rest their values), whatever else happens
  function veil(names) {
    veiled = new Set(names);
    for (const name of counters.keys()) {
      tweens.get(name)?.cancel();
      paint(name, shown.get(name) ?? 0);
    }
    paintWords();
    fit();
  }

  // Fades the parts with these step names in (or out); true means every part.
  function show(names, on = true) {
    for (const el of root.querySelectorAll('.seq')) {
      if (names !== true && !names.includes(el.dataset.step)) continue;
      el.classList.toggle('is-shown', on);
      el.toggleAttribute('aria-hidden', !on); // screen readers skip parts not shown
    }
  }

  // A number in its side's color: length, width or height (0, 1, 2), the
  // same colors as the side labels on the stage
  function side(name, i) {
    const el = num(name);
    el.classList.add(DIMS[i]);
    return el;
  }

  return {
    num, side, word, step, set, mask, veil, show, fit,
    refresh() { paintWords(); fit(); },
    get values() { return values; },
  };
}

export const DIMS = ['len', 'wid', 'hgt'];

// A little box of 3 × 3 × 3 cubes split into three layers along axis (0
// length, 1 width, 2 height), for the layer menu. Drawn from the start view.
export function layerIcon(axis) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const P = ([x, y, z]) => [x * 0.82 - z * 0.57, x * 0.27 + z * 0.39 - y * 0.88];
  const d = [0, 2, 1][axis]; // world x, z or y
  const GAP = 0.6;
  const faces = [];
  for (let m = 0; m < 3; m++) {
    const lo = [0, 0, 0];
    const hi = [3, 3, 3];
    lo[d] = m * (1 + GAP);
    hi[d] = lo[d] + 1;
    const [x0, y0, z0] = lo;
    const [x1, y1, z1] = hi;
    faces.push(
      ['right', [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]],
      ['front', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      ['top', [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]],
    );
  }
  const pts = faces.flatMap(([, f]) => f.map(P));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 0.3;
  const [minX, minY] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) + pad;
  // Centered in a square
  const ox = minX - (size - (Math.max(...xs) - minX + pad)) / 2;
  const oy = minY - (size - (Math.max(...ys) - minY + pad)) / 2;
  const svg = el('svg', { viewBox: `${ox.toFixed(2)} ${oy.toFixed(2)} ${size.toFixed(2)} ${size.toFixed(2)}`, class: `layer-ico ${DIMS[axis]}`, 'aria-hidden': 'true' });
  for (const [kind, f] of faces) {
    svg.append(el('polygon', { class: kind, points: f.map(P).map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ') }));
  }
  return svg;
}
export const LAYER_NAMES = ['Side', 'Front', 'Base']; // by axis: length, width, height
export const SIDE_WORDS = ['length', 'width', 'height'];

// The lines that shrink to fit the column when a number is very large
export const FIT_LINES = '.work-math, .card-value, .card-work, .callout-text, .progress';

// The question the class is answering, in one short sentence
export function prompt(...parts) {
  return h('p', { class: 'prompt' }, ...parts);
}

// One step of the working: a small label over a line of math
export function workRow(label, ...math) {
  return h('div', { class: 'work' },
    label == null ? null : h('span', { class: 'work-label' }, label),
    h('p', { class: 'work-math' }, ...math));
}

// A boxed number: a small label, then a big value and its unit, then
// (optionally) a line of working. kind 'answer' makes it the answer card,
// which the highlighter fills on a reveal (remove 'is-off').
export function card({ label, value, unit = null, work = null, kind = '' }) {
  return h('div', { class: `card${kind ? ` ${kind}` : ''}` },
    h('div', { class: 'card-main' },
      h('span', { class: 'card-label' }, label),
      h('p', { class: 'card-value' }, value, unit && ' ', unit && h('span', { class: 'card-unit' }, unit))),
    work && h('p', { class: 'card-work' }, ...[work].flat()));
}

// Build and Predict: the Volume card, then the base and a running count of layers.
// During a build the card counts every cube as it lands, then the
// highlighter fills it. (onBuild takes the build's events, see scene.js.)
// setAxis picks the side that counts the layers (2 height, the default; 0
// length; 1 width): the base is then the other two sides.
export function createVolumeLines(out, getUnits, { ask = null } = {}) {
  const r = createReadout(out, getUnits);
  // Cubes the chisel took out: "4 × 3 × 3 − 5", and the base and layers step aside
  const cutPart = h('span', { class: 'cut-part', hidden: '' }, ' − ', r.num('cut'));
  let taken = 0;
  // Under the card: the formula, l × w × h, until the build brings the numbers
  const letter = (text, i) => h('span', { class: `n ${DIMS[i]}` }, text);
  const answer = card({
    label: 'Volume',
    value: r.num('V'),
    unit: r.word((v, u) => plural(v.V, ...u.volume)),
    work: [
      r.step(h('span', {}, letter('l', 0), ' × ', letter('w', 1), ' × ', letter('h', 2)), 'formula'),
      r.step(h('span', {}, r.side('l', 0), ' × ', r.side('w', 1), ' × ', r.side('h', 2), cutPart), 'vwork'),
    ],
    kind: 'answer is-off',
  });
  answer.querySelector('.card-work').classList.add('stack');
  // Hide: 'none', 'answer' (the volume and the layers' total read
  // "?") or 'all' (that, and the working folds away: only l × w × h shows)
  let hide = 'none';
  const numbersOn = (on) => {
    r.show(['vwork'], on && hide !== 'all');
    r.show(['formula'], !on || hide === 'all');
  };
  const baseSides = [r.side('b1', 0), r.side('b2', 1)];
  const count = r.side('k', 2);
  out.append(
    ask ? prompt(ask) : '',
    answer,
    h('div', { class: 'work-list' },
      r.step(workRow('Base', baseSides[0], ' × ', baseSides[1], ' = ', r.num('B')), 'base'),
      r.step(workRow(r.word((v) => plural(v.k, 'Layer', 'Layers')), r.num('B'), ' × ', count, ' = ', r.num('Vk')), 'layers')),
  );
  const STEPS = ['base', 'layers'];
  // Steps show only while Hide leaves the working out
  const steps = (names, on = true) => r.show(names, on && hide !== 'all');
  let axis = 2;
  let faces = [0, 1]; // the base's two sides
  const valuesFor = (size, k = size[axis]) => {
    const [l, w, hh] = size;
    const B = size[faces[0]] * size[faces[1]];
    return { l, w, h: hh, b1: size[faces[0]], b2: size[faces[1]], B, k, Vk: B * k, V: l * w * hh - taken, cut: taken };
  };
  let box = [1, 1, 1];
  let landed = 0;
  let timers = [];
  const clearTimers = () => {
    for (const id of timers) clearTimeout(id);
    timers = [];
  };

  // Everything showing, its numbers counting to this box's values.
  function showAll(next, animate) {
    clearTimers();
    box = next;
    r.mask(false);
    r.set(valuesFor(box), animate);
    steps(STEPS, taken === 0);
    numbersOn(true);
    answer.classList.toggle('is-off', hide !== 'none'); // a hidden answer stays an empty, dashed card
  }

  return {
    readout: r,
    answer,
    showAll,
    // Build's Hide (see above); call showAll after, unless a build is running
    setHide(next) {
      hide = next;
      r.veil(hide === 'none' ? [] : ['V', 'Vk']);
      if (hide === 'all') {
        r.show(STEPS, false);
        numbersOn(false);
      }
    },
    get hide() { return hide; },
    // How many cubes the chisel took out (Build); call showAll after
    setTaken(n) {
      taken = n;
      cutPart.hidden = n === 0;
    },
    // The side that counts the layers; the numbers follow at once
    setAxis(next) {
      axis = next;
      faces = [0, 1, 2].filter((k) => k !== axis);
      baseSides.forEach((el, i) => {
        el.classList.remove(...DIMS);
        el.classList.add(DIMS[faces[i]]);
      });
      count.classList.remove(...DIMS);
      count.classList.add(DIMS[axis]);
      const { b1, b2, B, k, Vk } = valuesFor(box);
      r.set({ b1, b2, B, k, Vk }, true);
    },
    // A build starts: the working fades away and the card starts at 0.
    startBuild(next) {
      clearTimers();
      box = next;
      landed = 0;
      r.show(STEPS, false);
      numbersOn(false);
      answer.classList.add('is-off');
      r.mask(false);
      r.set({ ...valuesFor(box), V: 0 });
    },
    // onAnswer runs as the highlighter fills the card.
    onBuild(event, onAnswer) {
      const v = valuesFor(box);
      if (event.type === 'land') {
        landed += event.count;
        r.set({ V: landed });
      } else if (event.type === 'base') {
        landed = v.B;
        r.set({ ...v, k: 1, Vk: v.B, V: v.B });
        steps(['base']);
      } else if (event.type === 'layer') {
        landed = v.B * event.k;
        r.set({ k: event.k, Vk: landed, V: landed }, true);
        steps(['layers']);
      } else if (event.type === 'done') {
        r.set(v);
        const quiet = reducedMotion();
        const stagger = quiet ? 0 : 170;
        steps(STEPS); // both, in case Hide changed during the build
        timers.push(setTimeout(() => numbersOn(true), stagger));
        timers.push(setTimeout(() => {
          answer.classList.toggle('is-off', hide !== 'none');
          onAnswer?.();
        }, stagger + (quiet ? 0 : 120)));
      } else if (event.type === 'cancel') {
        showAll(box, true);
      }
    },
    // Before a reveal: every number reads "?", and only the card shows.
    mask(on) {
      r.mask(on);
      if (on) {
        clearTimers();
        r.show(STEPS, false);
        numbersOn(false);
        answer.classList.add('is-off');
      }
    },
    fit: r.fit,
    setUnits: r.refresh,
  };
}

// Moves the children of container from where they were to where they are
// after change() runs, so nothing on the Found shelf jumps.
export function flip(container, change) {
  const before = new Map([...container.children].map((el) => [el, el.getBoundingClientRect()]));
  change();
  if (reducedMotion()) return;
  for (const el of container.children) {
    const was = before.get(el);
    if (!was) continue;
    const now = el.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: DURATION.camera, easing: CSS_EASE });
  }
}

export const CSS_EASE = `cubic-bezier(${EASE.join(', ')})`; // the one easing curve, for CSS and the Web Animations API
