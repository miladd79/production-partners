import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyStage, estimateFrameInterval, summarizeFrames, createPerformanceMonitor,
  PERFORMANCE_LIMITS } from '../assets/js/performance-monitor.js';

const initial = {
  progress: 0, motion: true, target: null, portfolio: 'closed',
  playing: true, pixelTolerance: .001, scrolling: false
};

test('classifies actual motion bands and excludes idle overlay time', () => {
  for (const [expected, props, previous] of [
    ['fullscreen', {}], ['split', { target: 1 }],
    ['cards-idle', { progress: .3995, scrolling: true }],
    ['rotation', { progress: .6, scrolling: true }],
    ['gallery-morph', { progress: .8, target: 3 }],
    ['gallery-idle', { progress: 1 }], ['reverse', { progress: .6, target: 0 }],
    ['reverse', { progress: .6, scrolling: true }, { progress: .7 }],
    ['layered', { progress: 1, target: 4 }],
    [null, { progress: 1, layered: true }],
    ['layered', { progress: 1, layered: true, scrolling: true }],
    ['page-scroll', { progress: 1, pastGallery: true, scrolling: true }],
    ['kpi', { kpi: true, progress: 1, pastGallery: true }],
    ['portfolio-opening', { portfolio: 'opening' }],
    ['portfolio-closing', { portfolio: 'closing' }],
    [null, { portfolio: 'open' }], [null, { motion: false, playing: false }]
  ]) assert.equal(classifyStage({ ...initial, ...props }, previous), expected);
});

test('estimates cadence on both 60 Hz and 120 Hz input and separates late callbacks', () => {
  for (const base of [1000 / 60, 1000 / 120]) {
    const intervals = [...Array(10).fill(base), base * 2, base * 3];
    assert.equal(estimateFrameInterval(intervals), base);
    const summary = summarizeFrames(intervals, base);
    assert.equal(summary.medianMs, base);
    assert.ok(summary.p95Ms > base && summary.p95Ms < base * 3);
    assert.deepEqual(summary.worstMs.slice(0, 2), [base * 3, base * 2]);
    assert.equal(summary.lateRatio, 2 / 12);
    assert.ok(summary.callbackRateHz < 1000 / base);
  }
  assert.equal(estimateFrameInterval([16.7]), null);
  assert.equal(summarizeFrames([16.7], null).lateRatio, null);
});

function fixture(LongTaskObserver) {
  let now = 0, id = 0, state = initial;
  const queue = new Map();
  const doc = new EventTarget();
  doc.hidden = false;
  const monitor = createPerformanceMonitor({ readState: () => state, document: doc, LongTaskObserver, clock: {
    now: () => now,
    request: callback => { queue.set(++id, callback); return id; },
    cancel: id => queue.delete(id)
  } });
  return { monitor, queue, setState: fields => { state = { ...initial, ...fields }; monitor.wake(); },
    hidden(value) { doc.hidden = value; doc.dispatchEvent(new Event('visibilitychange')); },
    step(ms = 1000 / 120) {
      now += ms;
      const callbacks = [...queue.values()]; queue.clear();
      for (const callback of callbacks) callback(now);
    }
  };
}

test('caps idle sampling and suspends on hidden, pause and destroy', () => {
  const f = fixture();
  assert.equal(f.queue.size, 0);
  f.monitor.resume();
  for (let i = 0; i < 200; i++) f.step();
  assert.equal(f.monitor.report().history[0].stage, 'fullscreen');
  assert.equal(f.queue.size, 0);
  f.setState({ target: 1 }); f.step(); f.step();
  f.hidden(true);
  assert.equal(f.queue.size, 0);
  f.step(4000);
  f.hidden(false); f.step(); f.step();
  const report = f.monitor.report();
  assert.ok(report.summaries.split.frames.worstMs[0] < 10);
  f.monitor.pause(); f.monitor.wake();
  assert.equal(f.queue.size, 0);
  f.monitor.reset();
  assert.equal(f.monitor.report().history.length, 0);
  f.monitor.resume(); f.monitor.destroy(); f.hidden(false);
  assert.equal(f.queue.size, 0);
});

test('observes long tasks only while a sampling window is open', () => {
  let active = 0, current;
  class Observer {
    static supportedEntryTypes = ['longtask'];
    constructor() { current = this; this.records = []; }
    observe() { active++; }
    takeRecords() { return this.records.splice(0); }
    disconnect() { active--; }
  }
  const f = fixture(Observer);
  f.monitor.resume(); f.step();
  assert.equal(active, 1);
  current.records.push({ startTime: 0, duration: 52 }, { startTime: 12, duration: 60 });
  f.setState({ portfolio: 'open' }); f.step();
  assert.equal(active, 0);
  assert.deepEqual(f.monitor.report().longTasks, [{ stage: 'fullscreen', startMs: 12, durationMs: 60 }]);
  f.hidden(true);
  assert.equal(active, 0);
});

test('keeps independent bounded stage samples and serializes report data', () => {
  const f = fixture(); f.monitor.resume();
  for (let i = 0; i < 50; i++) {
    f.setState({ portfolio: 'opening' });
    for (let j = 0; j < 15; j++) f.step();
    f.setState({ portfolio: 'open' }); f.step();
  }
  const exported = JSON.parse(JSON.stringify(f.monitor.report()));
  assert.equal(exported.history.length, PERFORMANCE_LIMITS.history);
  assert.equal(exported.summaries['portfolio-opening'].frames.samples, PERFORMANCE_LIMITS.intervals);
  assert.equal(exported.summaries['portfolio-opening'].windows, 50);
  assert.equal(exported.summaries['portfolio-closing'].frames, null);
  assert.equal(exported.longTasksSupported, false);
  assert.ok(!JSON.stringify(exported).includes('http'));
});
