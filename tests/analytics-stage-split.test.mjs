import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('assets/js/analytics.js'),config=read('assets/js/hero-motion-config.js');
const extract=js.slice(js.indexOf(' const WORK_START='),js.indexOf(' function enqueue('));
function fixture(p,motion=true,cover=1000){
 const r={top:0,bottom:1000,height:1000};
 const hero={id:'hero-intro',getBoundingClientRect:()=>r},work={id:'work-section',getBoundingClientRect:()=>r};
 const window={__PP_HERO__:{motion,progress:p,stage:{getBoundingClientRect:()=>r},track:{getBoundingClientRect:()=>r},beyond:{getBoundingClientRect:()=>({top:cover})}}};
 const document={getElementById:id=>id==='hero-intro'?hero:work};
 const run=new Function('window','document','innerHeight','int','sectionSelector',extract+'\nreturn {stageRegion,stageState,sectionObservation,interactionSection,state};');
 return {x:run(window,document,1000,(v,min,max)=>Math.max(min,Math.min(max,Math.round(v))),'#hero-intro,#work-section'),hero,work};
}
test('boundary matches current motion configuration',()=>{assert.match(config,/morph: \[0\.736, 1\]/);assert.match(js,/WORK_START=0\.736/);});
test('one owner on both sides of boundary',()=>{
 for(const p of [0,.1,.4,.7,.735,.736,.8,.9,1,.5,0]){
  const {x,hero,work}=fixture(p);
  assert.equal(Boolean(x.sectionObservation(hero)),p<.736);
  assert.equal(Boolean(x.sectionObservation(work)),p>=.736);
 }
 const {x,work}=fixture(.736);assert.equal(x.state(work),'p8');assert.equal(x.sectionObservation(work).depth,0);
});
test('covered work is excluded and depth completes independently',()=>{
 let {x,work}=fixture(1,true,0);assert.equal(x.sectionObservation(work),null);
 ({x,work}=fixture(1,true,250));assert.equal(x.sectionObservation(work).height,250);assert.equal(x.sectionObservation(work).depth,10);
});
test('static fallback uses actual geometry and default state',()=>{const {x,hero,work}=fixture(0,false);assert.equal(x.state(hero),'default');assert.equal(x.state(work),'default');assert.equal(x.sectionObservation(hero).depth,10);});
test('hidden region cannot receive a click',()=>{let {x,work}=fixture(.2);assert.equal(x.interactionSection({closest:s=>s==='#hero-stage'?{}:work}),null);({x,work}=fixture(1));assert.equal(x.interactionSection({closest:s=>s==='#hero-stage'?{}:work}),work);});
