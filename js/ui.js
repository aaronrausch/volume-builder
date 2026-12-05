// Panel building blocks: side controls, segmented controls, the mode tab marker.

const ICONS = {
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12h13"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12h13M12 5.5v13"/></svg>',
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

// − [ n ] +   with a hidden "Use 1 to 100" bubble under the field
export function stepper({ name, value, hidden = false }) {
  const id = `num-${nextId++}`;
  const input = h('input', {
    class: `num${hidden ? ' is-hidden' : ''}`,
    id,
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
  const error = h('div', { class: 'field-error', role: 'status' }, 'Use 1 to 100');
  return h('div', { class: 'stepper' }, minus, input, plus, error);
}

// Length, Width and Height rows. hidden is a side index, "all", or -1.
export function renderSides(container, values, hidden = -1) {
  container.replaceChildren(
    ...values.map((value, i) => {
      const isHidden = hidden === 'all' || hidden === i;
      return h('div', { class: 'side-row' },
        h('span', { class: 'side-label' }, SIDE_NAMES[i]),
        stepper({ name: SIDE_NAMES[i], value, hidden: isHidden }));
    }),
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

// Segmented control. Returns { set(value, animate) }.
export function initSegmented(seg, value, onChange) {
  const thumb = h('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  seg.prepend(thumb);
  const buttons = [...seg.querySelectorAll('button')];
  let current = value;

  function place(animate) {
    const button = buttons.find((b) => b.dataset.value === current);
    if (!button) return;
    thumb.classList.toggle('animate', animate);
    thumb.style.width = `${button.offsetWidth}px`;
    thumb.style.transform = `translateX(${button.offsetLeft}px)`;
  }

  function set(next, animate = true) {
    current = String(next);
    for (const b of buttons) b.setAttribute('aria-checked', String(b.dataset.value === current));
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
  set(value, false);
  return { set, get value() { return current; } };
}

// The accent line under the active mode tab glides between tabs.
export function placeTabMarker(nav, animate) {
  const marker = nav.querySelector('.tab-marker');
  const tab = nav.querySelector('[aria-selected="true"]');
  if (!marker || !tab) return;
  const inset = parseFloat(getComputedStyle(tab).paddingLeft);
  marker.classList.toggle('animate', animate);
  marker.style.width = `${tab.offsetWidth - inset * 2}px`;
  marker.style.transform = `translateX(${tab.offsetLeft + inset}px)`;
}

// True while the teacher is typing, so shortcuts stay quiet.
export function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}
