// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  volume, hiddenCount, renderStyle, boxesWithVolume, sameBox, randomBox,
  missingSide, gridStep, formatNumber, parseSide, sideLabel, volumeLabel, buildTimeline,
  growTimeline, skipCount, boxText, levelView, upOnScreen, levelGlyph, randomBuildSide, randomBuildBox
} from '../js/math.js';
import { UNITS, CUBE_LIMIT, MAX_SIDE, BUILD } from '../js/config.js';

const asText = (boxes) => boxes.map((b) => b.join('×'));

test('volume', () => {
  assert.equal(volume(4, 3, 3), 36);
  assert.equal(volume(1, 1, 1), 1);
  assert.equal(volume(100, 100, 100), 1_000_000);
});

test('hiddenCount', () => {
  // (4−1)(3−1)(3−1) = 3 × 2 × 2 = 12. Counting by hand agrees: 36 cubes,
  // 24 on the top, front or right side, 12 hidden. (The spec once said 6.)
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

test('no build takes longer than 8 s at Normal speed', () => {
  for (let l = 1; l <= CUBE_LIMIT; l++) for (let w = 1; w <= CUBE_LIMIT; w++) for (let h = 1; h <= CUBE_LIMIT; h++) {
    const t = buildTimeline([l, w, h], 'cubes');
    assert.ok(t.total <= BUILD.maxSeconds + 1e-9, `${l}×${w}×${h} cubes take ${t.total} s`);
  }
  for (const h of [1, 2, 13, 50, 100]) {
    const t = buildTimeline([100, 100, h], 'solid');
    assert.ok(t.total <= BUILD.maxSeconds, `100×100×${h} solid takes ${t.total} s`);
  }
});

test('cube builds: the base, then one landing per layer', () => {
  const t = buildTimeline([4, 3, 3], 'cubes');
  assert.equal(t.base.length, 12, 'a base of 12 drops one cube at a time');
  assert.deepEqual(t.base[0].cells, [[0, 0]], 'starting at the back left');
  assert.deepEqual(t.base[11].cells, [[3, 2]], 'ending at the front right');
  assert.ok(t.baseEnd >= 2 && t.baseEnd <= 4, `base takes ${t.baseEnd} s`);
  assert.deepEqual(t.layers.map((x) => x.k), [2, 3]);
  assert.ok(Math.abs(t.layers[1].land - t.layers[0].land - BUILD.layerGap) < 1e-9, 'layers land 0.6 s apart');
  const big = buildTimeline([8, 5, 2], 'cubes');
  assert.equal(big.base.length, 5, 'a base of 40 drops one row at a time');
  assert.equal(big.base[0].cells.length, 8);
  const all = new Set(big.base.flatMap((x) => x.cells.map(String)));
  assert.equal(all.size, 40, 'every base cube drops once');
  const tall = buildTimeline([12, 12, 12], 'cubes');
  assert.ok(tall.layers[1].land - tall.layers[0].land < BUILD.layerGap, 'tall boxes space layers closer');
  assert.deepEqual(buildTimeline([5, 5, 1], 'cubes').layers, []);
});

test('solid builds: a 1 s slab, then a 2 to 4 s rise', () => {
  const t = buildTimeline([20, 20, 13], 'solid');
  assert.equal(t.base, 1);
  assert.ok(t.rise >= 2 && t.rise <= 4);
  assert.equal(buildTimeline([20, 20, 100], 'solid').rise, 4);
  assert.equal(buildTimeline([20, 20, 1], 'solid').rise, 0);
});

test('Missing side grows one slice at a time, never past 8 s', () => {
  const t = growTimeline(3, 'cubes');
  assert.deepEqual(t.slices.map((x) => x.k), [2, 3], 'the first slice is already there');
  assert.ok(t.slices[0].start >= BUILD.lead, 'the old slices clear away first');
  assert.equal(t.slices[1].land - t.slices[0].land, BUILD.layerGap);
  for (let n = 1; n <= CUBE_LIMIT; n++) {
    assert.ok(growTimeline(n, 'cubes').total <= BUILD.maxSeconds, `${n} slices`);
  }
  assert.deepEqual(growTimeline(1, 'cubes').slices, []);
  const solid = growTimeline(50, 'solid');
  assert.ok(solid.rise >= 2 && solid.rise <= 4 && solid.total <= BUILD.maxSeconds);
  assert.equal(growTimeline(1, 'solid').rise, 0);
});

test('skipCount keeps the running count short', () => {
  assert.equal(skipCount(12, 1), '12');
  assert.equal(skipCount(12, 3), '12, 24, 36');
  assert.equal(skipCount(12, 5), '12, 24, 36, 48, 60');
  assert.equal(skipCount(12, 8), '12, 24, 36, … 96');
  assert.equal(skipCount(10000, 100), '10,000, 20,000, 30,000, … 1,000,000');
});

test('boxText', () => {
  assert.equal(boxText([2, 3, 4]), '2 × 3 × 4');
  assert.equal(boxText([100, 100, 100]), '100 × 100 × 100');
});

// Level and its arrow (free rotation). Directions are unit vectors.
const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const DEG = Math.PI / 180;

test('levelView keeps the turn and the tilt of an upright view', () => {
  // The start view: turned 35° toward the right side, 62° down from straight above
  const theta = 35 * DEG;
  const phi = 62 * DEG;
  const toward = [Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)];
  const up = [-Math.cos(phi) * Math.sin(theta), Math.sin(phi), -Math.cos(phi) * Math.cos(theta)];
  const v = levelView(toward, up);
  assert.ok(close(v.theta, theta) && close(v.phi, phi));
});

test('levelView turns a view from below into the same tilt from above', () => {
  const theta = 20 * DEG;
  const below = 120 * DEG; // 30° under the floor
  const toward = [Math.sin(below) * Math.sin(theta), Math.cos(below), Math.sin(below) * Math.cos(theta)];
  const v = levelView(toward, [0, -1, 0]);
  assert.ok(close(v.theta, theta));
  assert.ok(close(v.phi, 60 * DEG));
});

test('levelView from straight above keeps the way the screen faces', () => {
  // Looking straight down with screen-up pointing to the back (-z): the front view's turn, 0
  assert.ok(close(levelView([0, 1, 0], [0, 0, -1]).theta, 0));
  assert.ok(close(levelView([0, 1, 0], [0, 0, -1]).phi, 0));
  // Screen-up pointing to -x: turned a quarter toward the right side
  assert.ok(close(levelView([0, 1, 0], [-1, 0, 0]).theta, 90 * DEG));
});

test('upOnScreen says which way is up and whether the box is level', () => {
  assert.deepEqual(upOnScreen([0, 1, 0]), { angle: 0, level: true });
  assert.equal(upOnScreen([0, 0.9, 0.43]).level, true);          // tilted toward the class, still upright
  assert.equal(upOnScreen([0, 0, 1]).level, true);               // straight down from above
  assert.equal(upOnScreen([0, -1, 0]).level, false);             // upside-down
  assert.ok(close(Math.abs(upOnScreen([0, -1, 0]).angle), Math.PI));
  assert.ok(close(upOnScreen([1, 0, 0]).angle, 90 * DEG));       // lying on its side: up points right
  assert.equal(upOnScreen([0, 0.6, -0.8]).level, true);          // seen from under the floor, still standing
  assert.equal(upOnScreen([0, -0.6, -0.8]).level, false);        // upside-down, seen from below
  assert.equal(upOnScreen([Math.sin(5 * DEG), Math.cos(5 * DEG), 0]).level, false); // rolled 5°
});

// A small seeded generator, so the counts are the same every run
function seeded(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

test('randomBuildSide is mostly 1 to 10, sometimes 11 to 20, rarely more', () => {
  const random = seeded(7);
  const n = 20000;
  let small = 0, mid = 0, big = 0, max = 0, min = Infinity;
  for (let i = 0; i < n; i++) {
    const s = randomBuildSide(random);
    if (s <= 10) small++; else if (s <= 20) mid++; else big++;
    max = Math.max(max, s);
    min = Math.min(min, s);
  }
  assert.ok(small / n > 0.79 && small / n < 0.85);
  assert.ok(mid / n > 0.13 && mid / n < 0.17);
  assert.ok(big / n > 0.02 && big / n < 0.04);
  assert.equal(min, 1);
  assert.ok(max <= 100 && max > 60);
  assert.ok(randomBuildBox(random).every((s) => Number.isInteger(s) && s >= 1 && s <= 100));
});

test('levelGlyph: the arrow tips and shortens with the box, and stays in the button', () => {
  const tip = (g) => g.arrow.match(/L(-?[\d.]+) (-?[\d.]+)/).slice(1).map(Number);
  const upright = levelGlyph([0, 1, 0]);
  assert.deepEqual(tip(upright), [12, 5]);                 // straight up, full length
  assert.equal(upright.floor.ry, 0.05);                     // the floor seen edge on
  const start = levelGlyph([0, 0.88, 0.47]);
  assert.ok(tip(start)[1] > 5 && tip(start)[1] < 12);       // up, a little shorter
  assert.ok(start.floor.ry > 2.5 && start.floor.ry < 3.5);    // the floor seen from above
  const over = levelGlyph([0, -0.76, 0.65]);
  assert.ok(tip(over)[1] > 12);                             // upside-down: it hangs down
  assert.ok(levelGlyph([0, 0.02, 1]).arrow.includes('a1 1')); // from straight above: a dot
  assert.equal(levelGlyph([0, 0.02, 1]).floor.ry, 6.5);      // in a full circle
  for (const up of [[0, 1, 0], [0, 0.88, 0.47], [0, -1, 0], [0, -0.76, 0.65], [0.7, 0.7, 0.1]]) {
    const g = levelGlyph(up);
    const nums = g.arrow.match(/-?[\d.]+/g).map(Number);
    assert.ok(nums.every((n) => n >= 0 && n <= 24), `inside the button: ${g.arrow}`);
    assert.ok(g.floor.cy - g.floor.ry >= 0 && g.floor.cy + g.floor.ry <= 24);
  }
});
