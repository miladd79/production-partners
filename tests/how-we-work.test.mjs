import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVisibleStep, HWW_DURATIONS, HWW_REST } from '../assets/js/how-we-work.js';
test('full blueprint sequence is 16 seconds with an explicit rest slot',()=>{
  assert.equal(HWW_DURATIONS.reduce((a,b)=>a+b, HWW_REST),16000);
  const visible = new Set([0,1,2,3]);
  assert.deepEqual([0,1,2,3,4].map(i=>nextVisibleStep(visible,i)),[0,1,2,3,-1]);
});
test('mobile scheduling skips all offscreen stages',()=>{
  const visible = new Set([1,3]);
  assert.deepEqual([0,1,2,3,4].map(i=>nextVisibleStep(visible,i)),[1,1,3,3,-1]);
  assert.equal(nextVisibleStep(new Set(),0),-1);
});
