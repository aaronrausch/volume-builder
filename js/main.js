// Starts the app, switches modes, handles shortcuts and saves settings.
// Build mode lives in modes/build.js. The other modes come in Phase 4; until
// then their stage shows the box from their side controls.

import { MODES, STORAGE_KEY, DEFAULTS, UNITS, HUNT_MAX } from './config.js';
import { boxesWithVolume } from './math.js';
import { renderSides, renderSidesAB, stepper, initSegmented, isTyping, fitWidth, readSides } from './ui.js';
import { boxThumb } from './modes/hunt.js';
import { createStage } from './scene.js';
import { createBuildMode } from './modes/build.js';
import * as sound from './sound.js';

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
// `?box=12,12,12` starts Build with that box, for checking sizes.
const BOX = params.get('box')?.split(',').map(Number);

// ---------- Panel controls ----------

for (const container of document.querySelectorAll('[data-sides]')) {
  let values = nums(WORST ? container.dataset.worstValues : container.dataset.values);
  if (BOX?.length === 3 && container.dataset.sides === 'build') values = BOX;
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
  slot.replaceWith(stepper({ name: 'Volume', value: WORST ? slot.dataset.worstValue : slot.dataset.value, max: HUNT_MAX }));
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
    if (key === 'draw') stage.setForceSolid(value === 'solid');
    if (key === 'hide' || key === 'attach' || key === 'which') showStage();
  });
}

const units = document.getElementById('units');
units.value = settings.units;
units.addEventListener('change', () => {
  settings.units = units.value;
  saveSettings();
  stage.setUnits(UNITS[settings.units]);
  buildMode.setUnits();
  units.blur(); // so the shortcuts work again right away
});

const mute = document.getElementById('mute');
function showMute() {
  mute.setAttribute('aria-pressed', String(settings.muted));
  mute.setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute');
  mute.title = settings.muted ? 'Unmute (M)' : 'Mute (M)';
}
mute.addEventListener('click', () => {
  settings.muted = !settings.muted;
  sound.setMuted(settings.muted);
  showMute();
  saveSettings();
});
showMute();
sound.setMuted(settings.muted);
sound.unlock();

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
}

// ---------- Math lines fit the right rail ----------

const fitMath = () => document.querySelectorAll('.rail-right :is(.eq-stack, .line, .eq, .result, .note)').forEach(fitWidth);
new ResizeObserver(fitMath).observe(document.querySelector('.rail-right'));

// ---------- Stage ----------

const stage = createStage({
  host: document.getElementById('stage-canvas'),
  stage: document.getElementById('stage'),
  dragArea: document.getElementById('stage-drag'),
  solidTag: document.getElementById('solid-tag'),
  theme: THEME,
});
stage.setUnits(UNITS[settings.units]);
stage.setForceSolid(settings.draw === 'solid');

const buildMode = createBuildMode({
  stage,
  controls: document.querySelector('.rail-left [data-mode="build"]'),
  out: document.querySelector('[data-out="build"]'),
  getSpeed: () => settings.speed,
  getUnits: () => UNITS[settings.units],
});

const sidesOf = (mode) => readSides(document.querySelector(`[data-sides="${mode}"]`));
const AXES = { length: 0, width: 1, height: 2 };

// What the stage shows in each mode, from that mode's side controls.
function sceneFor(mode) {
  if (mode === 'composite') {
    const all = readSides(document.querySelector('[data-sides-ab]'));
    const a = [all[0], all[2], all[4]];
    const b = [all[1], all[3], all[5]];
    const attach = segs.attach?.value ?? 'right';
    // Right: against A's right face, lined up with its front edge.
    // Back: against A's back face, lined up with its left edge. Top: on A, at its back-left corner.
    const at = {
      right: [a[0], 0, a[1] - b[1]],
      back: [0, 0, -b[1]],
      top: [0, a[2], 0],
    }[attach];
    return {
      shapes: [
        { id: 'main', at: [0, 0, 0], size: a, tag: 'A' },
        { id: 'b', at, size: b, colors: 'highlight', tag: 'B' },
      ],
    };
  }
  if (mode === 'missing') {
    // One slice made by the two known sides, and a "?" arrow along the missing one
    const sides = sidesOf('missing');
    const which = segs.which?.value === 'random' ? 'height' : (segs.which?.value ?? 'height');
    const axis = AXES[which];
    const size = sides.map((v, i) => (i === axis ? 1 : v));
    const labels = sides.map((v, i) => (i === axis ? null : v));
    const center = [size[0] / 2, size[2] / 2, size[1] / 2];
    const dir = [[1, 0, 0], [0, 0, 1], [0, 1, 0]][axis];
    const at = center.map((c, i) => c + dir[i] * ([size[0], size[2], size[1]][i] / 2 + 0.15));
    return { shapes: [{ at: [0, 0, 0], size, labels }], arrow: { at, dir } };
  }
  const sides = sidesOf(mode);
  const hideAll = mode === 'predict' && segs.hide?.value === 'all';
  return { shapes: [{ at: [0, 0, 0], size: sides, labels: hideAll ? ['?', '?', '?'] : sides }] };
}

function showStage() {
  const mode = document.body.dataset.mode;
  if (mode === 'build') {
    buildMode.enter();
    return;
  }
  const { shapes, arrow } = sceneFor(mode);
  stage.setShapes(shapes, { arrow });
}

document.addEventListener('side-change', () => {
  if (document.body.dataset.mode === 'build') buildMode.onSides();
  else showStage();
});

for (const button of document.querySelectorAll('.views button')) {
  button.addEventListener('click', () => stage.setView(button.dataset.value));
}

// ---------- Modes ----------

const modeSeg = document.querySelector('[data-seg="mode"]');
const modeTabs = initSegmented(modeSeg, settings.mode, (mode) => setMode(mode));

function setMode(mode) {
  if (!MODES.includes(mode)) return;
  if (document.body.dataset.mode === 'build' && mode !== 'build') buildMode.leave();
  document.body.dataset.mode = mode;
  if (modeTabs.value !== mode) modeTabs.set(mode);
  for (const pane of document.querySelectorAll('.mode-pane')) {
    pane.classList.toggle('is-active', pane.dataset.mode === mode);
  }
  settings.mode = mode;
  saveSettings();
  showStage();
}

// ---------- Shortcut sheet ----------

const sheet = document.getElementById('sheet');
let sheetTimer = null;
let sheetOpen = false;
function toggleSheet(open = !sheetOpen) {
  clearTimeout(sheetTimer);
  sheetOpen = open;
  if (open) {
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add('is-open'));
  } else {
    sheet.classList.remove('is-open');
    sheetTimer = setTimeout(() => { sheet.hidden = true; }, 160);
  }
}
sheet.addEventListener('click', (event) => {
  if (!event.target.closest('.sheet-card')) toggleSheet(false);
});

// ---------- Keyboard ----------

// Clicks a button in the current mode's controls, if it's there and usable.
function press(selector) {
  const button = document.querySelector(`.rail-left .mode-pane.is-active ${selector}`);
  if (button && !button.disabled) button.click();
}

document.addEventListener('keydown', (event) => {
  if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // While the sheet is open, keys only close it (it fades out, but keys work at once)
  if (sheetOpen) {
    if (key === '?' || key === '/' || key === 'Escape') toggleSheet(false);
    event.preventDefault();
    return;
  }
  const mode = document.body.dataset.mode;
  let handled = true;
  if (/^[1-5]$/.test(key)) {
    setMode(MODES[Number(key) - 1]);
  } else if (key === ' ') {
    // Space always means Build (or Reveal), never "press the focused button"
    if (!event.repeat) {
      if (mode === 'build') buildMode.build();
      else press('[data-action="reveal"], [data-action="build"]');
    }
  } else if (key === 'l') {
    if (mode === 'build') buildMode.toggleLayers();
    else press('[data-toggle="split"]');
  } else if (key === 'x') {
    if (mode === 'build') buildMode.toggleHidden();
  } else if (key === 'm') {
    mute.click();
  } else if (key === '0') {
    stage.setView('start');
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    stage.turn(key === 'ArrowRight' ? -15 : 15);
  } else if (key === 'ArrowUp' || key === 'ArrowDown') {
    stage.tilt(key === 'ArrowUp' ? 10 : -10);
  } else if (key === 's') {
    segs.draw?.set(settings.draw === 'solid' ? 'auto' : 'solid');
    settings.draw = segs.draw.value;
    saveSettings();
    stage.setForceSolid(settings.draw === 'solid');
  } else if (key === '?' || key === '/') {
    toggleSheet(true);
  } else {
    handled = false;
  }
  if (handled) event.preventDefault();
});
// A focused button would otherwise click itself when Space comes back up
document.addEventListener('keyup', (event) => {
  if (event.key === ' ' && !isTyping()) event.preventDefault();
});

setMode(params.get('mode') || settings.mode);
// `?view=top` (or front, side) opens in that view, for checks.
if (params.get('view')) stage.setView(params.get('view'));

// ---------- Show the app once the font is ready ----------

Promise.race([
  document.fonts.load('400 15px Lexend').then(() => document.fonts.ready),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]).then(() => requestAnimationFrame(() => {
  fitMath();
  document.documentElement.classList.add('ready');
}));
