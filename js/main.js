// Starts the app, switches modes, handles shortcuts and saves settings.
// Each mode lives in its own file in modes/ and keeps its own box.

import {
  MODES, STORAGE_KEY, DEFAULTS, UNITS, DIFFICULTY, THEME_NAMES, PALETTES, PALETTE_NAMES, PALETTE_ALIASES,
  BACKGROUNDS, BACKGROUND_NAMES,
} from './config.js';
import { renderSides, initSegmented, isTyping, fitWidth, FIT_LINES, h } from './ui.js';
import { createStage } from './scene.js';
import { cssColors, swatch, backgroundCss, setOwnColors, ownLayers, BLOCK_STYLES } from './shading.js';
import { blockTile, BLOCK_NAMES } from './block-tiles.js';
import { LAYER_COUNT, isHex } from './color.js';
import { createBuildMode } from './modes/build.js';
import { createPredictMode, createTimer } from './modes/predict.js';
import { createHuntMode } from './modes/hunt.js';
import { createCompositeBuild, createCompositePredict, createCompositeMissing } from './modes/composite.js';
import { createMissingMode } from './modes/missing.js';
import * as sound from './sound.js';
import { reducedMotion } from './anim.js';

const params = new URLSearchParams(location.search);
// `?worst` fills every number with the largest values, to check that the layout holds.
const WORST = params.has('worst');

const noPicks = () => new Array(LAYER_COUNT).fill(null);
const SAVED_DEFAULTS = {
  units: 'units', speed: 'normal', draw: 'auto', muted: false, mode: 'build', composite: false,
  theme: 'dark', palette: 'ocean', background: 'glow', blocks: 'smooth', showTimer: true, labels: 'on', labelLines: 'medium', layerColors: noPicks(),
  layerAxis: 2, // Separate layers: which side counts the layers (2 height, the base)
};
// What Reset settings puts back (the mode and your own colors stay)
const LOOK_AND_CLASS = ['units', 'speed', 'draw', 'muted', 'theme', 'palette', 'background', 'blocks', 'showTimer', 'labels', 'labelLines'];

function loadSettings() {
  try {
    const settings = { ...SAVED_DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    // Composite used to be a mode of its own
    if (settings.mode === 'composite') Object.assign(settings, { mode: 'build', composite: true });
    if (!MODES.includes(settings.mode)) settings.mode = 'build';
    settings.composite = settings.composite === true;
    if (!UNITS[settings.units]) settings.units = 'units';
    if (!THEME_NAMES.includes(settings.theme)) settings.theme = 'dark';
    settings.palette = PALETTE_ALIASES[settings.palette] ?? settings.palette;
    if (!PALETTES[settings.palette]) settings.palette = 'ocean';
    if (!BACKGROUNDS[settings.background]) settings.background = 'glow';
    if (!BLOCK_STYLES.includes(settings.blocks)) settings.blocks = 'smooth';
    const picks = Array.isArray(settings.layerColors) ? settings.layerColors : [];
    settings.layerColors = Array.from({ length: LAYER_COUNT }, (_, i) => (isHex(picks[i]) ? picks[i] : null));
    settings.showTimer = settings.showTimer !== false;
    // Side labels: numbers and lines ('on'), lines only, or none. (They used
    // to be a plain on or off, showLabels.)
    if (settings.showLabels === false && !settings.labels) settings.labels = 'off';
    delete settings.showLabels;
    if (!['on', 'lines', 'off'].includes(settings.labels)) settings.labels = 'on';
    if (!['thin', 'medium', 'thick'].includes(settings.labelLines)) settings.labelLines = 'medium';
    return settings;
  } catch {
    return { ...SAVED_DEFAULTS, layerColors: noPicks() };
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
// `?bg=grid` (or another background) and `?palette=custom` too
if (BACKGROUNDS[params.get('bg')]) settings.background = params.get('bg');
if (PALETTES[params.get('palette')]) settings.palette = params.get('palette');
setOwnColors(settings.layerColors);

// ---------- Light or dark, background and box colors ----------

const root = document.documentElement;
function paintPage() {
  root.dataset.theme = settings.theme;
  root.dataset.bg = settings.background;
  const vars = { ...cssColors(settings.theme, settings.palette), ...backgroundCss(settings.theme, settings.background) };
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  for (const item of paletteItems) item.querySelector('.pal-dot').style.background = swatch(settings.theme, item.dataset.value);
  for (const item of bgItems) item.querySelector('.bg-tile').style.background = bgPreview(item.dataset.value);
}

// A small picture of a background, for its button
function bgPreview(name) {
  const css = backgroundCss(settings.theme, name);
  const glow = `radial-gradient(ellipse 60% 60% at 50% 55%, ${css['--glow-1']}, transparent 80%)`;
  const grid = BACKGROUNDS[name].grid
    ? `linear-gradient(${css['--grid-line']} 1px, transparent 1px) 0 0 / 100% 8px, linear-gradient(90deg, ${css['--grid-line']} 1px, transparent 1px) 0 0 / 8px 100%, `
    : '';
  return `${glow}, ${grid}linear-gradient(180deg, ${css['--bg']}, ${css['--bg-2']})`;
}

// A new look crossfades the whole window, the 3D picture included
function smoothly(change) {
  if (document.startViewTransition && !reducedMotion() && root.classList.contains('ready')) document.startViewTransition(change);
  else change();
}

const themeBtn = document.getElementById('theme');
let lookSeg = null; // Light or dark, in Settings
function showTheme() {
  const next = settings.theme === 'dark' ? 'Light mode' : 'Dark mode';
  themeBtn.setAttribute('aria-label', next);
  themeBtn.title = `${next} (D)`;
  if (lookSeg && lookSeg.value !== settings.theme) lookSeg.set(settings.theme);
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

function setBackground(next) {
  settings.background = next;
  saveSettings();
  for (const item of bgItems) item.setAttribute('aria-checked', String(item.dataset.value === next));
  smoothly(() => {
    paintPage();
    stage.setBackground(next);
  });
}

// A dot (or a tile) over its name: the color menu and Settings both use them
function choice(value, name, mark, role = 'menuitemradio') {
  return h('button', { class: 'pal-btn', role, 'data-value': value, 'aria-checked': 'false' },
    h('span', { class: mark, 'aria-hidden': 'true' }), h('span', {}, name));
}

// The color menu: one gradient dot per palette, whole-box colors on the
// first row and layer colors on the second. It stays open while the teacher
// tries colors; Escape, a click outside or the button closes it. Your own
// opens Settings, where those colors are picked.
const paletteBtn = document.getElementById('palette-btn');
const paletteMenu = document.getElementById('palette-menu');
const paletteName = (name) => (PALETTES[name].own ? 'Your own…' : PALETTES[name].name);
const menuItems = PALETTE_NAMES.map((name) => {
  const item = choice(name, paletteName(name), 'pal-dot');
  item.addEventListener('click', () => {
    setPalette(name);
    if (PALETTES[name].own) {
      toggleMenu(false);
      openSettings();
    }
  });
  return item;
});
paletteMenu.append(...menuItems);
const settingsPalettes = PALETTE_NAMES.map((name) => {
  const item = choice(name, PALETTES[name].name, 'pal-dot', 'radio');
  item.addEventListener('click', () => setPalette(name));
  return item;
});
document.getElementById('palette-choices').append(...settingsPalettes);
const paletteItems = [...menuItems, ...settingsPalettes];

const bgItems = BACKGROUND_NAMES.map((name) => {
  const item = choice(name, BACKGROUNDS[name].name, 'bg-tile', 'radio');
  item.addEventListener('click', () => setBackground(name));
  return item;
});
document.getElementById('bg-choices').append(...bgItems);

// Cubes: smooth, snap cubes (one color, mixed or worn), pixel, wood or patterns
const blockItems = BLOCK_STYLES.map((name) => {
  const item = choice(name, BLOCK_NAMES[name], 'block-tile', 'radio');
  item.querySelector('.block-tile').innerHTML = blockTile(name);
  item.addEventListener('click', () => setBlocks(name));
  return item;
});
document.getElementById('block-choices').append(...blockItems);
function setBlocks(next) {
  settings.blocks = next;
  saveSettings();
  for (const item of blockItems) item.setAttribute('aria-checked', String(item.dataset.value === next));
  stage.setBlocks(next);
}

function setPalette(next, { live = false } = {}) {
  const same = next === settings.palette;
  settings.palette = next;
  saveSettings();
  for (const item of paletteItems) item.setAttribute('aria-checked', String(item.dataset.value === next));
  const change = () => {
    paintPage();
    stage.setPalette(next, same);
  };
  // While a color picker is open, the box follows it at once
  if (live) change();
  else smoothly(change);
}
let menuTimer = null;
function toggleMenu(open = paletteMenu.hidden) {
  clearTimeout(menuTimer);
  paletteBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    paletteMenu.hidden = false;
    requestAnimationFrame(() => paletteMenu.classList.add('is-open'));
    (menuItems.find((i) => i.dataset.value === settings.palette) ?? menuItems[0]).focus({ preventScroll: true });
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
  const i = menuItems.indexOf(document.activeElement);
  const cols = 6;
  const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
  if (move && i >= 0) {
    event.preventDefault();
    event.stopPropagation();
    menuItems[(i + move + menuItems.length) % menuItems.length].focus();
  } else if (event.key === 'Escape') {
    event.stopPropagation();
    toggleMenu(false);
    paletteBtn.focus();
  }
});

// ---------- Your own colors: one bar per layer ----------

const ownStack = document.getElementById('own-stack');
const ownRows = Array.from({ length: LAYER_COUNT }, (_, i) => {
  const bar = h('input', { type: 'color', class: 'own-bar', 'aria-label': `Layer ${i + 1} color` });
  const clear = h('button', { class: 'icon-btn own-x', 'aria-label': `Let layer ${i + 1} blend in`, title: 'Blend in' });
  clear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';
  const row = h('div', { class: 'own-row' }, h('span', { class: 'own-num' }, String(i + 1)), bar, clear);
  bar.addEventListener('input', () => pickLayer(i, bar.value));
  clear.addEventListener('click', () => pickLayer(i, null));
  return { row, bar };
});
ownStack.append(...ownRows.map((r) => r.row));

function showOwn() {
  const layers = ownLayers();
  ownRows.forEach(({ row, bar }, i) => {
    bar.value = layers[i].toLowerCase();
    row.classList.toggle('is-auto', !settings.layerColors[i]);
  });
}
function pickLayer(i, color) {
  settings.layerColors[i] = color;
  setOwnColors(settings.layerColors);
  showOwn();
  setPalette('custom', { live: true });
}
document.getElementById('own-clear').addEventListener('click', () => {
  settings.layerColors = noPicks();
  setOwnColors(settings.layerColors);
  showOwn();
  if (settings.palette === 'custom') setPalette('custom', { live: true });
  else saveSettings();
});
showOwn();

// ---------- Timer and side labels (Settings) ----------

function showClassSettings() {
  root.dataset.timer = settings.showTimer ? 'on' : 'off';
  root.dataset.labels = settings.labels;
  root.dataset.labelLines = settings.labelLines;
}
showClassSettings();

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


// Speed and Auto/Solid, at the bottom of the left column (each mode sets up its own)
const speedSeg = initSegmented(document.querySelector('[data-seg="speed"]'), settings.speed, (value) => {
  settings.speed = value;
  saveSettings();
});
const drawSeg = initSegmented(document.querySelector('[data-seg="draw"]'), settings.draw, (value) => setDraw(value));
function setDraw(value) {
  if (UNITS[settings.units].solidOnly) return; // km and mi: Solid only, and the choice for other units stays
  settings.draw = value;
  saveSettings();
  showDraw();
}
// What Auto or Solid shows: the teacher's choice, or Solid while the units
// are kilometers or miles (the choice comes back with smaller units)
function showDraw() {
  const only = Boolean(UNITS[settings.units].solidOnly);
  drawSeg.setDisabled('auto', only);
  const shown = only ? 'solid' : settings.draw;
  if (drawSeg.value !== shown) drawSeg.set(shown);
  stage.setForceSolid(shown === 'solid');
  modes?.build.onDraw?.();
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
    modes[currentKey]?.onDifficulty?.();
  });
}

const units = document.getElementById('units');
units.value = settings.units;
units.addEventListener('change', () => {
  settings.units = units.value;
  saveSettings();
  stage.setUnits(UNITS[settings.units]);
  for (const mode of Object.values(modes)) mode.setUnits();
  showDraw();
  units.blur(); // so the shortcuts work again right away
});

const mute = document.getElementById('mute');
let soundsSeg = null; // Sounds on or off, in Settings
function showMute() {
  mute.setAttribute('aria-pressed', String(settings.muted));
  mute.setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute');
  mute.title = settings.muted ? 'Unmute (M)' : 'Mute (M)';
  const value = settings.muted ? 'off' : 'on';
  if (soundsSeg && soundsSeg.value !== value) soundsSeg.set(value);
}
function setMuted(muted) {
  settings.muted = muted;
  sound.setMuted(muted);
  showMute();
  saveSettings();
}
mute.addEventListener('click', () => setMuted(!settings.muted));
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
  background: settings.background,
  blocks: settings.blocks,
});
stage.setUnits(UNITS[settings.units]);
// As showDraw does, before the modes exist
const solidOnlyNow = Boolean(UNITS[settings.units].solidOnly);
drawSeg.setDisabled('auto', solidOnlyNow);
if (solidOnlyNow) drawSeg.set('solid', false);
stage.setForceSolid(solidOnlyNow || settings.draw === 'solid');
// For checks from the browser console: add ?debug to the address
if (new URLSearchParams(location.search).has('debug')) window.stage = stage;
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

// Predict's stopwatch, shared by Predict and Composite's Predict
const timer = createTimer(document.getElementById('timer'));

const shared = {
  stage,
  getSpeed: () => settings.speed,
  getUnits: () => UNITS[settings.units],
  getDifficulty: () => difficulty,
};
const panes = (key) => ({
  controls: document.querySelector(`.rail-left [data-key="${key}"]`),
  out: document.querySelector(`[data-out="${key}"]`),
});
const modes = {
  build: createBuildMode({
    ...shared,
    ...panes('build'),
    layerAxis: settings.layerAxis,
    onLayerAxis: (axis) => { settings.layerAxis = axis; saveSettings(); },
  }),
  predict: createPredictMode({ ...shared, ...panes('predict'), timer }),
  hunt: createHuntMode({ ...shared, ...panes('hunt'), worst: WORST }),
  missing: createMissingMode({ ...shared, ...panes('missing') }),
  // Composite: shapes of two or three boxes, in Build, Predict and Missing side
  'build+': createCompositeBuild({ ...shared, ...panes('build+') }),
  'predict+': createCompositePredict({ ...shared, ...panes('predict+'), timer }),
  'missing+': createCompositeMissing({ ...shared, ...panes('missing+') }),
};
const currentMode = () => document.body.dataset.mode;
// The mode on screen, with + when Composite is on (Hunt has no Composite)
const keyFor = (mode, composite) => (composite && modes[`${mode}+`] ? `${mode}+` : mode);
let currentKey = null;

// A side, or Hunt's target, changed: the mode on screen follows
document.addEventListener('side-change', (event) => modes[currentKey]?.onSides(event));

for (const button of document.querySelectorAll('.views button')) {
  button.addEventListener('click', () => stage.setView(button.dataset.value));
}

const modeSeg = document.querySelector('[data-seg="mode"]');
const modeTabs = initSegmented(modeSeg, settings.mode, (mode) => setMode(mode));
const compositeBtn = document.getElementById('composite');

// Both columns crossfade (CSS) and the stage eases to the new mode's shape
function show(mode, composite) {
  const key = keyFor(mode, composite);
  if (key === currentKey) return;
  if (currentKey) modes[currentKey].leave();
  currentKey = key;
  document.body.dataset.mode = mode;
  document.body.dataset.composite = String(key.endsWith('+'));
  if (modeTabs.value !== mode) modeTabs.set(mode);
  compositeBtn.setAttribute('aria-pressed', String(composite));
  compositeBtn.disabled = !modes[`${mode}+`];
  for (const pane of document.querySelectorAll('.mode-pane')) {
    pane.classList.toggle('is-active', pane.dataset.key === key);
  }
  modes[key].enter();
}

function setMode(mode) {
  if (!MODES.includes(mode)) return;
  settings.mode = mode;
  saveSettings();
  show(mode, settings.composite);
}

// Composite on or off. It stays as it was while Hunt is on screen.
function setComposite(on) {
  if (!modes[`${currentMode()}+`]) return;
  settings.composite = on;
  saveSettings();
  show(currentMode(), on);
}
compositeBtn.addEventListener('click', () => setComposite(!settings.composite));

// ---------- Shortcut sheet and Settings ----------

// Both are cards over a dimmed page. A click outside or Escape closes them.
function makeSheet(el, { onOpen } = {}) {
  let timer = null;
  let open = false;
  let returnTo = null;
  function toggle(next = !open) {
    if (next === open) return;
    clearTimeout(timer);
    open = next;
    if (open) {
      returnTo = document.activeElement;
      el.hidden = false;
      onOpen?.();
      requestAnimationFrame(() => el.classList.add('is-open'));
    } else {
      el.classList.remove('is-open');
      timer = setTimeout(() => { el.hidden = true; }, 160);
      if (el.contains(document.activeElement)) (returnTo ?? document.body).focus?.({ preventScroll: true });
    }
  }
  el.addEventListener('click', (event) => {
    if (!event.target.closest('.sheet-card') || event.target.closest('[data-close]')) toggle(false);
  });
  return { toggle, get open() { return open; } };
}

const sheet = makeSheet(document.getElementById('sheet'));

const settingsEl = document.getElementById('settings');
const settingsSheet = makeSheet(settingsEl, {
  onOpen() {
    showOwn();
    requestAnimationFrame(() => settingsEl.querySelector('[data-close]').focus({ preventScroll: true }));
  },
});
const openSettings = () => settingsSheet.toggle(true);
document.getElementById('settings-btn').addEventListener('click', openSettings);

lookSeg = initSegmented(settingsEl.querySelector('[data-seg="look"]'), settings.theme, (value) => setTheme(value));
soundsSeg = initSegmented(settingsEl.querySelector('[data-seg="sounds"]'), settings.muted ? 'off' : 'on', (value) => setMuted(value === 'off'));
const timerSeg = initSegmented(settingsEl.querySelector('[data-seg="show-timer"]'), settings.showTimer ? 'on' : 'off', (value) => {
  settings.showTimer = value === 'on';
  if (!settings.showTimer) timer.stop();
  saveSettings();
  showClassSettings();
});
const labelsSeg = initSegmented(settingsEl.querySelector('[data-seg="show-labels"]'), settings.labels, (value) => {
  settings.labels = value;
  saveSettings();
  showClassSettings();
});
const lineSeg = initSegmented(settingsEl.querySelector('[data-seg="label-lines"]'), settings.labelLines, (value) => {
  settings.labelLines = value;
  saveSettings();
  showClassSettings();
});
for (const item of bgItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.background));
for (const item of blockItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.blocks));

// Back to how the app first opens (your own colors stay, for next time)
document.getElementById('settings-reset').addEventListener('click', () => {
  for (const key of LOOK_AND_CLASS) settings[key] = SAVED_DEFAULTS[key];
  speedSeg.set(settings.speed);
  setDraw(settings.draw);
  units.value = settings.units;
  units.dispatchEvent(new Event('change'));
  setMuted(settings.muted);
  timerSeg.set('on');
  labelsSeg.set(settings.labels);
  lineSeg.set(settings.labelLines);
  showClassSettings();
  for (const item of bgItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.background));
  setBlocks(settings.blocks);
  smoothly(() => {
    paintPage();
    showTheme();
    stage.setTheme(settings.theme);
    stage.setBackground(settings.background);
    stage.setPalette(settings.palette);
  });
  for (const item of paletteItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.palette));
  saveSettings();
});

// ---------- Keyboard ----------

document.addEventListener('keydown', (event) => {
  if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // While the sheet is open, keys only close it (it fades out, but keys work at once)
  if (sheet.open) {
    if (key === '?' || key === '/' || key === 'Escape') sheet.toggle(false);
    event.preventDefault();
    return;
  }
  // In Settings, keys work its controls; Escape closes it
  if (settingsSheet.open) {
    if (key === 'Escape') {
      settingsSheet.toggle(false);
      event.preventDefault();
    }
    return;
  }
  // In the color menu, Space and Enter pick the color under focus
  if ((key === ' ' || key === 'Enter') && event.target.closest?.('.popover')) return;
  if (key === 'Escape' && !paletteMenu.hidden) {
    toggleMenu(false);
    event.preventDefault();
    return;
  }
  const modeKeys = modes[currentKey].keys;
  let handled = true;
  if (/^[1-4]$/.test(key)) {
    setMode(MODES[Number(key) - 1]);
  } else if (key === 'j') {
    setComposite(!settings.composite);
  } else if (key === ' ') {
    // Space always means Build, Reveal or Check, never "press the focused button"
    if (!event.repeat) modeKeys[' ']?.();
  } else if ('lxhrtkz'.includes(key) && key.length === 1 && !event.metaKey && !event.ctrlKey) {
    // L layers or Split, X hidden cubes, H hide, R random box or new problem,
    // T timer, K chisel, Z undo a chisel cut
    // (Shift+X locks the hidden cubes)
    if (!event.repeat && !(key === 't' && !settings.showTimer)) modeKeys[key === 'x' && event.shiftKey ? 'X' : key]?.();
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
  } else if (key === 'b') {
    // The next cube style (Shift+B goes back)
    const i = BLOCK_STYLES.indexOf(settings.blocks);
    setBlocks(BLOCK_STYLES[(i + (event.shiftKey ? -1 : 1) + BLOCK_STYLES.length) % BLOCK_STYLES.length]);
  } else if (key === '0') {
    stage.setView('start');
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    stage.turn(key === 'ArrowRight' ? -15 : 15);
  } else if (key === 'ArrowUp' || key === 'ArrowDown') {
    stage.tilt(key === 'ArrowUp' ? 10 : -10);
  } else if (key === 's') {
    setDraw(settings.draw === 'solid' ? 'auto' : 'solid');
  } else if (key === '?' || key === '/') {
    sheet.toggle(true);
  } else {
    handled = false;
  }
  if (handled) event.preventDefault();
});
// A focused button would otherwise click itself when Space comes back up
// (except in the color menu, where Space picks the color under focus)
document.addEventListener('keyup', (event) => {
  if (event.key === ' ' && !isTyping() && !event.target.closest?.('.popover, #settings')) event.preventDefault();
});

// `?composite` (or `?composite=0`) opens with Composite on (or off), for checks
if (params.has('composite')) settings.composite = params.get('composite') !== '0';
setMode(MODES.includes(params.get('mode')) ? params.get('mode') : settings.mode);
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
