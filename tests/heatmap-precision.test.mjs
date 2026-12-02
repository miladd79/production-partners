import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('assets/js/analytics.js'),php=read('partner-console/heatmap.php'),view=read('partner-console/heatmap-view.php'),db=read('partner-console/analytics.php'),preview=read('partner-console/heatmap-preview.js');
const source=js.slice(js.indexOf(' function geometryKey('),js.indexOf(' function element('));
function fixture(r,viewport=[1536,864],scrolls=[]){
 const el={getBoundingClientRect:()=>r,querySelectorAll:()=>scrolls};
 const int=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v)));
 const run=new Function('innerWidth','innerHeight','int',source+'\nreturn {position,geometryKey};')(...viewport,int);
 return (x,y)=>run.position({clientX:x,clientY:y},el);
}
test('offset section center is exactly 50%, not viewport-relative',()=>{
 const p=fixture({left:168,top:-300,right:1368,bottom:900,width:1200,height:1200});
 assert.deepEqual(p(768,300),{x:50,y:50,x_bp:5000,y_bp:5000,geometry:'v1:1536:864:1200:1200'});
});
test('left/right edges and out of bounds',()=>{
 const p=fixture({left:168,top:20,right:1368,bottom:620,width:1200,height:600});
 assert.equal(p(168,20).x_bp,0);assert.equal(p(1368,620).x_bp,10000);
 assert.equal(p(167,20),null);
});
test('sub-percent precision and nested horizontal scrolling signature',()=>{
 const p=fixture({left:10,top:0,right:390,bottom:1000,width:380,height:1000},[390,844],[{scrollLeft:42.5,clientWidth:380,scrollWidth:1140}]);
 const e=p(201,500);assert.equal(e.x_bp,5026);assert.equal(e.geometry,'v1:390:844:380:1000:43:380:1140');
});
test('no viewport dimension filter and no image runtime',()=>{
 assert.match(php,/AVG\(COALESCE\(e\.x_bp,e\.x\*100\)\)\/10000 x/);
 assert.ok(!php.includes('AND e.geometry_key=?')&&!php.includes('pp_heatmap_manifest'));
 assert.match(preview,/radialGradient/);assert.match(view,/<iframe/);
 assert.ok(!view.includes('reference_size')&&!view.includes('alignment'));
});
test('header remains independent and gallery is settled',()=>{
 assert.match(db,/'site-header'=>'Header'/);assert.match(js,/'site-header','hero-intro','work-section'/);
 assert.match(preview,/section==='work-section'\?1:/);
 assert.match(js,/id!=='site-header'&&observation.height>area/);
});
