// Starts the app, switches modes and saves settings.
// Phase 1: the page shell. The 3D stage and the modes' behavior come next.

import { MODES, STORAGE_KEY, DEFAULTS } from './config.js';
import { boxesWithVolume } from './math.js';
import { renderSides, renderSidesAB, stepper, initSegmented, placeTabMarker, isTyping } from './ui.js';
import { boxThumb } from './modes/hunt.js';

// `?worst` fills every number with the largest values, to check that the layout holds.
const WORST = new URLSearchParams(location.search).has('worst');

const SAVED_DEFAULTS = { units: 'units', speed: 'normal', draw: 'auto', muted: false, mode: 'build' };

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const settings = { ...SAVED_DEFAULTS, ...saved };
    if (!MODES.includes(settings.mode)) settings.mode = 'build';
    return settings;
  } catch {
    return { ...SAVED_DEFAULTS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private windows can refuse storage; the app works the same without it.
  }
}

const settings = loadSettings();
const nums = (text) => text.split(',').map(Number);

// ---------- Panel controls ----------

for (const container of document.querySelectorAll('[data-sides]')) {
  const values = nums(WORST ? container.dataset.worstValues : container.dataset.values);
  const hiddenText = (WORST && container.dataset.worstHidden) || container.dataset.hidden;
  const hidden = hiddenText === 'all' ? 'all' : Number(hiddenText ?? -1);
  renderSides(container, values, hidden);
}

for (const container of document.querySelectorAll('[data-sides-ab]')) {
  const a = nums(WORST ? container.dataset.worstA : container.dataset.a);
  const b = nums(WORST ? container.dataset.worstB : container.dataset.b);
  renderSidesAB(container, a, b);
}

for (const slot of document.querySelectorAll('[data-stepper]')) {
  const value = WORST ? slot.dataset.worstValue : slot.dataset.value;
  slot.replaceWith(Object.assign(stepper({ name: 'Volume', value }), { className: slot.className }));
}

const segs = {};
for (const seg of document.querySelectorAll('[data-seg]')) {
  const key = seg.dataset.seg;
  const initial = {
    speed: settings.speed,
    draw: settings.draw,
    hide: WORST ? 'total' : 'all',
    timer: String(DEFAULTS.timer),
    attach: DEFAULTS.composite.attach,
    which: DEFAULTS.missingWhich,
  }[key];
  segs[key] = initSegmented(seg, initial, (value) => {
    if (key === 'speed' || key === 'draw') {
      settings[key] = value;
      saveSettings();
    }
  });
}

const units = document.getElementById('units');
units.value = settings.units;
units.addEventListener('change', () => {
  settings.units = units.value;
  saveSettings();
});

const mute = document.getElementById('mute');
function showMute() {
  mute.setAttribute('aria-pressed', String(settings.muted));
  mute.setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute');
  mute.title = settings.muted ? 'Unmute (M)' : 'Mute (M)';
}
mute.addEventListener('click', () => {
  settings.muted = !settings.muted;
  showMute();
  saveSettings();
});
showMute();

// ---------- Hunt shelf (sample content for the layout) ----------

const shelf = document.getElementById('shelf');
const shelfBoxes = boxesWithVolume(WORST ? 1000 : DEFAULTS.huntTarget);
const foundCount = WORST ? 5 : 3;
shelf.replaceChildren(...shelfBoxes.map((box, i) => {
  const missing = i >= foundCount;
  const item = document.createElement('button');
  item.className = `shelf-item${missing ? ' is-missing' : ''}`;
  item.append(boxThumb(box, { outline: missing }));
  const label = document.createElement('span');
  label.textContent = box.join(' × ');
  item.append(label);
  return item;
}));

// ---------- Worst-case text ----------

if (WORST) {
  for (const el of document.querySelectorAll('[data-worst]')) el.textContent = el.dataset.worst;
  document.getElementById('solid-tag').classList.add('is-on');
}

// ---------- Modes ----------

const nav = document.querySelector('.tabs');
const tabs = [...nav.querySelectorAll('.tab')];

function setMode(mode, animate = true) {
  if (!MODES.includes(mode)) return;
  document.body.dataset.mode = mode;
  for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
  for (const el of document.querySelectorAll('.mode-panel, .strip-mode')) {
    el.classList.toggle('is-active', el.dataset.mode === mode);
  }
  placeTabMarker(nav, animate);
  settings.mode = mode;
  saveSettings();
}

for (const tab of tabs) tab.addEventListener('click', () => setMode(tab.dataset.mode));

document.addEventListener('keydown', (event) => {
  if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
  const index = Number(event.key) - 1;
  if (index >= 0 && index < MODES.length && /^[1-5]$/.test(event.key)) {
    setMode(MODES[index]);
    event.preventDefault();
  } else if (event.key === 'm' || event.key === 'M') {
    mute.click();
  }
});

new ResizeObserver(() => placeTabMarker(nav, false)).observe(nav);

const params = new URLSearchParams(location.search);
setMode(params.get('mode') || settings.mode, false);

// ---------- Show the app once the font is ready ----------

const reveal = () => document.documentElement.classList.add('ready');
Promise.race([
  document.fonts.load('500 30px Lexend').then(() => document.fonts.ready),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]).then(() => requestAnimationFrame(() => {
  placeTabMarker(nav, false);
  reveal();
}));
