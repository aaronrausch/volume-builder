// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LAYER_COUNT, isHex, hexToRgb, rgbToHex, toOklch, fromOklch, hueStep, autoLayers, spreadLayers, layerFaces,
} from '../js/color.js';

// Distance between two colors in OKLab (about 0.02 is the smallest step people notice)
function distance(a, b) {
  const p = toOklch(a);
  const q = toOklch(b);
  const ab = (c) => [c.C * Math.cos((c.h * Math.PI) / 180), c.C * Math.sin((c.h * Math.PI) / 180)];
  const [a1, b1] = ab(p);
  const [a2, b2] = ab(q);
  return Math.hypot(p.L - q.L, a1 - a2, b1 - b2);
}

test('hex round trips through OKLCH', () => {
  for (const hex of ['#000000', '#FFFFFF', '#E8453C', '#2E8FE0', '#7B55E0', '#13703A', '#808080']) {
    assert.equal(fromOklch(toOklch(hex)), hex);
  }
  assert.deepEqual(hexToRgb('#FF0000'), [1, 0, 0]);
  assert.equal(rgbToHex([0, 0.5, 1]), '#0080FF');
  assert.ok(isHex('#a1b2c3'));
  assert.ok(!isHex('red'));
  assert.ok(!isHex(null));
});

test('fromOklch fits colors the screen cannot show', () => {
  const hex = fromOklch({ L: 0.7, C: 0.4, h: 150 }); // far too colorful
  assert.ok(isHex(hex));
  const back = toOklch(hex);
  assert.ok(Math.abs(back.L - 0.7) < 0.01, 'keeps its lightness');
  assert.ok(Math.abs(hueStep(back.h, 150)) < 3, 'keeps its hue');
});

test('hueStep goes the short way round', () => {
  assert.equal(hueStep(350, 10), 20);
  assert.equal(hueStep(10, 350), -20);
  assert.equal(hueStep(0, 180), -180);
});

const allDifferent = (layers) => layers.slice(1).every((c, i) => distance(c, layers[i]) > 0.03);

test('autoLayers with nothing picked: a smooth run, every layer different', () => {
  const layers = autoLayers([]);
  assert.equal(layers.length, LAYER_COUNT);
  assert.ok(layers.every(isHex));
  assert.ok(allDifferent(layers));
  // Lighter toward the top
  assert.ok(toOklch(layers[LAYER_COUNT - 1]).L > toOklch(layers[0]).L);
});

test('autoLayers keeps every pick exactly where it was put', () => {
  const picks = new Array(LAYER_COUNT).fill(null);
  picks[2] = '#e8453c';
  picks[7] = '#2E8FE0';
  const layers = autoLayers(picks);
  assert.equal(layers[2], '#E8453C');
  assert.equal(layers[7], '#2E8FE0');
  assert.ok(allDifferent(layers));
});

test('autoLayers blends between picks', () => {
  const picks = new Array(LAYER_COUNT).fill(null);
  picks[0] = '#FF0000';
  picks[4] = '#0000FF';
  const layers = autoLayers(picks);
  // Each step on the way is about the same size
  const steps = [1, 2, 3, 4].map((i) => distance(layers[i - 1], layers[i]));
  const most = Math.max(...steps);
  const least = Math.min(...steps);
  assert.ok(most / least < 1.6, `even steps: ${steps.map((s) => s.toFixed(3))}`);
});

test('autoLayers from one pick, or two the same: still every layer different', () => {
  for (const at of [0, 5, 11]) {
    const picks = new Array(LAYER_COUNT).fill(null);
    picks[at] = '#3366CC';
    assert.ok(allDifferent(autoLayers(picks)), `one pick at layer ${at + 1}`);
  }
  const same = new Array(LAYER_COUNT).fill(null);
  same[0] = '#3366CC';
  same[1] = '#3366CC';
  const layers = autoLayers(same);
  assert.ok(layers.slice(2).every((c, i) => distance(c, layers[i + 1]) > 0.03), 'past the picks');
  // Grays step in lightness instead
  const gray = new Array(LAYER_COUNT).fill(null);
  gray[0] = '#777777';
  assert.ok(allDifferent(autoLayers(gray)));
});

test('spreadLayers puts the first and last colors at the bottom and top', () => {
  const layers = spreadLayers(['#5B3FD1', '#F0643A', '#F7B733']);
  assert.equal(layers[0], '#5B3FD1');
  assert.equal(layers[LAYER_COUNT - 1], '#F7B733');
  assert.ok(allDifferent(layers));
});

test('layerFaces: top lighter than front, front lighter than side, on every layer', () => {
  for (const fronts of [autoLayers([]), spreadLayers(['#FFFFFF', '#FFFF00']), spreadLayers(['#000000', '#000080'])]) {
    const faces = layerFaces(fronts);
    for (let i = 0; i < LAYER_COUNT; i++) {
      const [t, f, s] = [faces.top[i], faces.front[i], faces.side[i]].map((c) => toOklch(c).L);
      assert.ok(t - f > 0.05 && f - s > 0.1, `layer ${i + 1}: ${t.toFixed(2)} ${f.toFixed(2)} ${s.toFixed(2)}`);
    }
    assert.ok(isHex(faces.edge));
  }
});

test('Grayscale: every layer gray, darkest at the bottom', () => {
  const layers = spreadLayers(['#444444', '#F2F2F2']);
  const colors = layers.map(toOklch);
  assert.ok(colors.every((c) => c.C < 0.01));
  for (let i = 1; i < LAYER_COUNT; i++) assert.ok(colors[i].L > colors[i - 1].L);
});
