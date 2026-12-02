import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const preview=read('partner-console/heatmap-preview.js'),parent=read('partner-console/heatmap-live.js'),css=read('partner-console/heatmap.css');
const source=preview.slice(preview.indexOf(' function splitScrollDelta('),preview.indexOf(' function clampScroll('));
function fixture({y=100,min=100,max=400,scale=.5,locked=false}={}){
 let outer=0;const listeners={};
 const window={scrollY:y,scrollTo({top}){this.scrollY=Math.round(top)},addEventListener(name,fn){listeners[name]=fn}};
 const build=new Function('window','innerHeight','range','locked',source+'\nreturn {connectScroll,routeVertical};');
 const api=build(window,800,{min,max},locked);api.connectScroll({scale:()=>scale,forward:d=>outer+=d});
 const event=(opts={})=>({cancelable:true,deltaX:0,deltaY:0,deltaMode:0,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},...opts});
 const wheel=(delta,opts={})=>{const e=event({deltaY:delta,...opts});listeners.wheel(e);return e;};
 return {window,api,listeners,wheel,event,outer:()=>outer};
}
test('downward scroll consumes inner room then forwards only residual',()=>{
 const f=fixture({y:380});assert.ok(f.wheel(40).prevented);assert.equal(f.window.scrollY,400);assert.equal(f.outer(),30);
 f.wheel(60);assert.equal(f.window.scrollY,400);assert.equal(f.outer(),90);
});
test('upward scroll crosses top, no trap, reversal immediately scrolls inner',()=>{
 const f=fixture({y:120});f.wheel(-40);assert.equal(f.window.scrollY,100);assert.equal(f.outer(),-30);
 f.wheel(-20);assert.equal(f.outer(),-50);f.wheel(40);assert.equal(f.window.scrollY,180);assert.equal(f.outer(),-50);
});
test('fixed stage and short section forward all input both ways',()=>{
 for(const locked of [true,false]){const f=fixture({y:200,min:200,max:200,locked});f.wheel(75);f.wheel(-20);assert.equal(f.window.scrollY,200);assert.equal(f.outer(),55);}
});
test('fractional wheel input accumulates without false handoff',()=>{
 const f=fixture({scale:1});for(let i=0;i<10;i++)f.wheel(.2);
 assert.equal(f.window.scrollY,102);assert.equal(f.outer(),0);
});
test('horizontal scrolling and zoom shortcuts not intercepted',()=>{
 const f=fixture();assert.ok(!f.wheel(10,{deltaX:30}).prevented);assert.ok(!f.wheel(10,{ctrlKey:true}).prevented);assert.ok(!f.wheel(10,{shiftKey:true}).prevented);assert.equal(f.window.scrollY,100);assert.equal(f.outer(),0);
});
test('line and page wheel units normalized',()=>{
 const f=fixture({y:400});f.wheel(3,{deltaMode:1});f.wheel(1,{deltaMode:2});assert.equal(f.outer(),448);
});
test('touch screen position is independent of iframe moving in panel',()=>{
 const f=fixture({y:400});
 f.listeners.touchstart({touches:[{identifier:1,screenX:10,screenY:100}]});
 let e=f.event({touches:[{identifier:1,screenX:10,screenY:70,clientY:0}]});f.listeners.touchmove(e);assert.ok(e.prevented);assert.equal(f.outer(),30);
 e=f.event({touches:[{identifier:1,screenX:10,screenY:40,clientY:0}]});f.listeners.touchmove(e);assert.equal(f.outer(),60);
 f.listeners.touchend();e=f.event({touches:[{identifier:1,screenX:10,screenY:10}]});f.listeners.touchmove(e);assert.ok(!e.prevented);
});
test('keyboard scroll moves panel at boundary',()=>{
 const f=fixture({y:400});const e=f.event({key:'ArrowDown',target:{closest:()=>null}});f.listeners.keydown(e);assert.ok(e.prevented);assert.equal(f.outer(),40);
});
test('parent hands off to nearest scrollable ancestor and remaining document',()=>{
 const code=parent.slice(parent.indexOf(' function forwardScroll('),parent.indexOf(' function size('));
 const body={},html={},el={parentElement:body,scrollHeight:1000,clientHeight:400,scrollTop:580,scrollTo({top}){this.scrollTop=top}};
 const stage={parentElement:el};let outer=0;
 const run=new Function('stage','document','getComputedStyle','window','disposed','root',code+'\nreturn forwardScroll;')(stage,{body,documentElement:html},()=>({overflowY:'auto'}),{scrollBy({top}){outer+=top}},false,{isConnected:true});
 run(50);assert.equal(el.scrollTop,600);assert.equal(outer,30);run(-40);assert.equal(el.scrollTop,560);assert.equal(outer,30);
});
test('bridge connected on ready, loading frame cannot trap pointer',()=>{
 assert.match(parent,/preview\.connectScroll\(\{scale:\(\)=>scale,forward:forwardScroll\}\)/);
 assert.match(css,/\.hm-live-stage iframe\{pointer-events:none/);
 assert.match(css,/\.hm-live\[data-ready="1"\] iframe\{opacity:1;pointer-events:auto\}/);
});
