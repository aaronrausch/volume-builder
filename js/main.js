// Starts the app, switches modes, handles shortcuts and saves settings.
// Each mode lives in its own file in modes/ and keeps its own box.

import { MODES, STORAGE_KEY, DEFAULTS, UNITS, DIFFICULTY } from './config.js';
import { renderSides, renderSidesAB, initSegmented, isTyping, fitWidth } from './ui.js';
import { createStage } from './scene.js';
import { createBuildMode } from './modes/build.js';
import { createPredictMode } from './modes/predict.js';
import { createHuntMode } from './modes/hunt.js';
import { createCompositeMode } from './modes/composite.js';
import { createMissingMode } from './modes/missing.js';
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

// Speed and Auto/Solid, at the bottom of the left column (each mode sets up its own)
initSegmented(document.querySelector('[data-seg="speed"]'), settings.speed, (value) => {
  settings.speed = value;
  saveSettings();
});
const drawSeg = initSegmented(document.querySelector('[data-seg="draw"]'), settings.draw, (value) => setDraw(value));
function setDraw(value) {
  if (drawSeg.value !== value) drawSeg.set(value);
  settings.draw = value;
  saveSettings();
  stage.setForceSolid(value === 'solid');
}

// One difficulty, shown in both Predict and Missing side. A new choice deals a
// new box (or problem) at once.
let difficulty = DEFAULTS.difficulty;
const difficultyMenus = [...document.querySelectorAll('[data-difficulty]')];
for (const menu of difficultyMenus) {
  menu.value = difficulty;
  menu.addEventListener('change', () => {
    difficulty = DIFFICULTY[menu.value] ? menu.value : DEFAULTS.difficulty;
    for (const other of difficultyMenus) other.value = difficulty;
    menu.blur(); // so the shortcuts work again right away
    modes[currentMode()]?.onDifficulty?.();
  });
}

const units = document.getElementById('units');
units.value = settings.units;
units.addEventListener('change', () => {
  settings.units = units.value;
  saveSettings();
  stage.setUnits(UNITS[settings.units]);
  for (const mode of Object.values(modes)) mode.setUnits();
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

// ---------- Math lines fit the right rail ----------

const fitMath = () => document.querySelectorAll('.rail-right :is(.eq-stack, .line, .eq, .result, .progress)').forEach(fitWidth);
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

// ---------- Modes ----------

const shared = {
  stage,
  getSpeed: () => settings.speed,
  getUnits: () => UNITS[settings.units],
  getDifficulty: () => difficulty,
};
const panes = (mode) => ({
  controls: document.querySelector(`.rail-left [data-mode="${mode}"]`),
  out: document.querySelector(`[data-out="${mode}"]`),
});
const modes = {
  build: createBuildMode({ ...shared, ...panes('build') }),
  predict: createPredictMode({ ...shared, ...panes('predict'), timerEl: document.getElementById('timer') }),
  hunt: createHuntMode({ ...shared, ...panes('hunt'), worst: WORST }),
  composite: createCompositeMode({ ...shared, ...panes('composite') }),
  missing: createMissingMode({ ...shared, ...panes('missing') }),
};
const currentMode = () => document.body.dataset.mode;

// A side, or Hunt's target, changed: the mode on screen follows
document.addEventListener('side-change', (event) => modes[currentMode()]?.onSides(event));

for (const button of document.querySelectorAll('.views button')) {
  button.addEventListener('click', () => stage.setView(button.dataset.value));
}

const modeSeg = document.querySelector('[data-seg="mode"]');
const modeTabs = initSegmented(modeSeg, settings.mode, (mode) => setMode(mode));
let started = false;

// Both columns crossfade (CSS) and the stage eases to the new mode's shape
function setMode(mode) {
  if (!MODES.includes(mode)) return;
  if (started && mode === currentMode()) return;
  if (started) modes[currentMode()].leave();
  started = true;
  document.body.dataset.mode = mode;
  if (modeTabs.value !== mode) modeTabs.set(mode);
  for (const pane of document.querySelectorAll('.mode-pane')) {
    pane.classList.toggle('is-active', pane.dataset.mode === mode);
  }
  settings.mode = mode;
  saveSettings();
  modes[mode].enter();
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

document.addEventListener('keydown', (event) => {
  if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // While the sheet is open, keys only close it (it fades out, but keys work at once)
  if (sheetOpen) {
    if (key === '?' || key === '/' || key === 'Escape') toggleSheet(false);
    event.preventDefault();
    return;
  }
  const modeKeys = modes[currentMode()].keys;
  let handled = true;
  if (/^[1-5]$/.test(key)) {
    setMode(MODES[Number(key) - 1]);
  } else if (key === ' ') {
    // Space always means Build, Reveal or Check, never "press the focused button"
    if (!event.repeat) modeKeys[' ']?.();
  } else if ('lxhrt'.includes(key) && key.length === 1) {
    // L layers or Split, X hidden cubes, H hide, R random box or new problem, T timer
    if (!event.repeat) modeKeys[key]?.();
  } else if (key === 'm') {
    mute.click();
  } else if (key === '0') {
    stage.setView('start');
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    stage.turn(key === 'ArrowRight' ? -15 : 15);
  } else if (key === 'ArrowUp' || key === 'ArrowDown') {
    stage.tilt(key === 'ArrowUp' ? 10 : -10);
  } else if (key === 's') {
    setDraw(settings.draw === 'solid' ? 'auto' : 'solid');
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
