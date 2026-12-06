// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LABEL, edgeChoices, edgeEnds, chooseEdge, floorSteps, labelLayout } from '../js/side-labels.js';

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);

test('edgeEnds: each side runs along its own axis, on the edge the signs pick', () => {
  const at = [1, 0, 2];
  const size = [4, 3, 2]; // 4 long (x), 3 wide (z), 2 tall (y)
  assert.deepEqual(edgeEnds(0, [-1, 1], at, size), [[1, 0, 5], [5, 0, 5]]);  // length: bottom front
  assert.deepEqual(edgeEnds(1, [1, -1], at, size), [[5, 0, 2], [5, 0, 5]]);  // width: bottom right
  assert.deepEqual(edgeEnds(2, [-1, 1], at, size), [[1, 0, 5], [1, 2, 5]]);  // height: left front
  // From the start view (right, top and front seen), the usual edges
  const [len, wid, hgt] = edgeChoices([1, 1, 1]);
  assert.deepEqual(len[0], [-1, 1]); // length along the bottom front
  assert.deepEqual(wid[0], [1, -1]); // width along the bottom right
  assert.deepEqual(hgt[0], [-1, 1]); // height up the left front
});

test('chooseEdge: the better edge, but no flicker at a tie', () => {
  const c = [[-1, 1], [1, -1]];
  assert.deepEqual(chooseEdge(null, c, [10, 5], 14), c[0]);
  assert.deepEqual(chooseEdge(null, c, [5, 10], 14), c[1]);
  assert.deepEqual(chooseEdge(c[0], c, [5, 10], 14), c[0], 'only 5 better: stays');
  assert.deepEqual(chooseEdge(c[0], c, [5, 30], 14), c[1], '25 better: moves');
});

test('floorSteps: ticks may follow the floor side across the edge', () => {
  assert.deepEqual(floorSteps(0, [-1, 1]), [[0, 0, 1]]);
  assert.deepEqual(floorSteps(1, [1, -1]), [[1, 0, 0]]);
  assert.equal(floorSteps(2, [-1, 1]).length, 2);
});

test('labelLayout: the line sits a fixed distance out from the box and stops short of both corners', () => {
  // A level edge 200 px long under the box's center
  const lay = labelLayout({ a: [100, 300], b: [300, 300], center: [200, 200], textW: 40, textH: 21 });
  const [A, B] = lay.line;
  assert.equal(lay.out, 1);
  assert.ok(close(A[1], 300 + LABEL.off) && close(B[1], 300 + LABEL.off), 'straight out, below');
  assert.ok(close(A[0], 100 + 20) && close(B[0], 300 - 20), 'a tenth of 200 short of each end');
  // Ticks square to a level line when no floor side fits
  const [[p, q]] = lay.ticks;
  assert.ok(close(p[0], q[0]) && close(dist(p, q), 2 * LABEL.tick));
  // The number: centered under the line, its top pad below it
  assert.ok(close(lay.text[0], 200));
  assert.ok(close(lay.text[1] - 21, 300 + LABEL.off + LABEL.pad), 'top of the digits');
  assert.equal(lay.show, 1);
});

test('labelLayout: the gap is at least 10 px and at most 26 px, and scales with u', () => {
  const short = labelLayout({ a: [0, 0], b: [60, 0], center: [30, -50] });
  assert.ok(close(short.line[0][0], 10));
  const long = labelLayout({ a: [0, 0], b: [1000, 0], center: [500, -50] });
  assert.ok(close(long.line[0][0], 26));
  const big = labelLayout({ a: [0, 0], b: [1000, 0], center: [500, -50], u: 2 });
  assert.ok(close(big.line[0][0], 52) && close(big.line[0][1], 2 * LABEL.off));
});

test('labelLayout: the line goes to the side away from the box, and keeps it while the edge is end-on', () => {
  const above = labelLayout({ a: [100, 100], b: [300, 100], center: [200, 200] });
  assert.equal(above.out, -1);
  assert.ok(above.line[0][1] < 100);
  // An end-on edge: no way to tell, so the last side stays
  assert.equal(labelLayout({ a: [200, 200], b: [200, 200], center: [200, 200], out: -1 }).out, -1);
  // A label on a tiny edge fades out
  assert.equal(labelLayout({ a: [0, 0], b: [10, 0], center: [5, -9] }).show, 0);
});

test('labelLayout: near the usual views the ticks follow the floor side', () => {
  // The floor side runs down-left at 30° from straight down: close to square to a level line
  const slant = [-Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)];
  const along = labelLayout({ a: [100, 300], b: [300, 300], center: [200, 200], floor: [slant] });
  const [[p, q]] = along.ticks;
  const dir = [(q[0] - p[0]) / dist(p, q), (q[1] - p[1]) / dist(p, q)];
  assert.ok(close(dir[0], slant[0], 1e-6) && close(dir[1], slant[1], 1e-6), 'follows the floor side');
  // A floor side far from square (60°): the ticks stay square to the line
  const steep = [-Math.sin(Math.PI / 3), Math.cos(Math.PI / 3)];
  const square = labelLayout({ a: [100, 300], b: [300, 300], center: [200, 200], floor: [steep] });
  const [[s, t]] = square.ticks;
  assert.ok(close(s[0], t[0]));
});
