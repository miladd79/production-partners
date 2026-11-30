import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageSizeFor,pageStartFor,rangeLabel,dragDirection } from '../assets/js/testimonials.js';
test('valid responsive page sizes',()=>{for(const n of [1,2,4])assert.equal(pageSizeFor(String(n)),n);assert.equal(pageSizeFor(''),1);assert.equal(pageSizeFor(3),1);});
test('eight review pages never skip or overflow',()=>{for(const size of [1,2,4])for(let i=0;i<8;i++){const start=pageStartFor(i,size,8);assert.ok(start<=i&&i<start+size);assert.ok(start+size<=8);}});
test('resize preserves selected review',()=>{assert.equal(pageStartFor(6,4,8),4);assert.equal(pageStartFor(6,2,8),6);assert.equal(pageStartFor(6,1,8),6);});
test('ranges and partial final page',()=>{assert.equal(rangeLabel(0,4,8),'01–04 / 08');assert.equal(rangeLabel(4,4,8),'05–08 / 08');assert.equal(rangeLabel(7,1,8),'08 / 08');assert.equal(rangeLabel(4,4,6),'05–06 / 06');});

test('horizontal pointer drags change pages while vertical gestures and short movements do not',()=>{
  assert.equal(dragDirection(-72,8),1);
  assert.equal(dragDirection(72,-8),-1);
  assert.equal(dragDirection(-47,0),0);
  assert.equal(dragDirection(48,0),0);
  assert.equal(dragDirection(-80,62),0);
  assert.equal(dragDirection(80,-62),0);
});
