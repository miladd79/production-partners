import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_STOPS, STAGE_SCROLL, stageIntent, stopPositions, manualPosition } from '../assets/js/hero-stage-scroll.js';
import { HERO_MOTION } from '../assets/js/hero-motion-config.js';

const auto = index => ({ kind: 'auto', index });
const manual = { kind: 'manual' }, native = { kind: 'native' };
const intent = (y, dy) => stageIntent(y, dy, 100, 1000);

test('hybrid stops: no standalone colour stop; all four rotations precede morph', () => {
  assert.deepEqual(STAGE_STOPS, [0, .4, .736, 1]);
  assert.equal(HERO_MOTION.stages.morph[0], STAGE_STOPS[2]);
  assert.equal(HERO_MOTION.stages.heading[0], STAGE_STOPS[2]);
  assert.equal(HERO_MOTION.stages.paper[0], HERO_MOTION.stages.splitMovementStart);
  assert.ok(HERO_MOTION.stages.paper[1] < STAGE_STOPS[1]); // Leave room for pixel rounding.
  assert.equal(STAGE_SCROLL.revealSplitMs, 1650);
  assert.equal(STAGE_SCROLL.galleryMs, 1200);
  assert.equal(STAGE_SCROLL.rowsGalleryMs, 1800);
});
test('forward: automatic reveal/split, manual rotation, automatic gallery, native exit', () => {
  assert.deepEqual(intent(100, 5000), auto(1));
  assert.deepEqual(intent(270, 5000), auto(1));
  assert.deepEqual(intent(500, 5000), manual);
  assert.deepEqual(intent(720, 5000), manual);
  assert.deepEqual(intent(835, 5000), manual);
  assert.deepEqual(intent(836, 5000), auto(3));
  assert.deepEqual(intent(1100, 5000), native);
});
test('reverse: automatic gallery collapse and one-gesture return from the four-card band', () => {
  assert.deepEqual(intent(1100, -5000), auto(2));
  assert.deepEqual(intent(836, -5000), auto(0));
  assert.deepEqual(intent(670, -90), auto(0));
  assert.deepEqual(intent(501, -5000), auto(0));
  assert.deepEqual(intent(500, -5000), auto(0));
  assert.deepEqual(intent(100, -5000), native);
});
test('outside hero native except wheel crossing into boundary', () => {
  assert.deepEqual(intent(1700, -100), native);
  assert.deepEqual(intent(1700, -1000), auto(3));
  assert.deepEqual(intent(20, 100), auto(0));
  assert.deepEqual(intent(20, 10), native);
  assert.deepEqual(stageIntent(100, 100, 100, 0), native);
});
test('single wheel impulse is bounded and manual scrubbing cannot cross endpoints', () => {
  const lo = 400, hi = 736;
  const move = (y, dy) => manualPosition(y, dy, lo, hi, 900, .15);
  assert.ok(Math.abs(move(lo, 5000) - 450.4) < 1e-8);
  assert.ok(Math.abs(move(600, -90) - 566.4) < 1e-8);
  assert.equal(move(730, 5000), hi);
  assert.equal(move(401, -5000), lo);
  assert.equal(move(600, 0), 600);
});
test('pixel rounding preserves zero-rotation start and completed last rotation', () => {
  for (const distance of [901, 1575, 1833, 641]) {
    const [a,b,c,d] = stopPositions(0, distance);
    assert.equal(a,0); assert.equal(d,distance);
    assert.ok(b/distance <= .4);
    assert.ok(c/distance >= .736);
    assert.deepEqual(stageIntent(b, 1, 0, distance), manual);
    assert.deepEqual(stageIntent(c, -1, 0, distance), auto(0));
  }
});

test('fractional scroll positions at zoom do not repeat automatic stages', () => {
  assert.deepEqual(intent(499.6, 100), manual);
  assert.deepEqual(intent(836.4, -100), auto(0));
  assert.deepEqual(intent(835.6, 100), auto(3));
});


test('faster production wheel and touch settings retain a manual boundary', () => {
  const lo = 400, hi = 736;
  const move = (y, delta, distance = STAGE_SCROLL.manualWheelPx) =>
    manualPosition(y, delta, lo, hi, distance, STAGE_SCROLL.maxManualStep);
  let y = lo;
  for (let i = 0; i < 4; i++) {
    y = move(y, 100);
    assert.ok(y < hi, 'four normal wheel inputs must not overshoot');
  }
  assert.equal(move(y, 100), hi);
  y = hi;
  for (let i = 0; i < 5; i++) y = move(y, -100);
  assert.equal(y, lo);
  assert.equal(move(lo, 5000), lo + (hi - lo) * .25);
  y = lo;
  for (let i = 0; i < 6; i++) y = move(y, 60, STAGE_SCROLL.manualTouchPx);
  assert.equal(y, hi);
  assert.deepEqual(intent(836, 100), auto(3));
});


test('one fresh downward gesture at gallery completes only the stack; other routes unchanged', () => {
  const route = (y, dy, overlap = 800) => stageIntent(y, dy, 100, 1000, overlap);
  assert.deepEqual(route(1100, 90), auto(4));
  assert.deepEqual(route(1099.6, 90), auto(4));
  assert.deepEqual(route(1100, 90, 0), native);
  assert.deepEqual(route(1101, 90), native);
  assert.deepEqual(route(1900, 90), native);
  assert.deepEqual(route(1900, -900), auto(3));
  assert.deepEqual(route(1100, -90), auto(2));
  assert.deepEqual(route(836, 90), auto(3));
  assert.equal(STAGE_SCROLL.galleryExitMs, 1000);
});

test('row layout: one fresh input from split or partial rotation goes straight to gallery', () => {
  const rows = (y, dy, overlap = 800) => stageIntent(y, dy, 100, 1000, overlap, true);
  assert.deepEqual(rows(100, 5000), auto(1));
  assert.deepEqual(rows(500, 12), auto(3));
  assert.deepEqual(rows(499.6, 12), auto(3));
  assert.deepEqual(rows(670, 90), auto(3));
  assert.deepEqual(rows(836, 90), auto(3));
  assert.deepEqual(rows(1100, 90), auto(4));
  assert.deepEqual(rows(1100, -90), auto(2));
  assert.deepEqual(rows(500, -90), auto(0));
  assert.deepEqual(intent(500, 12), manual);
});
