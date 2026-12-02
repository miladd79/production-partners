import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const navigation=read('assets/js/anchor-navigation.js'),header=read('components/header.php'),markup=read('components/project-handoff.php'),form=read('assets/js/project-handoff.js'),main=read('assets/js/main.js'),heroSource=read('assets/js/hero-controller.js'),stage=read('assets/js/hero-stage-scroll.js'),collector=read('assets/js/analytics.js'),anchors=read('assets/js/heatmap-anchors.js'),registry=read('partner-console/heatmap-anchor-registry.php'),db=read('partner-console/analytics.php'),preview=read('partner-console/heatmap-preview.js');
function fixture({motion=true,reduce=false,previewMode=false,motionOff=false}={}){
 let y=0,now=0,seq=0,cancelled=0,focused='',pushes=0;
 const frames=new Map(),winEvents=new Map(),docEvents=new Map(),attrs=new Set();
 const root={dataset:{heatmapPreview:previewMode?'1':'0',motion:motionOff?'off':'on'},setAttribute:n=>attrs.add(n),removeAttribute:n=>attrs.delete(n)};
 const node=(id,top)=>({id,getBoundingClientRect:()=>({top:top-y}),hasAttribute:()=>false,setAttribute(){},focus(){focused=id;}});
 const targets={main:node('main',0),'page-top':node('page-top',0),'selected-work':node('selected-work',2800),'why-partner':node('why-partner',4300),'how-we-work':node('how-we-work',6100),testimonials:node('testimonials',7300)};
 const hero={motion,distance:2800,track:{getBoundingClientRect:()=>({top:-y})},work:node('work-section',1800),heading:{querySelector:()=>node('work-title',0)},stageScroll:{cancel(){cancelled++;}},request(){}};
 const location={hash:'',href:'https://example.test/'};
 const history={state:null,replaceState(s){this.state=s;},pushState(s,_,hash){pushes++;this.state=s;location.hash=hash;location.href='https://example.test/'+hash;}};
 const document={documentElement:root,scrollingElement:{scrollHeight:10000},hidden:false,getElementById:id=>targets[id]||null,querySelector:()=>({getBoundingClientRect:()=>({bottom:88})}),addEventListener:(name,fn)=>docEvents.set(name,fn)};
 const window={__PP_BOOT_SCROLL__:{release(){}},scrollTo({top}){y=Math.round(top);},addEventListener:(name,fn)=>winEvents.set(name,fn)};
 const build=new Function('window','document','matchMedia','location','history','performance','requestAnimationFrame','cancelAnimationFrame','getY','innerHeight',navigation.replaceAll('export function','function').replace(/\bscrollY\b/g,'getY()')+'\nreturn {initAnchorNavigation,anchorDestination,anchorDuration,anchorEase};');
 const api=build(window,document,()=>({matches:reduce,addEventListener(){}}),location,history,{now:()=>now},fn=>{frames.set(++seq,fn);return seq;},id=>frames.delete(id),()=>y,900);
 api.initAnchorNavigation(hero,{close(){}});
 function click(hash,opts={}){
  let prevented=false;
  const link={target:'',hasAttribute:()=>false,getAttribute:()=>hash};
  docEvents.get('click')?.({button:0,target:{closest:()=>link},preventDefault(){prevented=true;},...opts});
  return prevented;
 }
 function tick(ms){now+=ms;const batch=[...frames.values()];frames.clear();for(const fn of batch)fn(now);}
 return {api,hero,targets,click,tick,attrs,frames,winEvents,location,history,y:()=>y,focus:()=>focused,cancelled:()=>cancelled,pushes:()=>pushes};
}
test('normal anchors animate and respect the fixed header',()=>{
 const f=fixture();assert.ok(f.click('#why-partner'));assert.equal(f.y(),0);assert.ok(f.attrs.has('data-anchor-scrolling'));
 f.tick(500);assert.ok(f.y()>0&&f.y()<4200);f.tick(1500);assert.equal(f.y(),4200);assert.equal(f.focus(),'why-partner');assert.ok(!f.attrs.has('data-anchor-scrolling'));assert.equal(f.pushes(),1);
});
test('work link ends at settled gallery and static work uses actual section',()=>{
 const f=fixture();f.click('#selected-work');f.tick(2000);assert.equal(f.y(),2800);assert.equal(f.focus(),'work-title');
 const s=fixture({motion:false});s.click('#selected-work');s.tick(2000);assert.equal(s.y(),1700);
});
test('new target replaces running animation; wheel interrupts without jumping',()=>{
 const f=fixture();f.click('#why-partner');f.tick(300);f.click('#how-we-work');f.tick(2000);assert.equal(f.y(),6000);
 f.click('#main');f.tick(200);const y=f.y();f.winEvents.get('wheel')();f.tick(2000);assert.equal(f.y(),y);assert.ok(!f.attrs.has('data-anchor-scrolling'));
});
test('reduced motion and motion off navigate instantly, preview stays isolated',()=>{
 for(const cfg of [{reduce:true},{motionOff:true}]){const f=fixture(cfg);f.click('#why-partner');assert.equal(f.y(),4200);assert.equal(f.frames.size,0);}
 const f=fixture({previewMode:true});assert.ok(!f.click('#why-partner'));assert.equal(f.y(),0);
});
test('history, modifiers, missing anchors and repeat links',()=>{
 const f=fixture();assert.ok(!f.click('#missing'));assert.ok(!f.click('#why-partner',{ctrlKey:true}));assert.equal(f.pushes(),0);
 f.click('#why-partner');f.tick(2000);f.click('#why-partner');assert.equal(f.pushes(),1);
 f.location.hash='';f.winEvents.get('popstate')({state:{ppAnchorY:700}});f.tick(2000);assert.equal(f.y(),700);
 f.location.hash='#selected-work';f.winEvents.get('popstate')({});f.tick(2000);assert.equal(f.y(),2800);
});
test('five priority header links and independent CTA, no old click handler',()=>{
 const nav=header.slice(header.indexOf('<nav '),header.indexOf('</nav>'));
 assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['#selected-work','#why-partner','#white-label-partnership','#how-we-work','#testimonials','#project-handoff']);
 assert.match(header,/class="brand" href="#main"/);
 assert.match(main,/initAnchorNavigation\(hero, header\)/);
 assert.ok(!heroSource.includes("closest('a[href=\"#selected-work\"]')"));
 assert.match(stage,/!document\.documentElement\.hasAttribute\('data-anchor-scrolling'\)/);
});
test('optional select placeholders are disabled and hidden, clear remains available',()=>{
 for(const [id,label,key] of [['pp-ph-project-stage','Select your current stage','stage'],['pp-ph-timeline','Select timeline','timeline']]){
  assert.ok(markup.includes('<option value="" selected disabled hidden>'+label+'</option>'));
  assert.ok(markup.includes('data-clear-select="'+key+'"'));
  assert.ok(markup.includes('id="'+id+'" name="'+key+'"'));
 }
 assert.match(form,/select\.selectedIndex=0;sync\(\)/);assert.match(form,/form\.elements\.namedItem\(key\)\.value\.trim\(\)/);
});
test('semantic tracking parity and retired header links remain count only',()=>{
 for(const key of ['capabilities','partnership','process','reviews']){
  assert.ok(collector.includes("'header-"+key+"'"));assert.ok(db.includes("'header-"+key+"'"));
  assert.ok(anchors.includes('"header-'+key+'-link"'));assert.ok(registry.includes("'header-"+key+"-link'"));
 }
 assert.match(preview,/\['header-home','header-website'\]\.includes\(p\.target_id\)/);
});

test('Google Reviews uses smooth anchor navigation',()=>{
 const f=fixture();assert.ok(f.click('#testimonials'));f.tick(500);assert.ok(f.y()>0&&f.y()<7200);f.tick(2000);assert.equal(f.y(),7200);assert.equal(f.focus(),'testimonials');
});
