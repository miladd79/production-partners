import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coverSourceRect,
  coverTextureTransform,
  panelSourceRect,
  HERO_GRAYSCALE
} from '../assets/js/hero-media-geometry.js';

test('legacy vendor grayscale constant remains unchanged (archived adapter)', () => {
  assert.equal(HERO_GRAYSCALE, 0.93);
});

test('coverSourceRect matches CSS object-fit cover for landscape media', () => {
  const rect = coverSourceRect(1920, 1080, 1440, 900, 0.5, 0.5);
  assert.equal(rect.sy, 0);
  assert.ok(Math.abs(rect.sw / rect.sh - 1440 / 900) < 1e-6);
  assert.ok(rect.sx > 0);
});

test('coverTextureTransform Y offset uses focalY (not 1-focalY)', () => {
  const t = coverTextureTransform(1080, 1920, 390, 844, 0.5, 0.25);
  const expectedOffsetY = (1 - t.repeatY) * 0.25;
  assert.ok(Math.abs(t.offsetY - expectedOffsetY) < 1e-9);
});

test('panelSourceRect slices four equal columns of the stage', () => {
  const a = panelSourceRect(1600, 900, 0);
  const b = panelSourceRect(1600, 900, 3);
  assert.equal(a.sx, 0);
  assert.equal(a.sw, 400);
  assert.equal(b.sx, 1200);
  assert.equal(b.sw, 400);
  assert.equal(a.sh, 900);
});


test('row UVs tile the stage from top to bottom without gaps or overlap', () => {
  for (const [w,h] of [[390,844],[768,1024],[1024,768],[1366,1024]]) {
    for (let i=0;i<4;i++) assert.deepEqual(panelSourceRect(w,h,i,4,'rows'),{sx:0,sy:i*h/4,sw:w,sh:h/4});
  }
});

test('row poster at handoff reassembles the same full-stage cover composition', async () => {
  const {rowPosterPlacement} = await import('../assets/js/hero-media-geometry.js');
  for (const [mw,mh,w,h] of [[1080,1920,390,844],[1920,1080,1024,768]]) {
    const crop=coverSourceRect(mw,mh,w,h,.4,.6);
    const scale=w/crop.sw;
    for (let i=0;i<4;i++) {
      const r=rowPosterPlacement(mw,mh,w,h,w,h/4,i,.4,.6);
      assert.ok(Math.abs(r.left+crop.sx*scale)<1e-8);
      assert.ok(Math.abs(r.top+i*h/4+crop.sy*scale)<1e-8);
      assert.ok(Math.abs(r.width-mw*scale)<1e-8);
      assert.ok(Math.abs(r.height-mh*scale)<1e-8);
    }
  }
});
