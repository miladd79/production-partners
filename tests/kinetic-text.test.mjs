import test from 'node:test';
import assert from 'node:assert/strict';
import { KINETIC_PRESETS, kineticOrder, kineticBottomInset, kineticEarlyBottomInset, KINETIC_EARLY_FRACTION } from '../assets/js/kinetic-text.js';
test('five presets and logo fallback',()=>assert.deepEqual(Object.keys(KINETIC_PRESETS),['default','edge-stagger','center-wave','line-stack','subtle','simple']));
test('edge stagger from opposite sides',()=>{
  assert.deepEqual(Array.from({length:6},(_,i)=>kineticOrder(i,6,'edge-stagger','left')),[0,1,2,3,4,5]);
  assert.deepEqual(Array.from({length:6},(_,i)=>kineticOrder(i,6,'edge-stagger','right')),[5,4,3,2,1,0]);
});
test('center wave symmetric',()=>{
  assert.deepEqual(Array.from({length:6},(_,i)=>kineticOrder(i,6,'center-wave')),[2,1,0,0,1,2]);
  assert.deepEqual(Array.from({length:9},(_,i)=>kineticOrder(i,9,'center-wave')),[4,3,2,1,0,1,2,3,4]);
});

test('activation inset scales with viewport height, not width',()=>{
  assert.deepEqual([900,705,844,640,1024].map(kineticBottomInset),[270,212,253,192,307]);
});

test('early service reveal starts closer to the bottom than default',()=>{
  assert.equal(KINETIC_EARLY_FRACTION, .84);
  for (const h of [900,705,844,640,1024]) {
    assert.equal(kineticEarlyBottomInset(h),Math.round(h*.16));
    assert.ok(kineticEarlyBottomInset(h)<kineticBottomInset(h));
  }
});
