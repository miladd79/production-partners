import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HERO_MOTION, mapStops } from '../assets/js/hero-motion-config.js';

test('reference-derived defaults', () => {
  assert.equal(HERO_MOTION.perspectivePx, 1200);
  assert.equal(HERO_MOTION.splitRadiusPx, 16);
  assert.equal(HERO_MOTION.splitScale, 0.9);
  assert.equal(HERO_MOTION.rotateZOuter, 6);
  assert.equal(HERO_MOTION.stages.split[0], 0.12);
  assert.equal(HERO_MOTION.stages.split[1], 0.4);
  assert.equal(HERO_MOTION.stages.rotate[0], 0.4);
  assert.equal(HERO_MOTION.stages.rotate[1], 0.7);
});

test('mapStops mirrors Framer useTransform linear stops', () => {
  assert.equal(mapStops(0, [0, 0.4, 0.8], [0, -48, -24]), 0);
  assert.equal(mapStops(0.4, [0, 0.4, 0.8], [0, -48, -24]), -48);
  assert.equal(mapStops(0.8, [0, 0.4, 0.8], [0, -48, -24]), -24);
  assert.ok(Math.abs(mapStops(0.2, [0, 0.4], [0, 180]) - 90) < 1e-9);
  assert.ok(Math.abs(mapStops(0.6, [0.4, 0.8], [0, 180]) - 90) < 1e-9);
  assert.equal(mapStops(-1, [0, 1], [10, 20]), 10);
  assert.equal(mapStops(2, [0, 1], [10, 20]), 20);
});

test('taller stage-2 cards fit below the header, including compact and mobile layouts', async () => {
  const { tallPanelRects } = await import('../assets/js/hero-motion-config.js');
  for (const [width,height,header,mobile,compact,margin,gap] of [
    [1440,900,88,false,false,65,28], [1280,640,82,false,true,38,22],
    [390,844,68,true,false,12,18], [360,500,64,true,true,10,12]
  ]) {
    const rs = tallPanelRects({width,height,header,mobile,compact,margin,gap});
    const scale = HERO_MOTION.splitScale;
    const [x,y,w,h] = rs[0];
    const oldHeight = Math.min(height*.92,height*w/(width/4))*(compact?.78:1)*scale;
    const visibleHeight = h*scale;
    assert.ok(visibleHeight > oldHeight, {width,height,oldHeight,visibleHeight});
    assert.ok(y+h*(1-scale)/2 >= header);
    assert.ok(y+h*(1+scale)/2 <= height);
    assert.equal(rs.length,4);
    assert.ok(rs[3][0]+w <= width);
  }
});


test('gallery centers the heading and cards as one group below the header', async () => {
  const { centeredGalleryBand } = await import('../assets/js/hero-motion-config.js');
  for (const [height,header,headingHeight,headingGap,minGap,preferred,minBand] of [
    [831,88,97,20,28,498.6,156], [900,88,92,20,28,540,156],
    [550,72,61,12,16,330,156], [844,68,92,20,20,540,208],
    [480,72,82,12,16,307,208]
  ]) {
    const {headingTop,cardTop,galleryHeight} = centeredGalleryBand({height,header,headingHeight,headingGap,minGap,preferred,minBand});
    assert.ok(Math.abs((headingTop-header)-(height-cardTop-galleryHeight))<1e-8);
    assert.ok(headingTop-header>=minGap-1e-8);
    assert.ok(cardTop>=headingTop+headingHeight+headingGap);
    assert.ok(galleryHeight>0);
  }
});


test('gallery depth uses only native overlap and is reversible', async () => {
  const { galleryStackProgress } = await import('../assets/js/hero-motion-config.js');
  for (const offset of [0, 400, 999, 1000]) assert.equal(galleryStackProgress(offset,1000,800),0);
  for (const [offset,value] of [[1200,.25],[1400,.5],[1600,.75],[1800,1],[2200,1],[1400,.5],[1000,0]]) {
    assert.equal(galleryStackProgress(offset,1000,800),value);
  }
  assert.equal(galleryStackProgress(1400,1000,0),0);
  assert.equal(galleryStackProgress(1400,0,800),0);
  assert.equal(galleryStackProgress(NaN,1000,800),0);
});


test('horizontal split bands fit safely and preserve an equal visual gap', async () => {
  const { horizontalPanelRects, HERO_ROWS_QUERY } = await import('../assets/js/hero-motion-config.js');
  assert.match(HERO_ROWS_QUERY,/1024px/);
  for (const [width,height,header,compact] of [[320,480,72,true],[390,844,88,false],[768,1024,88,false],[1024,600,88,true],[1366,1024,88,false]]) {
    const gap=compact?10:14, margin=Math.max(14,Math.min(28,width*.035));
    const rects=horizontalPanelRects({width,height,header,compact,gap,margin});
    const scale=HERO_MOTION.splitScale;
    const visual=rects.map(([x,y,w,h])=>[x+w*(1-scale)/2,y+h*(1-scale)/2,w*scale,h*scale]);
    assert.equal(visual.length,4);
    for (let i=0;i<4;i++) {
      const [x,y,w,h]=visual[i];
      assert.ok(w>h && x>=margin-1e-8 && x+w<=width-margin+1e-8);
      assert.ok(y>=header && y+h<=height);
      if(i) assert.ok(Math.abs(y-visual[i-1][1]-visual[i-1][3]-gap)<1e-8);
    }
  }
});
