import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoPanBounds, wrapPhoto, shouldDismissSheet } from '../assets/js/portfolio.js';
import { HeroStageScroll, STAGE_SCROLL, stageIntent, stopPositions } from '../assets/js/hero-stage-scroll.js';

const auto = index => ({kind:'auto',index});
const route = (axis,y,delta) => HeroStageScroll.prototype.intent.call({
  hero:{panelAxis:axis,galleryOverlap:800}, options:STAGE_SCROLL,
  bounds:()=>({y,start:100,distance:1000})
},delta);

test('one production gesture completes rotation and morph for columns and rows',()=>{
  for(const axis of ['columns','rows']){
    for(const y of [499,500,620,836,1000])assert.deepEqual(route(axis,y,24),auto(3));
    assert.deepEqual(route(axis,100,24),auto(1));
    assert.deepEqual(route(axis,1100,24),auto(4));
    assert.deepEqual(route(axis,1100,-24),auto(1));
    assert.deepEqual(route(axis,500,-24),auto(0));
    for(const y of [501.6,620,836,1000])assert.deepEqual(route(axis,y,-24),auto(1));
    assert.deepEqual(route(axis,1900,-24),auto(3));
    assert.deepEqual(route(axis,1500,-24),auto(3));
    assert.deepEqual(route(axis,2000,-200),auto(4));
    assert.deepEqual(route(axis,2000,-24),{kind:"native"});
  }
});
test('automatic split boundary tolerates fractional viewport scroll rounding',()=>{
  for(const distance of [641,901,1575,1833]){
    const [,split]=stopPositions(0,distance);
    assert.deepEqual(stageIntent(split-1,24,0,distance,0,true),auto(3));
  }
});
test('portrait containment pan bounds preserve letterbox and vertical travel',()=>{
  assert.deepEqual(photoPanBounds(800,400,400,800,1),{x:0,y:0});
  assert.deepEqual(photoPanBounds(800,400,400,800,2),{x:0,y:200});
});
test('landscape containment pan bounds are based on the photograph, not the viewport',()=>{
  assert.deepEqual(photoPanBounds(400,800,800,400,2),{x:200,y:0});
  assert.deepEqual(photoPanBounds(400,400,800,400,3),{x:400,y:100});
});
test('zoom reset and not-yet-loaded images have safe zero pan range',()=>{
  assert.deepEqual(photoPanBounds(400,400,800,400,1),{x:0,y:0});
  assert.deepEqual(photoPanBounds(0,400,800,400,3),{x:0,y:0});
  assert.deepEqual(photoPanBounds(400,400,0,400,3),{x:0,y:0});
});
test('paging wrap and deliberate sheet dismissal retained',()=>{
  assert.equal(wrapPhoto(0,-1,3),2);assert.equal(wrapPhoto(2,1,3),0);
  assert.equal(shouldDismissSheet(130,500),true);assert.equal(shouldDismissSheet(40,500),false);
});
