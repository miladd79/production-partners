import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeroVideoController } from '../assets/js/hero-media.js';

test('decoded frame does not reveal native video before first presentation', () => {
  let callback, events = 0, id = 0;
  const frames = [];
  const previous = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = fn => { frames.push(fn); return ++id; };
  try {
    const v = { paused:false, readyState:2, error:null,
      requestVideoFrameCallback(fn){callback=fn; return ++id;}, cancelVideoFrameCallback(){},
      dispatchEvent(){events++;} };
    const c = new HeroVideoController({video:v,config:{mode:'video',video:{}},reducedMotion:{matches:false}});
    c.frameReady=true;
    c.awaitPresentation();
    assert.equal(c.surfaceReady,false);
    callback();
    assert.equal(c.surfaceReady,false);
    frames.shift()();
    assert.equal(c.surfaceReady,false);
    frames.shift()();
    assert.equal(c.surfaceReady,true);
    assert.equal(events,1);
  } finally { globalThis.requestAnimationFrame=previous; }
});

test('stale presentation callback cannot reveal a replaced source', () => {
  let callback, events=0;
  const previous=globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame=fn=>{fn();return 1;};
  try {
    const v={paused:false,readyState:2,error:null,requestVideoFrameCallback(fn){callback=fn;return 1;},cancelVideoFrameCallback(){},dispatchEvent(){events++;}};
    const c=new HeroVideoController({video:v,config:{mode:'video',video:{}},reducedMotion:{matches:false}});
    c.frameReady=true;c.awaitPresentation();
    const stale=callback;c.cancelPresentation();c.surfaceReady=false;
    stale();assert.equal(c.surfaceReady,false);assert.equal(events,0);
    c.awaitPresentation();callback();assert.equal(c.surfaceReady,true);assert.equal(events,1);
  } finally {globalThis.requestAnimationFrame=previous;}
});
