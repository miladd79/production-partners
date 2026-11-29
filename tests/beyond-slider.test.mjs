import test from 'node:test';
import assert from 'node:assert/strict';
import {BD_SLIDER_TIMING,BD_SLIDER_SWIPE,nextSlide,prevSlide,swipeDirection} from '../assets/js/beyond-slider.js';
test('editorial slider loops indefinitely, skips failed slides and handles one image',()=>{
  let i=0; const order=[];
  for(let step=0;step<7;step++){i=nextSlide(i,3);order.push(i);}
  assert.deepEqual(order,[1,2,0,1,2,0,1]);
  assert.equal(nextSlide(0,3,new Set([1])),2);
  assert.equal(nextSlide(2,3,new Set([0,1])),2);
  assert.equal(nextSlide(0,1),0);
  assert.equal(BD_SLIDER_TIMING.hold,5000);
  assert.equal(BD_SLIDER_TIMING.fade,850);
});
test('editorial slider steps backward and resolves horizontal drag intent',()=>{
  let i=2; const order=[];
  for(let step=0;step<7;step++){i=prevSlide(i,3);order.push(i);}
  assert.deepEqual(order,[1,0,2,1,0,2,1]);
  assert.equal(prevSlide(0,3,new Set([2])),1);
  assert.equal(prevSlide(1,3,new Set([0,2])),1);
  assert.equal(prevSlide(0,1),0);
  assert.equal(swipeDirection(-BD_SLIDER_SWIPE.threshold,0),1);
  assert.equal(swipeDirection(BD_SLIDER_SWIPE.threshold,0),-1);
  assert.equal(swipeDirection(20,0),0);
  assert.equal(swipeDirection(-80,90),0);
});
