import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfileController, profileSafety } from '../assets/js/adaptive-performance.js';
import { HeroLivePanels, panelBackingSize } from '../assets/js/hero-live-panels.js';
import { RENDERING_PROFILES } from '../assets/js/performance-config.js';
import { assessCalibration, createPerformanceMonitor } from '../assets/js/performance-monitor.js';

test('profile settings match the approved original and the two experimental variants', () => {
  assert.deepEqual(Object.values(RENDERING_PROFILES).map(profile => [
    profile.canvasScale, profile.galleryDesktop, profile.galleryMobile, profile.entryDesktop, profile.entryMobile
  ]), [[1, 8, 4, 8, 3], [.85, 5, 2, 5, 2], [.7, 2, 1, 2, 1]]);
  assert.ok(Object.values(RENDERING_PROFILES).every(Object.isFrozen));
  assert.deepEqual(panelBackingSize(2560, 1440, 'columns'), { width: 1920, height: 1080 });
  assert.deepEqual(panelBackingSize(390, 844, 'rows'), { width: 390, height: 844 });
});

test('quiet fullscreen and settled gallery are safe only with no visible Canvas or transition', () => {
  assert.equal(profileSafety({ motion: true, progress: 0 }), 'safe');
  assert.equal(profileSafety({ motion: true, progress: 1 }), 'safe');
  for (const [fields, reason] of [
    [{ progress: .4 }, 'unsettled-stage'], [{ queued: 0 }, 'stage-transition'],
    [{ target: 0 }, 'stage-transition'], [{ liveCanvas: true }, 'visible-live-canvas'],
    [{ layered: true }, 'unsettled-stage'], [{ moving: true }, 'scroll-or-resize'],
    [{ animating: true }, 'active-animation'], [{ modal: true }, 'modal'], [{ hidden: true }, 'tab-hidden']
  ]) assert.equal(profileSafety({ motion: true, progress: 1, ...fields }), reason);
});

test('latest valid request replaces or cancels a queued change', () => {
  let reason = 'visible-live-canvas';
  const applied = [];
  const controller = createProfileController({
    readSafety: () => reason, apply: profile => { applied.push(profile); return true; }, now: () => 10
  });
  controller.request('balanced');
  controller.request('performance');
  controller.request('constructor');
  assert.equal(controller.snapshot().pending, 'performance');
  controller.request('ultra');
  assert.equal(controller.snapshot().pending, null);
  controller.request('performance');
  controller.request('balanced');
  assert.equal(controller.snapshot().active, 'ultra');
  reason = 'safe';
  controller.check();
  controller.check();
  assert.deepEqual(applied, [RENDERING_PROFILES.balanced]);
  assert.equal(controller.snapshot().history.at(-1).event, 'applied');
});

for (const [axis, width, height] of [['columns', 2537, 1433], ['rows', 393, 849]]) {
  test(`live ${axis} keep the same crop and four complete slices with deferred allocation`, () => {
    const video = { readyState: 2, videoWidth: 1920, videoHeight: 1080, currentTime: 2 };
    const panels = new HeroLivePanels({ video, focal: [43, 62] });
    panels.setStageSize(width, height, axis);
    const draws = [];
    panels.master = { width: 2, height: 2 };
    panels.masterCtx = { drawImage: (...args) => draws.push(args) };
    panels.canvases = Array.from({ length: 4 }, () => ({ width: 2, height: 2 }));
    panels.contexts = panels.canvases.map(() => ({ drawImage() {} }));
    const faces = { angles: [0, 0, 0, 0], visibleCount: 4 };
    panels.setFaceState(faces);
    assert.equal(panels.setResolutionScale(.85), false);
    assert.equal(panels.paintFrame(), true);
    const crop = draws[0].slice(1, 5);
    for (const scale of [.85, .7, 1]) {
      const allocations = panels.resizeCount;
      panels.setFaceState();
      assert.equal(panels.setResolutionScale(scale), true);
      assert.equal(panels.resizeCount, allocations);
      panels.setFaceState(faces);
      assert.equal(panels.paintFrame(), true);
      assert.equal(panels.paintFrame(), false);
      assert.equal(panels.resizeCount, allocations + 5);
      assert.deepEqual(draws.at(-1).slice(1, 5), crop);
      const horizontal = axis === 'columns';
      const offsets = panels.slices.map(x => horizontal ? x.sx : x.sy);
      const sizes = panels.slices.map(x => horizontal ? x.sw : x.sh);
      assert.deepEqual(offsets, sizes.map((size, i) => size * i));
      assert.equal(sizes.reduce((sum, size) => sum + size), horizontal ? panels.master.width : panels.master.height);
    }
  });
}

test('slow callback cadence stays ambiguous and profile windows exclude cross-profile intervals', () => {
  assert.equal(assessCalibration([16.7]).confidence, 'insufficient');
  assert.equal(assessCalibration(Array(15).fill(33.3)).referenceIntervalMs, null);
  assert.equal(assessCalibration(Array(15).fill(33.3)).confidence, 'ambiguous-slow');
  assert.equal(assessCalibration([...Array(8).fill(8.3), ...Array(8).fill(16.7)]).confidence, 'variable');
  let now = 0;
  let next;
  let state = { motion: true, progress: 1, target: null, pixelTolerance: .001, calibration: true, profile: 'ultra' };
  const document = new EventTarget();
  const monitor = createPerformanceMonitor({
    readState: () => state, document,
    clock: { now: () => now, request: callback => { next = callback; return 1; }, cancel: () => { next = null; } }
  });
  function step(ms, count) { for (let i = 0; i < count; i++) { now += ms; next?.(now); } }
  monitor.resume();
  step(16.7, 11);
  state = { ...state, progress: .4, calibration: false, playing: true };
  step(33.3, 8);
  state = { ...state, profile: 'balanced' };
  monitor.changeProfile('balanced');
  step(900, 1);
  step(33.3, 8);
  const report = monitor.report();
  assert.equal(report.version, 2);
  assert.equal(report.profiles.ultra.calibration.samples, 10);
  assert.equal(report.profiles.ultra.summaries['cards-idle'].frames.lateRatio, 1);
  assert.equal(report.profiles.balanced.calibration.samples, 0);
  assert.equal(report.live.lateRatio, null);
  assert.ok(report.live.worstMs[0] < 34);
  monitor.destroy();
});
