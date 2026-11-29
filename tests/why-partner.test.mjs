import test from 'node:test';
import assert from 'node:assert/strict';
import {countValue, nextTab, WP_COUNT_TIMING} from '../assets/js/why-partner.js';
test('metric easing is bounded, monotonic and reaches approved values',()=>{
  for(const n of [12,2000,300,5]) {
    assert.equal(countValue(n,-1),0); assert.equal(countValue(n,1),n); assert.equal(countValue(n,2),n);
    let last=0;for(let i=0;i<=100;i++){const v=countValue(n,i/100);assert.ok(v>=last&&v<=n);last=v;}
  }
  assert.equal(WP_COUNT_TIMING.duration,1100); assert.equal(WP_COUNT_TIMING.stagger,140);
});
test('manual tab keyboard navigation follows vertical desktop orientation',()=>{
  assert.equal(nextTab(0,'ArrowUp',3),2);assert.equal(nextTab(2,'ArrowDown',3),0);
  assert.equal(nextTab(1,'ArrowLeft',3),1);
  assert.equal(nextTab(1,'Home',3),0);assert.equal(nextTab(0,'End',3),2);assert.equal(nextTab(1,'Tab',3),1);
});
test('manual tab keyboard navigation follows horizontal tablet/mobile orientation',()=>{
  assert.equal(nextTab(0,'ArrowLeft',3,'horizontal'),2);
  assert.equal(nextTab(2,'ArrowRight',3,'horizontal'),0);
  assert.equal(nextTab(1,'ArrowUp',3,'horizontal'),1);
  assert.equal(nextTab(1,'Home',3,'horizontal'),0);
  assert.equal(nextTab(0,'End',3,'horizontal'),2);
});

test('precision assembly sequencing completes before idle and plus follows count',()=>{
  const t=WP_COUNT_TIMING;
  assert.ok(t.iconAt<t.numberAt && t.numberAt<t.countAt && t.countAt<t.labelAt);
  assert.ok(t.plusAt>=t.countAt+t.duration);
  assert.equal(t.plusAt+t.plus+3*t.stagger,2200);
});
