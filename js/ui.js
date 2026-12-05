// Panel building blocks: side controls and segmented controls.

import { MIN_SIDE, MAX_SIDE } from './config.js';
import { formatNumber, parseSide } from './math.js';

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
  const minus = h('button', { class: 'step', 'aria-label': `${name} down`, html: ICONS.minus });
  const plus = h('button', { class: 'step', 'aria-label': `${name} up`, html: ICONS.plus });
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
      h('span', { class: 'side-label' }, SIDE_NAMES[i]),
      stepper({ name: SIDE_NAMES[i], value, hidden: hidden === 'all' || hidden === i }))),
  );
}

// Composite: one label column, then Box A and Box B side by side.
export function renderSidesAB(container, a, b) {
  const cells = [
    h('span'),
    h('span', { class: 'chip a', 'aria-label': 'Box A' }, 'A'),
    h('span', { class: 'chip b', 'aria-label': 'Box B' }, 'B'),
  ];
  SIDE_NAMES.forEach((name, i) => {
    cells.push(
      h('span', { class: 'side-label' }, name),
      stepper({ name: `Box A ${name}`, value: a[i] }),
      stepper({ name: `Box B ${name}`, value: b[i] }),
    );
  });
  container.replaceChildren(...cells);
}

// Segmented control (also the mode tabs). Returns { set(value, animate), value }.
export function initSegmented(seg, value, onChange) {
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
      if (b.dataset.value === current) return;
      set(b.dataset.value);
      onChange?.(current);
    });
  }
  new ResizeObserver(() => place(false)).observe(seg);
  set(current, false);
  return { set, get value() { return current; } };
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
