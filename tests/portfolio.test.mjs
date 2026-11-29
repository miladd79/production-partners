import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapPhoto, shouldDismissSheet } from '../assets/js/portfolio.js';

test('portfolio manual navigation wraps safely',()=>{
  assert.equal(wrapPhoto(0,-1,5),4);
  assert.equal(wrapPhoto(4,1,5),0);
  assert.equal(wrapPhoto(0,1,0),0);
  assert.equal(wrapPhoto(1,-6,5),0);
});
test('sheet dismiss requires distance or deliberate quick downward flick',()=>{
  assert.equal(shouldDismissSheet(112,500),true);
  assert.equal(shouldDismissSheet(70,80),true);
  assert.equal(shouldDismissSheet(60,300),false);
  assert.equal(shouldDismissSheet(-150,20),false);
});
