import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectVideoSource, selectPosterUrl } from '../assets/js/hero-media.js';

const videoCfg = {
  desktop: 'assets/media/hero/hero-desktop-v2.mp4',
  mobile: 'assets/media/hero/hero-mobile-v2.mp4',
  mobile_lite: 'assets/media/hero/hero-mobile-v2-lite.mp4',
  desktop_poster: 'assets/media/hero/hero-desktop-v2-poster.webp',
  mobile_poster: 'assets/media/hero/hero-mobile-v2-poster.webp',
  mobile_quality: 'lite',
  mobile_max_width: 800
};

test('desktop layout selects desktop video only', () => {
  const selected = selectVideoSource(videoCfg, { width: 1440 });
  assert.equal(selected.key, 'desktop');
  assert.equal(selected.url, videoCfg.desktop);
  assert.equal(selected.poster, videoCfg.desktop_poster);
});

test('mobile layout defaults to lite quality, not DPR-driven full', () => {
  const selected = selectVideoSource(videoCfg, { width: 390 });
  assert.equal(selected.key, 'mobile_lite');
  assert.equal(selected.url, videoCfg.mobile_lite);
  assert.equal(selected.quality, 'lite');
});

test('mobile full quality remains configurable', () => {
  const selected = selectVideoSource(videoCfg, { width: 390, forceQuality: 'full' });
  assert.equal(selected.key, 'mobile');
  assert.equal(selected.url, videoCfg.mobile);
  assert.equal(selected.quality, 'full');
});

test('poster selection follows layout', () => {
  const config = { mode: 'video', url: videoCfg.desktop_poster, video: videoCfg };
  assert.equal(selectPosterUrl(config, { width: 1200 }), videoCfg.desktop_poster);
  assert.equal(selectPosterUrl(config, { width: 400 }), videoCfg.mobile_poster);
});
