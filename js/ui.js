// Panel building blocks: side controls and segmented controls.

import { MIN_SIDE, MAX_SIDE } from './config.js';
import { formatNumber } from './math.js';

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

// − n +  in one pill, with a hidden "Use 1 to 100" bubble under it.
// A hidden side shows "?" and locks its buttons until Reveal.
// The number lives in the field's data-value; a change fires a bubbling
// "side-change" event. (Holding to repeat and typing come in Phase 3.)
export function stepper({ name, value, hidden = false, min = MIN_SIDE, max = MAX_SIDE }) {
  const input = h('input', {
    class: `num${hidden ? ' is-hidden' : ''}`,
    id: `num-${nextId++}`,
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-label': name,
    value: hidden ? '?' : String(value),
    readonly: hidden,
  });
  const minus = h('button', { class: 'step', 'aria-label': `${name} down`, html: ICONS.minus, disabled: hidden });
  const plus = h('button', { class: 'step', 'aria-label': `${name} up`, html: ICONS.plus, disabled: hidden });
  const error = h('div', { class: 'field-error', role: 'status' }, `Use ${min} to ${formatNumber(max)}`);
  const root = h('div', { class: `stepper${hidden ? ' is-locked' : ''}` }, minus, input, plus, error);
  input.dataset.value = String(value);
  const step = (by) => {
    const current = Number(input.dataset.value);
    const next = Math.min(max, Math.max(min, current + by));
    if (next === current) return;
    input.dataset.value = String(next);
    if (!input.readOnly) input.value = String(next);
    root.dispatchEvent(new CustomEvent('side-change', { bubbles: true, detail: { value: next } }));
  };
  minus.addEventListener('click', () => step(-1));
  plus.addEventListener('click', () => step(1));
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
// this), so it never runs past the edge. Lines that fit are left alone.
export function fitWidth(el) {
  el.style.zoom = '';
  const room = el.clientWidth;
  const need = el.scrollWidth;
  if (room && need > room) el.style.zoom = String(Math.floor((room / need) * 1000) / 1000);
}

// True while the teacher is typing, so shortcuts stay quiet.
export function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}
