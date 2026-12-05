// Starts the app, switches modes and saves settings.
// So far: the page shell and a flat stand-in for the 3D stage.

import { MODES, STORAGE_KEY, DEFAULTS, UNITS } from './config.js';
import { boxesWithVolume } from './math.js';
import { renderSides, renderSidesAB, stepper, initSegmented, isTyping, fitWidth } from './ui.js';
import { boxThumb } from './modes/hunt.js';
import { drawStandIn } from './scene.js';

const params = new URLSearchParams(location.search);
// `?worst` fills every number with the largest values, to check that the layout holds.
const WORST = params.has('worst');
// `?theme=light` shows the warm paper colors instead of the dark theme.
const THEME = params.get('theme') === 'light' ? 'light' : 'dark';
document.documentElement.dataset.theme = THEME;

const SAVED_DEFAULTS = { units: 'units', speed: 'normal', draw: 'auto', muted: false, mode: 'build' };

function loadSettings() {
  try {
    const settings = { ...SAVED_DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    if (!MODES.includes(settings.mode)) settings.mode = 'build';
    if (!UNITS[settings.units]) settings.units = 'units';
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
  slot.replaceWith(stepper({ name: 'Volume', value: WORST ? slot.dataset.worstValue : slot.dataset.value }));
}

const segs = {};
for (const seg of document.querySelectorAll('[data-seg]')) {
  const key = seg.dataset.seg;
  if (key === 'mode') continue;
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
  drawStage();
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
  const item = document.createElement('button');
  item.className = `shelf-item${i >= foundCount ? ' is-missing' : ''}`;
  const label = document.createElement('span');
  label.textContent = box.join(' × ');
  item.append(boxThumb(box), label);
  return item;
}));

// ---------- Worst-case text ----------

if (WORST) {
  for (const el of document.querySelectorAll('[data-worst]')) el.textContent = el.dataset.worst;
  document.getElementById('solid-tag').classList.add('is-on');
}

// ---------- Math lines fit the right rail ----------

const mathLines = document.querySelectorAll('.rail-right :is(.eq-stack, .line, .eq, .result)');
const fitMath = () => mathLines.forEach(fitWidth);
new ResizeObserver(fitMath).observe(document.querySelector('.rail-right'));

// ---------- Stage stand-in ----------

// What each mode's stage looks like with the sample numbers in the panels.
const SAMPLE_SCENES = {
  build: { boxes: [{ at: [0, 0, 0], size: [4, 3, 3], labels: [4, 3, 3] }] },
  predict: { boxes: [{ at: [0, 0, 0], size: [4, 3, 3], labels: ['?', '?', '?'] }] },
  hunt: { boxes: [{ at: [0, 0, 0], size: [2, 3, 5], labels: [2, 3, 5] }] },
  composite: {
    boxes: [
      { at: [0, 0, 0], size: [4, 3, 2], tag: 'A' },
      { at: [4, 0, 0], size: [2, 3, 4], colors: 'highlight', tag: 'B' },
    ],
  },
  missing: {
    boxes: [{ at: [0, 0, 0], size: [4, 3, 1], labels: [4, 3, null] }],
    arrow: { at: [2, 1.25, 1.5], length: 2.1 },
  },
};

const placeholder = document.getElementById('placeholder');
function drawStage() {
  const scene = SAMPLE_SCENES[document.body.dataset.mode] || SAMPLE_SCENES.build;
  drawStandIn(placeholder, scene, { theme: THEME, units: UNITS[settings.units] });
}
new ResizeObserver(drawStage).observe(placeholder);

// ---------- Modes ----------

const modeSeg = document.querySelector('[data-seg="mode"]');
const modeTabs = initSegmented(modeSeg, settings.mode, (mode) => setMode(mode));

function setMode(mode) {
  if (!MODES.includes(mode)) return;
  document.body.dataset.mode = mode;
  if (modeTabs.value !== mode) modeTabs.set(mode);
  for (const pane of document.querySelectorAll('.mode-pane')) {
    pane.classList.toggle('is-active', pane.dataset.mode === mode);
  }
  settings.mode = mode;
  saveSettings();
  if (document.documentElement.classList.contains('ready')) drawStage();
}

document.addEventListener('keydown', (event) => {
  if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
  if (/^[1-5]$/.test(event.key)) {
    setMode(MODES[Number(event.key) - 1]);
    event.preventDefault();
  } else if (event.key === 'm' || event.key === 'M') {
    mute.click();
  }
});

setMode(params.get('mode') || settings.mode);

// ---------- Show the app once the font is ready ----------

Promise.race([
  document.fonts.load('400 15px Lexend').then(() => document.fonts.ready),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]).then(() => requestAnimationFrame(() => {
  drawStage();
  fitMath();
  document.documentElement.classList.add('ready');
}));
