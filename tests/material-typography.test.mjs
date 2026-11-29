import test from 'node:test';
import assert from 'node:assert/strict';
import {MATERIAL_FRAMES,MATERIAL_TIMING,nextMaterialFrame,particlePhase} from '../assets/js/material-typography.js';
test('unlimited looping repeatedly restores the original slogan',()=>{
  let i=0;const visited=[i];for(let n=0;n<9;n++){i=nextMaterialFrame(i);visited.push(i);}
  assert.equal(MATERIAL_TIMING.maxTransitions,Infinity);
  assert.deepEqual(visited,[0,1,2,0,1,2,0,1,2,0]);assert.deepEqual(MATERIAL_FRAMES[1],['Imagine.','Create.','Without limits.']);
});
test('directional particles start at the intended edge or center',()=>{
  assert(particlePhase(0,.3,'left')>particlePhase(1,.3,'left'));
  assert(particlePhase(1,.3,'right')>particlePhase(0,.3,'right'));
  assert(particlePhase(.5,.3,'center')>particlePhase(0,.3,'center'));
  for(const order of ['left','right','center'])for(const u of [0,.5,1]){assert.equal(particlePhase(u,0,order),0);assert.equal(particlePhase(u,1,order),1);}
});
