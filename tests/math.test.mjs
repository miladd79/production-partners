import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clamp,lerp,smooth,mixRect,cover} from '../assets/js/math.js';
test('interpolation endpoints',()=>{assert.equal(clamp(-2),0);assert.equal(clamp(2),1);assert.equal(lerp(5,10,.5),7.5);assert.equal(smooth(.1,.8,0),0);assert.equal(smooth(.1,.8,1),1);assert.deepEqual(mixRect([0,0,10,10],[10,20,20,40],.5),[5,10,15,25]);});
test('cover crop centred and focal aligned',()=>{assert.deepEqual(cover(1000,500,500,500),{x:250,y:0,sw:500,sh:500});assert.deepEqual(cover(500,1000,500,500,0,1),{x:0,y:500,sw:500,sh:500});});
