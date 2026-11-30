import test from 'node:test';
import assert from 'node:assert/strict';
import { hwwScrollTarget, hwwLeadingIndex } from '../assets/js/how-we-work.js';

test('scroll targets clamp to physical content bounds without trailing filler', () => {
  assert.deepEqual([-20, 0, 150, 500, 700].map(x => hwwScrollTarget(x, 500)), [0, 0, 150, 500, 500]);
  assert.equal(hwwScrollTarget(120, -5), 0);
});

test('native swipe tracks the leading stage and selects Deliver at the final edge', () => {
  const starts = [0, 300, 600, 900];
  assert.equal(hwwLeadingIndex(starts, 0, 540), 0);
  assert.equal(hwwLeadingIndex(starts, 290, 540), 1);
  assert.equal(hwwLeadingIndex(starts, 500, 540), 2);
  assert.equal(hwwLeadingIndex(starts, 540, 540), 3);
  assert.equal(hwwLeadingIndex(starts, 0, 0), 0);
});
