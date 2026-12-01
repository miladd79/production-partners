import test from 'node:test';
import assert from 'node:assert/strict';
import { KINETIC_PRESETS, kineticOrder, kineticBottomInset, kineticEarlyBottomInset, KINETIC_EARLY_FRACTION, kineticRevealTiming, kineticUnitDelay } from '../assets/js/kinetic-text.js';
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
  assert.deepEqual([900,705,844,640,1024].map(kineticBottomInset),[36,28,34,26,41]);
});

test('early service reveal starts closer to the bottom than default',()=>{
  assert.equal(KINETIC_EARLY_FRACTION, 1);
  for (const h of [900,705,844,640,1024]) {
    assert.equal(kineticEarlyBottomInset(h),0);
    assert.ok(kineticEarlyBottomInset(h)<kineticBottomInset(h));
  }
});

test('viewport copy has bounded delay and quick headings as well as body text',()=>{
  for(const mode of Object.keys(KINETIC_PRESETS)){
    const preset=kineticRevealTiming(mode,'quick',300);
    assert.ok(preset.duration<=280);
    assert.equal(preset.delay,100);
    assert.ok(kineticUnitDelay(preset,31)<=240);
    assert.ok(kineticRevealTiming(mode,undefined,0).duration<=420);
  }
  assert.equal(kineticUnitDelay(kineticRevealTiming('simple','quick',0),0),0);
});
