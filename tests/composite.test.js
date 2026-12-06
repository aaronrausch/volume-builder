// Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { place, placeParts, compositeVolume, sizeLimits, isValid, findSpot, randomComposite, filledCells, visibleShares, clearView, otherSplit, MIN_VISIBLE, FACES, SLIDES } from '../js/composite.js';

const A = { tag: 'A', at: [0, 0, 0], size: [4, 3, 2] }; // 4 long, 3 wide, 2 tall

test('place: joined boxes sit outside, on the floor or on top', () => {
  assert.deepEqual(place(A, [2, 3, 4], 'right', 'start'), [4, 0, 0]);
  assert.deepEqual(place(A, [2, 1, 4], 'right', 'start'), [4, 0, 2]); // lined up with the front
  assert.deepEqual(place(A, [2, 1, 4], 'right', 'end'), [4, 0, 0]);   // lined up with the back
  assert.deepEqual(place(A, [2, 1, 4], 'right', 'middle'), [4, 0, 1]);
  assert.deepEqual(place(A, [2, 1, 4], 'left', 'start'), [-2, 0, 2]);
  assert.deepEqual(place(A, [2, 2, 1], 'back', 'start'), [0, 0, -2]);
  assert.deepEqual(place(A, [2, 2, 1], 'front', 'end'), [2, 0, 3]);
  assert.deepEqual(place(A, [2, 1, 5], 'top', 'start'), [0, 2, 0]);
  assert.deepEqual(place(A, [2, 1, 5], 'top', 'end'), [2, 2, 2]);
});

test('place: cut-outs sit inside, flush with the side and the top', () => {
  assert.deepEqual(place(A, [1, 1, 1], 'right', 'start', true), [3, 1, 2]);
  assert.deepEqual(place(A, [2, 3, 1], 'top', 'start', true), [0, 1, 0]);
  assert.deepEqual(place(A, [1, 1, 2], 'front', 'end', true), [3, 0, 2]);
});

test('compositeVolume adds joins and takes away cut-outs', () => {
  const join = [{ size: [4, 3, 2] }, { size: [2, 3, 4], to: 0, face: 'right', slide: 'start' }];
  assert.equal(compositeVolume(placeParts(join)), 24 + 24);
  const cut = [{ size: [4, 3, 2] }, { size: [2, 1, 1], face: 'top', slide: 'start', cut: true }];
  assert.equal(compositeVolume(placeParts(cut)), 24 - 2);
  const three = [...join, { size: [1, 1, 1], to: 1, face: 'top', slide: 'middle' }];
  assert.equal(compositeVolume(placeParts(three)), 49);
});

test('compositeVolume matches the cubes counted one by one', () => {
  let n = 1;
  const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) {
    const boxes = randomComposite(random, { min: 1, max: 6 });
    assert.ok(isValid(boxes), JSON.stringify(boxes));
    assert.equal(compositeVolume(placeParts(boxes)), filledCells(boxes).size, JSON.stringify(boxes));
  }
});

test('isValid catches overlaps, floating boxes and covered notches', () => {
  const a = { size: [4, 3, 2] };
  // B and C both on A's right, in the same place
  assert.ok(!isValid([a, { size: [2, 3, 2], to: 0, face: 'right', slide: 'start' }, { size: [1, 3, 1], to: 0, face: 'right', slide: 'start' }]));
  // C on the other side is fine
  assert.ok(isValid([a, { size: [2, 3, 2], to: 0, face: 'right', slide: 'start' }, { size: [1, 3, 1], to: 0, face: 'left', slide: 'start' }]));
  // A box on top over a notch in the top
  assert.ok(!isValid([a, { size: [2, 3, 1], face: 'top', slide: 'start', cut: true }, { size: [2, 3, 1], to: 0, face: 'top', slide: 'start' }]));
  // ...but beside it is fine
  assert.ok(isValid([a, { size: [2, 3, 1], face: 'top', slide: 'start', cut: true }, { size: [2, 3, 1], to: 0, face: 'top', slide: 'end' }]));
  // A cut-out as big as A leaves nothing
  assert.ok(!isValid([a, { size: [4, 3, 2], face: 'top', slide: 'start', cut: true }]));
  // Too big for the top
  assert.ok(!isValid([a, { size: [5, 1, 1], to: 0, face: 'top', slide: 'start' }]));
  // Nothing joins a cut-out
  assert.ok(!isValid([a, { size: [1, 1, 1], face: 'top', slide: 'start', cut: true }, { size: [1, 1, 1], to: 1, face: 'right', slide: 'start' }]));
});

test('sizeLimits', () => {
  const boxes = [{ size: [4, 3, 2] }, { size: [1, 1, 1], to: 0, face: 'top', slide: 'start' }];
  assert.deepEqual(sizeLimits(boxes, 1, 100), [4, 3, 100]);
  assert.deepEqual(sizeLimits([boxes[0], { ...boxes[1], cut: true }], 1, 100), [4, 3, 2]);
  assert.deepEqual(sizeLimits([boxes[0], { ...boxes[1], face: 'right' }], 1, 100), [100, 100, 100]);
});

test('findSpot moves a box to the first free side', () => {
  const boxes = [{ size: [4, 3, 2] }, { size: [2, 3, 2], to: 0, face: 'right', slide: 'start' }, { size: [1, 3, 1], to: 0, face: 'right', slide: 'start' }];
  const spot = findSpot(boxes, 2);
  assert.ok(spot);
  assert.ok(FACES.includes(spot.face) && SLIDES.includes(spot.slide));
  assert.ok(isValid(boxes.map((b, i) => (i === 2 ? { ...b, ...spot } : b))));
});

test('randomComposite gives each kind, within the sizes asked for', () => {
  for (const kind of ['two', 'three', 'cut']) {
    const boxes = randomComposite(Math.random, { min: 2, max: 5 }, kind);
    assert.equal(boxes.length, kind === 'three' ? 3 : 2);
    assert.equal(Boolean(boxes[1].cut), kind === 'cut');
    assert.ok(boxes.every((b) => b.size.every((v) => v >= 1 && v <= 5)));
    assert.ok(isValid(boxes));
  }
});

test('visibleShares: a box in front hides a smaller one behind it', () => {
  const ell = [{ size: [4, 3, 2] }, { size: [2, 3, 2], to: 0, face: 'right', slide: 'start' }];
  const [a, b] = visibleShares(ell);
  assert.equal(b, 1);
  assert.ok(a > 0.7 && a < 1, String(a)); // only the side touching B is covered
  const hidden = [{ size: [4, 4, 6] }, { size: [7, 7, 8], to: 0, face: 'front', slide: 'middle' }];
  assert.ok(visibleShares(hidden)[0] < MIN_VISIBLE);
  assert.ok(!clearView(hidden));
  assert.deepEqual(visibleShares([{ size: [4, 3, 2] }, { size: [1, 1, 1], face: 'top', slide: 'start', cut: true }]).map((s) => s === null || s > 0.9), [true, true]);
});

test('randomComposite never hides a box, even big ones', () => {
  for (const range of [{ min: 2, max: 5 }, { min: 2, max: 12 }, { min: 13, max: 50 }]) {
    for (let i = 0; i < 30; i++) assert.ok(clearView(randomComposite(Math.random, range, 'any')));
  }
});

const sameCells = (a, b) => [...filledCells(a)].sort().join(' ') === [...filledCells(b)].sort().join(' ');

test('otherSplit: an L split the other way, same cubes, same total', () => {
  const ell = [{ size: [4, 3, 2] }, { size: [2, 3, 4], to: 0, face: 'right', slide: 'start', cut: false }];
  const other = otherSplit(ell);
  assert.equal(other.length, 2);
  assert.ok(sameCells(ell, other));
  assert.deepEqual(other.map((b) => b.size), [[6, 3, 2], [2, 3, 2]]); // the floor, then the block on top
  assert.equal(other[1].face, 'top');
  assert.equal(compositeVolume(placeParts(other)), compositeVolume(placeParts(ell)));
});

test('otherSplit: a cut-out becomes boxes added up', () => {
  const notch = [{ size: [6, 4, 3] }, { size: [2, 4, 1], face: 'right', slide: 'start', cut: true }];
  assert.ok(isValid(notch));
  const other = otherSplit(notch);
  assert.ok(other.every((b) => !b.cut) && other.length <= 3);
  assert.ok(sameCells(notch, other));
  assert.equal(compositeVolume(placeParts(other)), 6 * 4 * 3 - 2 * 4 * 1);
});

test('otherSplit: two boxes that make one box', () => {
  const stack = [{ size: [4, 3, 2] }, { size: [4, 3, 2], to: 0, face: 'top', slide: 'start', cut: false }];
  assert.deepEqual(otherSplit(stack).map((b) => b.size), [[4, 3, 4]]);
});

test('otherSplit: random shapes keep every cube, never overlap, three boxes at most', () => {
  let found = 0;
  for (const range of [{ min: 1, max: 6 }, { min: 2, max: 8 }]) {
    for (let i = 0; i < 150; i++) {
      const boxes = randomComposite(Math.random, range, 'any');
      const other = otherSplit(boxes);
      if (!other) continue;
      found += 1;
      assert.ok(other.length <= 3 && other.every((b) => !b.cut));
      assert.ok(sameCells(boxes, other), JSON.stringify(boxes));
      const parts = placeParts(other);
      assert.equal(compositeVolume(parts), filledCells(boxes).size); // no overlaps
      assert.equal(parts[0].at[1], 0); // A on the floor
    }
  }
  assert.ok(found > 120, `another way for many shapes (${found} of 300)`);
});
