import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeroLivePanels } from '../assets/js/hero-live-panels.js';

function fixture(axis = 'columns') {
  const pending = new Map(), cancelled = [];
  let nextId = 0;
  const video = {
    videoWidth: 1920, videoHeight: 1080, readyState: 2, currentTime: 1,
    paused: false,
    requestVideoFrameCallback(callback) {
      pending.set(++nextId, callback);
      return nextId;
    },
    cancelVideoFrameCallback(id) { cancelled.push(id); pending.delete(id); }
  };
  const panels = new HeroLivePanels({ video });
  const calls = [];
  panels.master = { width: 2, height: 2 };
  panels.masterCtx = { drawImage: (...args) => calls.push(['master', ...args]) };
  panels.canvases = Array.from({ length: 4 }, () => ({ width: 2, height: 2, hidden: true }));
  panels.contexts = panels.canvases.map((_, i) => ({ drawImage: (...args) => calls.push([i, ...args]) }));
  panels.fallbackImages = panels.canvases.map(() => ({ hidden: false }));
  panels.setStageSize(1440, 900, axis);
  panels.setFaceState({ angles: [0, 0, 0, 0], visibleCount: 4 });
  return { panels, video, pending, cancelled, calls };
}

test('stale video-frame callbacks cannot start a second loop after modal, hidden-tab or stage suspension', t => {
  const oldDocument = globalThis.document;
  t.after(() => { if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument; });
  globalThis.document = { hidden: false };
  const { panels, pending, cancelled, calls } = fixture();
  panels.start();
  const stale = pending.get(1);
  panels.stop('tab-hidden');
  panels.start();
  stale(15, { mediaTime: 1 });
  assert.deepEqual([...pending.keys()], [2]);
  assert.deepEqual(cancelled, [1]);
  assert.equal(calls.length, 0);
  const present = pending.get(2);
  pending.delete(2);
  present(31, { mediaTime: 1.033 });
  assert.equal(panels.masterDrawCount, 1);
  assert.equal(panels.panelDrawCount, 4);
  assert.deepEqual([...pending.keys()], [3]);
  globalThis.document.hidden = true;
  const hidden = pending.get(3);
  pending.delete(3);
  hidden(48, { mediaTime: 1.066 });
  assert.equal(panels.running, false);
  assert.equal(panels.drawCount, 1);
  assert.equal(pending.size, 0);
});

for (const axis of ['columns', 'rows']) {
  test(`${axis} reuse a composed frame on reversal and reveal only painted backing stores`, () => {
    const { panels, video, calls } = fixture(axis);
    panels.setFaceState({ angles: [180, 0, 0, 0], visibleCount: 3 });
    assert.ok(panels.paintFrame({ mediaTime: 1 }));
    assert.equal(panels.canvases[0].hidden, true);
    assert.equal(panels.fallbackImages[0].hidden, false);
    panels.running = true;
    video.currentTime = 1.026;
    panels.setFaceState({ angles: [80, 0, 0, 0], visibleCount: 4 });
    assert.ok(panels.seedFrame());
    assert.equal(calls.at(-1)[0], 0);
    assert.ok(calls.slice(1).every(([, source]) => source === panels.master));
    assert.equal(panels.masterDrawCount, 1);
    assert.equal(panels.panelDrawCount, 4);
    assert.equal(panels.fallbackImages[0].hidden, true);
    assert.equal(panels.seedFrame(), false);
    panels.invalidateFrame();
    assert.ok(panels.canvases.every(canvas => canvas.hidden));
    assert.ok(panels.paintFrame({ mediaTime: 1 }));
    assert.ok(panels.canvases.every(canvas => !canvas.hidden));
  });
}

test('a failed first paint leaves all four fallbacks visible until a complete frame succeeds', () => {
  const { panels } = fixture();
  const draw = panels.contexts[2].drawImage;
  panels.contexts[2].drawImage = () => { throw new Error('Surface was unavailable'); };
  assert.equal(panels.paintFrame(), false);
  assert.ok(panels.canvases.every(canvas => canvas.hidden));
  assert.ok(panels.fallbackImages.every(img => !img.hidden));
  panels.contexts[2].drawImage = draw;
  assert.ok(panels.paintFrame());
  assert.ok(panels.canvases.every(canvas => !canvas.hidden));
});

test('a change of decoded dimensions refreshes the cached crop even at the same media time', () => {
  const { panels, video, calls } = fixture();
  assert.ok(panels.paintFrame());
  const original = calls[0].slice(2, 6);
  video.videoWidth = 720;
  video.videoHeight = 1280;
  assert.ok(panels.paintFrame());
  assert.notDeepEqual(calls[5].slice(2, 6), original);
  assert.equal(panels.resizeCount, 5);
  assert.equal(panels.paintFrame(), false);
});
