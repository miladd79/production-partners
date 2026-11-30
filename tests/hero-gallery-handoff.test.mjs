import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeroStageScroll, STAGE_SCROLL } from '../assets/js/hero-stage-scroll.js';

// Deterministic wheel/RAF harness: use the actual driver, not a second router.
// A non-quiet stream is deliberately held across both gallery boundaries.
function withDriver(run) {
  let now = 0, y = 400, seq = 0;
  const frames = new Map(), callbacks = new Map();
  const track = { dataset: {}, getBoundingClientRect: () => ({ top: -y }) };
  const globals = {
    window: {
      get scrollY() { return y; }, innerHeight: 900,
      scrollTo({top}) { y = Math.round(top); },
      addEventListener(name, fn) { callbacks.set(name, fn); }
    },
    document: { hidden: false, documentElement: { hasAttribute: () => false },
      querySelector: () => null, addEventListener() {} },
    performance: { now: () => now },
    Element: class {},
    requestAnimationFrame(fn) { frames.set(++seq, fn); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); }
  };
  const previous = Object.entries(globals).map(([key]) => [key, Object.getOwnPropertyDescriptor(globalThis,key)]);
  for (const [key,value] of Object.entries(globals)) Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  try {
    const hero = { motion:true, distance:1000, galleryOverlap:600, panelAxis:'columns',
      reduce:{matches:false}, track, request(){}, renderAtOffset(){} };
    const driver = new HeroStageScroll(hero, {...STAGE_SCROLL, touch:false, rowsGalleryMs:180, galleryExitMs:100});
    function tick(ms) {
      now += ms;
      const batch = [...frames.values()]; frames.clear();
      for (const fn of batch) fn(now);
    }
    function wheel(delta, ms=40, cancelable=true) {
      tick(ms);
      let prevented=false;
      callbacks.get('wheel')({deltaX:0,deltaY:delta,deltaMode:0,timeStamp:now,cancelable,
        preventDefault(){prevented=true;}});
      if(!prevented) y += delta;
      return prevented;
    }
    run({driver,hero,tick,wheel,position:()=>y,positionAt:n=>{y=n;}});
  } finally {
    for (const [key,desc] of previous) {
      if(desc) Object.defineProperty(globalThis,key,desc);
      else delete globalThis[key];
    }
  }
}

test('continuous forward wheel releases at both gallery boundaries without a pointer event', () => withDriver(({driver,wheel,position})=>{
  assert.equal(wheel(80),true);
  assert.equal(driver.target,3);
  for(let i=0;i<5;i++) wheel(80);
  assert.equal(position(),1000);
  assert.equal(driver.target,null);
  for(let i=0;i<10;i++) assert.equal(wheel(80),true);
  assert.equal(position(),1000);
  let reachedExit=false, released=false;
  for(let i=0;i<40;i++) {
    const prevented=wheel(80);
    if(driver.target===4) reachedExit=true;
    if(!prevented && position()>1600) {released=true;break;}
  }
  assert.ok(reachedExit);
  assert.ok(released);
  assert.equal(driver.target,null);
  assert.equal(driver.wheelOwned,false);
  assert.equal(wheel(80),false);
}));

test('fresh wheel still starts the approved stack animation immediately', () => withDriver(({driver,wheel,position})=>{
  wheel(80); for(let i=0;i<5;i++) wheel(80);
  assert.equal(position(),1000);
  assert.equal(wheel(80,300),true);
  assert.equal(driver.target,4);
  for(let i=0;i<3;i++) wheel(80);
  assert.equal(position(),1600);
  assert.equal(wheel(80,300),false);
  assert.equal(position(),1680);
}));

test('downward wheel outside the completed stack is native even with stale ownership', () => withDriver(({driver,wheel,positionAt,position})=>{
  wheel(80); for(let i=0;i<5;i++) wheel(80);
  assert.equal(driver.wheelOwned,true);
  positionAt(1650);
  assert.equal(wheel(80),false);
  assert.equal(position(),1730);
  assert.equal(driver.wheelOwned,false);
}));

test('reverse return still catches the stack boundary before collapsing gallery', () => withDriver(({driver,wheel,positionAt,position})=>{
  positionAt(1800);
  assert.equal(wheel(-500),true);
  assert.equal(driver.target,4);
  for(let i=0;i<3;i++) wheel(-80);
  assert.equal(position(),1600);
  assert.equal(wheel(-80),true);
  assert.equal(position(),1600);
  assert.equal(wheel(-80,300),true);
  assert.equal(driver.target,3);
}));

test('earlier split momentum gate is not weakened by forward release cap', () => withDriver(({driver,wheel,positionAt,position})=>{
  positionAt(0);
  wheel(80);
  for(let i=0;i<65;i++) wheel(80);
  assert.equal(position(),400);
  assert.equal(driver.target,null);
  assert.equal(driver.forwardReleaseAt,null);
  assert.equal(driver.wheelOwned,true);
}));

test('cancel resets the release deadline and gesture ownership', () => withDriver(({driver,wheel})=>{
  wheel(80); for(let i=0;i<5;i++) wheel(80);
  assert.ok(driver.forwardReleaseAt!==null);
  driver.cancel();
  assert.equal(driver.forwardReleaseAt,null);
  assert.equal(driver.wheelOwned,false);
}));
