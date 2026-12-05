// Starts the app, switches modes, handles shortcuts and saves settings.
// Each mode lives in its own file in modes/ and keeps its own box.

import { MODES, STORAGE_KEY, DEFAULTS, UNITS, DIFFICULTY, THEME_NAMES, PALETTES, PALETTE_NAMES } from './config.js';
import { renderSides, renderSidesAB, initSegmented, isTyping, fitWidth, FIT_LINES, h } from './ui.js';
import { createStage } from './scene.js';
import { cssColors, swatch } from './shading.js';
import { createBuildMode } from './modes/build.js';
import { createPredictMode } from './modes/predict.js';
import { createHuntMode } from './modes/hunt.js';
import { createCompositeMode } from './modes/composite.js';
import { createMissingMode } from './modes/missing.js';
import * as sound from './sound.js';
import { reducedMotion } from './anim.js';

const params = new URLSearchParams(location.search);
// `?worst` fills every number with the largest values, to check that the layout holds.
const WORST = params.has('worst');

const SAVED_DEFAULTS = { units: 'units', speed: 'normal', draw: 'auto', muted: false, mode: 'build', theme: 'dark', palette: 'ocean' };

function loadSettings() {
  try {
    const settings = { ...SAVED_DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    if (!MODES.includes(settings.mode)) settings.mode = 'build';
    if (!UNITS[settings.units]) settings.units = 'units';
    if (!THEME_NAMES.includes(settings.theme)) settings.theme = 'dark';
    if (!PALETTES[settings.palette]) settings.palette = 'ocean';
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
// `?theme=light` (or dark) opens in that version, for checks
if (THEME_NAMES.includes(params.get('theme'))) settings.theme = params.get('theme');

// ---------- Light or dark, and the box colors ----------

const root = document.documentElement;
function paintPage() {
  root.dataset.theme = settings.theme;
  for (const [name, value] of Object.entries(cssColors(settings.theme, settings.palette))) root.style.setProperty(name, value);
  for (const item of paletteItems) item.querySelector('.pal-dot').style.background = swatch(settings.theme, item.dataset.value);
}

// A new look crossfades the whole window, the 3D picture included
function smoothly(change) {
  if (document.startViewTransition && !reducedMotion() && root.classList.contains('ready')) document.startViewTransition(change);
  else change();
}

const themeBtn = document.getElementById('theme');
function showTheme() {
  const next = settings.theme === 'dark' ? 'Light mode' : 'Dark mode';
  themeBtn.setAttribute('aria-label', next);
  themeBtn.title = `${next} (D)`;
}
function setTheme(next) {
  settings.theme = next;
  saveSettings();
  smoothly(() => {
    paintPage();
    showTheme();
    stage.setTheme(next);
  });
}
themeBtn.addEventListener('click', () => setTheme(settings.theme === 'dark' ? 'light' : 'dark'));

// The color menu: one gradient dot per palette. It stays open while the
// teacher tries colors; Escape, a click outside or the button closes it.
const paletteBtn = document.getElementById('palette-btn');
const paletteMenu = document.getElementById('palette-menu');
const paletteItems = PALETTE_NAMES.map((name) => {
  const item = h('button', { class: 'pal-btn', role: 'menuitemradio', 'data-value': name, 'aria-checked': 'false' },
    h('span', { class: 'pal-dot', 'aria-hidden': 'true' }), h('span', {}, PALETTES[name].name));
  item.addEventListener('click', () => setPalette(name));
  return item;
});
paletteMenu.append(...paletteItems);
function setPalette(next) {
  settings.palette = next;
  saveSettings();
  for (const item of paletteItems) item.setAttribute('aria-checked', String(item.dataset.value === next));
  smoothly(() => {
    paintPage();
    stage.setPalette(next);
  });
}
let menuTimer = null;
function toggleMenu(open = paletteMenu.hidden) {
  clearTimeout(menuTimer);
  paletteBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    paletteMenu.hidden = false;
    requestAnimationFrame(() => paletteMenu.classList.add('is-open'));
    (paletteItems.find((i) => i.dataset.value === settings.palette) ?? paletteItems[0]).focus({ preventScroll: true });
  } else {
    paletteMenu.classList.remove('is-open');
    menuTimer = setTimeout(() => { paletteMenu.hidden = true; }, 160);
  }
}
paletteBtn.addEventListener('click', () => toggleMenu());
document.addEventListener('pointerdown', (event) => {
  if (!paletteMenu.hidden && !event.target.closest('.palette')) toggleMenu(false);
});
paletteMenu.addEventListener('keydown', (event) => {
  const i = paletteItems.indexOf(document.activeElement);
  const cols = 3;
  const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
  if (move && i >= 0) {
    event.preventDefault();
    event.stopPropagation();
    paletteItems[(i + move + paletteItems.length) % paletteItems.length].focus();
  } else if (event.key === 'Escape') {
    event.stopPropagation();
    toggleMenu(false);
    paletteBtn.focus();
  }
});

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

const fitMath = () => document.querySelectorAll(`.rail-right :is(${FIT_LINES})`).forEach(fitWidth);
new ResizeObserver(fitMath).observe(document.querySelector('.rail-right'));

// ---------- Stage ----------

const stage = createStage({
  host: document.getElementById('stage-canvas'),
  stage: document.getElementById('stage'),
  dragArea: document.getElementById('stage-drag'),
  solidTag: document.getElementById('solid-tag'),
  theme: settings.theme,
  palette: settings.palette,
});
stage.setUnits(UNITS[settings.units]);
stage.setForceSolid(settings.draw === 'solid');
setPalette(settings.palette);
showTheme();

// ---------- Pause and Level, on either side of the view buttons ----------

// Pause shows only while a build or reveal runs. It holds the cubes in the
// air and the sounds too, so the class can talk mid-build (and turn the box).
const pauseBtn = document.getElementById('pause');
stage.onPlay(({ running, paused }) => {
  pauseBtn.disabled = !running;
  pauseBtn.classList.toggle('is-hidden', !running);
  pauseBtn.classList.toggle('is-paused', paused);
  pauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
  pauseBtn.title = paused ? 'Play (P)' : 'Pause (P)';
  sound.setPaused(paused);
});
pauseBtn.addEventListener('click', () => stage.pause());

// Level: its arrow always points the way the box's top faces on screen, and
// it lights up once the box is turned off its feet. A click stands it upright.
const levelBtn = document.getElementById('level');
const levelGlyph = levelBtn.querySelector('.level-glyph');
let glyphAngle = 0;
stage.onOrient(({ angle, level }) => {
  // The arrow turns the short way round, never a whole extra spin
  let a = angle;
  while (a - glyphAngle > Math.PI) a -= 2 * Math.PI;
  while (a - glyphAngle < -Math.PI) a += 2 * Math.PI;
  glyphAngle = a;
  levelGlyph.style.transform = `rotate(${a}rad)`;
  levelBtn.classList.toggle('is-tilted', !level);
});
levelBtn.addEventListener('click', () => stage.level());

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
  // In the color menu, Space and Enter pick the color under focus
  if ((key === ' ' || key === 'Enter') && event.target.closest?.('.popover')) return;
  if (key === 'Escape' && !paletteMenu.hidden) {
    toggleMenu(false);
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
  } else if (key === 'p') {
    stage.pause();
  } else if (key === 'u') {
    stage.level();
  } else if (key === 'd') {
    themeBtn.click();
  } else if (key === 'c') {
    // The next box color (Shift+C goes back)
    const i = PALETTE_NAMES.indexOf(settings.palette);
    setPalette(PALETTE_NAMES[(i + (event.shiftKey ? -1 : 1) + PALETTE_NAMES.length) % PALETTE_NAMES.length]);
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
// (except in the color menu, where Space picks the color under focus)
document.addEventListener('keyup', (event) => {
  if (event.key === ' ' && !isTyping() && !event.target.closest?.('.popover')) event.preventDefault();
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
