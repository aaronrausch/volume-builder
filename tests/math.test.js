// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  volume, hiddenCount, renderStyle, boxesWithVolume, sameBox, randomBox,
  missingSide, gridStep, formatNumber, parseSide, sideLabel, volumeLabel,
} from '../js/math.js';
import { UNITS, CUBE_LIMIT, MAX_SIDE } from '../js/config.js';

const asText = (boxes) => boxes.map((b) => b.join('×'));

test('volume', () => {
  assert.equal(volume(4, 3, 3), 36);
  assert.equal(volume(1, 1, 1), 1);
  assert.equal(volume(100, 100, 100), 1_000_000);
});

test('hiddenCount', () => {
  // SPEC §10 lists 6 here, but its own formula gives (4−1)(3−1)(3−1) = 3 × 2 × 2 = 12.
  // Counting by hand agrees: 36 cubes, 24 on the top, front or right side, 12 hidden.
  assert.equal(hiddenCount(4, 3, 3), 12);
  assert.equal(hiddenCount(5, 1, 7), 0);
  assert.equal(hiddenCount(1, 1, 1), 0);
  assert.equal(hiddenCount(12, 12, 12), 1331);
  assert.equal(hiddenCount(100, 100, 100), 970_299);
});

test('renderStyle', () => {
  assert.equal(renderStyle([12, 12, 12], 12, false), 'cubes');
  assert.equal(renderStyle([13, 2, 2], 12, false), 'solid');
  assert.equal(renderStyle([4, 3, 3], 12, true), 'solid');
  assert.equal(renderStyle([2, 2, 13], 12, false), 'solid');
  assert.equal(renderStyle([1, 1, 1], CUBE_LIMIT, false), 'cubes');
});

test('boxesWithVolume(24) gives exactly 6 boxes', () => {
  assert.deepEqual(asText(boxesWithVolume(24)), ['1×1×24', '1×2×12', '1×3×8', '1×4×6', '2×2×6', '2×3×4']);
});

test('boxesWithVolume(36) gives exactly 8 boxes', () => {
  assert.deepEqual(asText(boxesWithVolume(36)), [
    '1×1×36', '1×2×18', '1×3×12', '1×4×9', '1×6×6', '2×2×9', '2×3×6', '3×3×4',
  ]);
});

test('boxesWithVolume(24, 12) leaves out 1×1×24', () => {
  const boxes = boxesWithVolume(24, 12);
  assert.equal(boxes.length, 5);
  assert.ok(!asText(boxes).includes('1×1×24'));
});

test('boxesWithVolume edge cases', () => {
  assert.deepEqual(boxesWithVolume(1), [[1, 1, 1]]);
  assert.deepEqual(boxesWithVolume(7), [[1, 1, 7]]);
  assert.deepEqual(boxesWithVolume(101), []); // needs a side over 100
  assert.deepEqual(boxesWithVolume(997), []);
  assert.deepEqual(asText(boxesWithVolume(64)), [
    '1×1×64', '1×2×32', '1×4×16', '1×8×8', '2×2×16', '2×4×8', '4×4×4',
  ]);
  for (const n of [12, 24, 36, 48, 60, 64, 360, 720, 1000]) {
    for (const [a, b, c] of boxesWithVolume(n, MAX_SIDE)) {
      assert.equal(a * b * c, n);
      assert.ok(a <= b && b <= c && c <= MAX_SIDE);
    }
  }
});

test('sameBox compares sorted sides', () => {
  assert.equal(sameBox([2, 3, 4], [4, 3, 2]), true);
  assert.equal(sameBox([2, 3, 4], [3, 2, 4]), true);
  assert.equal(sameBox([2, 3, 4], [2, 3, 5]), false);
  assert.equal(sameBox([1, 2, 12], [2, 2, 6]), false);
});

test('randomBox stays in range', () => {
  for (let i = 0; i < 500; i++) {
    const box = randomBox(13, 50);
    assert.equal(box.length, 3);
    for (const s of box) assert.ok(Number.isInteger(s) && s >= 13 && s <= 50);
  }
  assert.deepEqual(randomBox(2, 5, () => 0), [2, 2, 2]);
  assert.deepEqual(randomBox(2, 5, () => 0.9999), [5, 5, 5]);
});

test('missingSide', () => {
  assert.equal(missingSide(36, 4, 3), 3);
  assert.equal(missingSide(1_000_000, 100, 100), 100);
  assert.equal(missingSide(24, 1, 24), 1);
});

test('gridStep', () => {
  assert.equal(gridStep(30), 1);
  assert.equal(gridStep(8), 1);
  assert.equal(gridStep(7.9), 5);
  assert.equal(gridStep(1.6), 5);
  assert.equal(gridStep(1.5), 10);
});

test('formatNumber', () => {
  assert.equal(formatNumber(1_000_000), '1,000,000');
  assert.equal(formatNumber(1728), '1,728');
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(2_000_000), '2,000,000');
});

test('parseSide accepts whole numbers 1 to 100 only', () => {
  assert.equal(parseSide('12'), 12);
  assert.equal(parseSide(' 100 '), 100);
  assert.equal(parseSide('1'), 1);
  for (const bad of ['0', '101', '-3', '2.5', '', 'abc', '1e2', '4 4']) {
    assert.equal(parseSide(bad), null, `"${bad}" should be refused`);
  }
  assert.equal(parseSide('1,000', 1, 1000), 1000);
});

test('unit labels follow the units setting', () => {
  assert.equal(sideLabel(4, UNITS.units), '4 units');
  assert.equal(sideLabel(1, UNITS.units), '1 unit');
  assert.equal(sideLabel(4, UNITS.cm), '4 cm');
  assert.equal(volumeLabel(36, UNITS.units), '36 cubic units');
  assert.equal(volumeLabel(1, UNITS.units), '1 cubic unit');
  assert.equal(volumeLabel(36, UNITS.cm), '36 cm³');
  assert.equal(volumeLabel(1_000_000, UNITS.ft), '1,000,000 ft³');
  assert.equal(volumeLabel(36, UNITS.in), '36 in³');
});
