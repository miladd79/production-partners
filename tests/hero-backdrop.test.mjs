// Adapter lifecycle test using a controlled vendor stub, not a GPU/browser test.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../assets/js/hero-flip-tiles-adapter.js', import.meta.url), 'utf8')
  .replace("import { mountFlipTiles } from '../vendor/flip-tiles/src/flip-tiles.js';", 'const mountFlipTiles = (...args) => globalThis.mountStub(...args);')
  .replace("import vendorOptions from '../vendor/flip-tiles/flip-tiles.options.js';", 'const vendorOptions = { backdropColor: "#090b0d" };')
  .replace("import { HERO_GRAYSCALE } from './hero-media-geometry.js';", 'const HERO_GRAYSCALE = 0.93;')
  .replace("import { HERO_MOTION } from './hero-motion-config.js';", 'const HERO_MOTION = { stages: { colourEnd: 0.12 } };');
const { HeroFlipTilesAdapter } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('static photo survives loading, first draw, handoff and reverse', async () => {
  globalThis.location = { origin: 'http://localhost', pathname: '/' };
  const queue = new Map(); let id = 0;
  globalThis.requestAnimationFrame = fn => (queue.set(++id, fn), id);
  globalThis.cancelAnimationFrame = n => queue.delete(n);
  const tick = () => { const callbacks = [...queue.values()]; queue.clear(); callbacks.forEach(fn => fn()); };
  const host = {style: {}, hidden: false}; const photo = {style: {}};
  let resolve, draw = 0, frameCount = 0, options;
  globalThis.mountStub = (_, opts) => {
    options = opts;
    return {ready: () => new Promise(r => {resolve = r;}), finishEntrance() {},
      getState: () => ({status: 'running', images: {ready: true}, frameCount,
        modeDiagnostics: {drawCalls: draw, contextLost: false}}), revealAt() {}, centerReveal() {}, destroy() {}};
  };
  const a = new HeroFlipTilesAdapter({host, photo, colorUrl: '/c.png', monoUrl: '/m.png', reducedMotion: {matches:false}});
  const ready = a.init(); a.onScrollProgress(0);
  assert.equal(options.backdropColor, 'transparent'); assert.equal(host.style.opacity, '0');
  assert.equal(photo.style.opacity, '1'); assert.equal(host.inert, true);
  resolve(); await ready; tick();
  assert.equal(a.surfaceReady, false); assert.equal(host.style.opacity, '0');
  assert.equal(photo.style.opacity, '1');
  draw = frameCount = 1; tick();
  assert.equal(a.surfaceReady, true); assert.equal(host.style.opacity, '1');
  assert.equal(photo.style.opacity, '1'); assert.equal(host.inert, false);
  a.onScrollProgress(.06); assert.equal(photo.style.opacity, '1');
  assert.ok(+host.style.opacity > 0 && +host.style.opacity < 1);
  a.onScrollProgress(.5); assert.equal(host.style.opacity, '0'); assert.equal(host.hidden, false);
  a.onScrollProgress(0); assert.equal(host.style.opacity, '1'); assert.equal(photo.style.opacity, '1');
  a.destroy(); assert.equal(queue.size, 0);
});

test('late ready does not reactivate an off-stage surface', async () => {
  const host = {style: {}}, photo = {style: {}};
  let resolve;
  globalThis.mountStub = () => ({ready: () => new Promise(r => {resolve = r;}), finishEntrance() {}, getState: () => ({})});
  const a = new HeroFlipTilesAdapter({host, photo, colorUrl: '/c.png', monoUrl: '/m.png', reducedMotion: {matches:false}});
  const ready = a.init(); a.onScrollProgress(.5); resolve(); await ready;
  assert.equal(host.style.opacity, '0'); assert.equal(photo.style.opacity, '1');
  assert.equal(photo.style.filter, 'grayscale(0)'); assert.equal(host.inert, true);
});
