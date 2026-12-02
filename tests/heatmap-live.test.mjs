import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const preview=read('partner-console/heatmap-preview.js'),anchors=read('assets/js/heatmap-anchors.js'),registry=read('partner-console/heatmap-anchor-registry.php'),collector=read('assets/js/analytics.js'),server=read('partner-console/heatmap.php'),live=read('partner-console/live.php'),index=read('index.php'),view=read('partner-console/heatmap-view.php');
const pointSource=preview.slice(preview.indexOf(' function pointFor('),preview.indexOf(' function draw()'));
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
function fixture(r,element=null,same=true){
 const target={getBoundingClientRect:()=>r};
 const window={PPHeatmapAnchors:{locate:(_,id)=>id==='wp-print'||id==='hero-cta'?element:null,geometry:()=> 'v1:1920:1080:1920:900'}};
 return new Function('window','target','stateMatches',pointSource+'\nreturn pointFor;')(window,target,same);
}
test('same semantic click maps across different viewport layouts',()=>{
 const r=rect(100,-200,1200,900),el={getBoundingClientRect:()=>rect(750,100,180,70)};
 const p=fixture(r,el)({anchor:'wp-print',ax:.5,ay:.5,x:.1,y:.1},r);
 assert.deepEqual(p,{x:740,y:335,kind:'element'});
});
test('legacy coordinates remain visible with matching and differing geometry',()=>{
 const r=rect(12,-70,1280,600),p=fixture(r);
 assert.deepEqual(p({x:.5,y:.5,gkey:'v1:1920:1080:1920:900'},r),{x:640,y:300,kind:'geometry'});
 assert.deepEqual(p({x:.5,y:.25,gkey:'different'},r),{x:640,y:150,kind:'relative'});
 assert.equal(p({x:null,y:null},r),null);
 assert.equal(p({x:1.2,y:.3},r),null);
});
test('unique legacy control center is explicitly estimated, unknown and incompatible points stay unplotted',()=>{
 const r=rect(0,0,1000,500),el={getBoundingClientRect:()=>rect(30,50,100,40)};
 assert.deepEqual(fixture(r,el)({target_id:'hero-project-cta',x:null,y:null},r),{x:80,y:70,kind:'center'});
 assert.equal(fixture(r,el,false)({x:.5,y:.5},r),null);
 assert.equal(fixture(r,null)({target_id:'service-tab',x:null,y:null},r),null);
});
test('anchor registry parity, section-scoped server allowlist',()=>{
 const a=JSON.parse(anchors.slice(anchors.indexOf('const registry=')+15,anchors.indexOf(';\n function locate')));
 const ids=Object.values(a).flatMap(Object.keys);
 assert.equal(ids.length,83);assert.equal(new Set(ids).size,83);
 for(const [section,map] of Object.entries(a)){
  const line=registry.split('\n').find(s=>s.trim().startsWith("'"+section+"'=>"));
  assert.ok(line,section);for(const id of Object.keys(map))assert.ok(line.includes("'"+id+"'"),id);
 }
 assert.match(collector,/PPHeatmapAnchors\?\.sample/);
});
test('same source, isolated preview and no screenshot runtime',()=>{
 assert.match(live,/define\('PP_HEATMAP_PREVIEW',true\)/);
 assert.match(live,/require dirname\(__DIR__\)\.'\/index\.php'/);
 assert.match(live,/connect-src 'none'; form-action 'none'/);
 assert.match(live,/\!\$user\|\|\(int\)\$user\['must_change_password'\]/);
 assert.match(index,/\<\?php if\(\$heatmapPreview\): \?\>.*heatmap-preview\.js/);
 assert.match(index,/\<\?php else: \?\>\<script defer src="assets\/js\/analytics/);
 assert.match(collector,/dataset\.heatmapPreview==='1'\|\|window\.top!==window\.self/);
 assert.match(view,/sandbox="allow-scripts allow-same-origin"/);
 assert.ok(!server.includes('pp_heatmap_manifest')&&!server.includes('pp_heatmap_serve_reference'));
 assert.ok(!view.includes('reference_size')&&!view.includes('alignment')&&!view.includes('Compare'));
});
test('all selected viewport sizes count, no exact-size gating',()=>{
 assert.match(server,/e\.viewport=\?/);
 assert.ok(!server.includes('AND e.geometry_key=?'));
 assert.match(server,/LIMIT 20000/);
 assert.match(server,/COUNT\(\*\) events/);
 assert.match(preview,/section==='work-section'\?1:/);
});
