import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HeroLivePanels } from '../assets/js/hero-live-panels.js';
import { HeroVideoController } from '../assets/js/hero-media.js';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('active app does not mount or import the retired tile renderer or apply grayscale', () => {
  assert.doesNotMatch(read('assets/js/hero-controller.js'), /HeroFlipTilesAdapter|this\.tiles|grayscale\(/);
  assert.doesNotMatch(read('index.php'), /vendor\/flip-tiles/);
  assert.doesNotMatch(read('components/hero.php'), /flip-tiles-host/);
  assert.doesNotMatch(read('assets/css/main.css'), /grayscale\(/);
});

function canvas() {
  const ctx = {draws:0, drawImage(){this.draws++}};
  return {width:300,height:150,hidden:true,getContext:()=>ctx,ctx};
}
test('panel backs never draw; backing sizes do not follow scrolling; duplicate timestamps skipped', () => {
  const video = {readyState:2,videoWidth:1920,videoHeight:1080,currentTime:1};
  const p = new HeroLivePanels({video,cards:[1,2,3,4]});
  p.master=canvas(); p.masterCtx=p.master.ctx;
  p.canvases=Array.from({length:4},canvas); p.contexts=p.canvases.map(c=>c.ctx);
  p.fallbackImages=Array.from({length:4},()=>({hidden:false}));
  p.setStageSize(1440,900);
  assert.equal(p.setFaceState({angles:[0,0,0,0],visibleCount:4}),true);
  assert.equal(p.paintFrame(),true);
  assert.equal(p.resizeCount,5);
  assert.ok(p.fallbackImages.every(i=>i.hidden));
  assert.equal(p.paintFrame(),false);
  assert.equal(p.setFaceState({angles:[20,10,5,0],visibleCount:4}),false);
  video.currentTime=2; assert.equal(p.paintFrame(),true); assert.equal(p.resizeCount,5);
  p.setFaceState({angles:[180,100,30,0],visibleCount:2});
  video.currentTime=3; p.paintFrame();
  assert.deepEqual(p.contexts.map(c=>c.draws),[2,2,3,3]);
  p.setFaceState({angles:[180,180,180,180],visibleCount:0});
  video.currentTime=4; assert.equal(p.paintFrame(),false);
  assert.equal(p.countVisibleFrontFaces(),0);
  p.setFaceState({angles:[0,0,0,0],visibleCount:4});
  assert.equal(p.paintFrame({force:true}),true);
  assert.equal(p.resizeCount,5);
});

test('one play request; pending playback cannot override a later suspension', async () => {
  globalThis.document = {hidden:false};
  let finish, calls=0;
  const video = {paused:true,play(){calls++;return new Promise(r=>{finish=()=>{this.paused=false;r()}})},pause(){this.paused=true},dispatchEvent(){}};
  const c = new HeroVideoController({video,config:{mode:'video',video:{}},reducedMotion:{matches:false}});
  c.frameReady=true;
  c.setPlaybackWanted(true); c.setPlaybackWanted(true);
  await Promise.resolve(); assert.equal(calls,1);
  c.setPlaybackWanted(false); finish(); await c._playPromise;
  assert.equal(video.paused,true);
  assert.equal(c.playbackWanted,false);
});

test('a front reappearing on the same video frame copies only its missing slice', () => {
  const video = {readyState:2,videoWidth:1920,videoHeight:1080,currentTime:1.02};
  const p = new HeroLivePanels({video,cards:[1,2,3,4]});
  p.master=canvas(); p.masterCtx=p.master.ctx;
  p.canvases=Array.from({length:4},canvas);p.contexts=p.canvases.map(c=>c.ctx);
  p.setStageSize(1440,900);
  p.setFaceState({angles:[180,0,0,0],visibleCount:3});
  assert.ok(p.paintFrame({mediaTime:1}));
  p.running=true;
  p.setFaceState({angles:[80,0,0,0],visibleCount:4});
  assert.ok(p.seedFrame());
  assert.equal(p.masterCtx.draws,1);
  assert.deepEqual(p.contexts.map(c=>c.draws),[1,1,1,1]);
  assert.ok(p.canvases.every(c=>!c.hidden));
  assert.equal(p.seedFrame(),false);
});

test('replacing a source during play does not mark the new source autoplay-blocked', async () => {
  globalThis.document = {hidden:false};
  let reject;
  const video = {paused:true,play(){return new Promise((_, fail)=>{reject=fail;});},dispatchEvent(){}};
  const c = new HeroVideoController({video,config:{mode:'video',video:{}},reducedMotion:{matches:false}});
  c.source={url:'desktop.mp4'};
  c.frameReady=true;
  c.setPlaybackWanted(true);
  await Promise.resolve();
  c.source={url:'mobile.mp4'};
  reject(new Error('The old source was interrupted by load()'));
  assert.equal(await c._playPromise,false);
  assert.equal(c.autoplayRejected,false);
});

test('new media at the same timestamp invalidates the composed frame', () => {
  const video = {readyState:2,videoWidth:1920,videoHeight:1080,currentTime:0};
  const p = new HeroLivePanels({video,cards:[1,2,3,4]});
  p.master=canvas();p.masterCtx=p.master.ctx;
  p.canvases=Array.from({length:4},canvas);p.contexts=p.canvases.map(c=>c.ctx);
  p.setStageSize(1440,900);
  p.setFaceState({angles:[0,0,0,0],visibleCount:4});
  assert.ok(p.paintFrame());
  p.invalidateFrame();
  assert.ok(p.canvases.every(c=>c.hidden));
  assert.ok(p.paintFrame());
  assert.equal(p.masterCtx.draws,2);
});

test('row canvases use integral top-to-bottom source slices and reallocate only on geometry change', () => {
  const video={readyState:2,videoWidth:720,videoHeight:1280,currentTime:1};
  const p=new HeroLivePanels({video,cards:[1,2,3,4]});
  p.master=canvas();p.masterCtx=p.master.ctx;
  p.canvases=Array.from({length:4},canvas);p.contexts=p.canvases.map(c=>c.ctx);
  p.fallbackImages=Array.from({length:4},()=>({hidden:false}));
  const crops=[];p.contexts.forEach(ctx=>ctx.drawImage=(...args)=>crops.push(args.slice(1,5)));
  p.setStageSize(393,847,'rows');p.setFaceState({angles:[0,0,0,0],visibleCount:4});
  assert.ok(p.paintFrame());
  const {width:w,height:h}=p.master;
  assert.equal(h%4,0);
  assert.deepEqual(crops,Array.from({length:4},(_,i)=>[0,i*h/4,w,h/4]));
  assert.ok(p.canvases.every(c=>c.width===w&&c.height===h/4&&!c.hidden));
  const allocations=p.resizeCount;video.currentTime=2;p.paintFrame();assert.equal(p.resizeCount,allocations);
  assert.ok(p.setStageSize(393,847,'columns'));
  assert.ok(p.canvases.every(c=>c.hidden));assert.ok(p.fallbackImages.every(c=>!c.hidden));
  assert.ok(p.paintFrame({force:true}));assert.ok(p.canvases.every(c=>c.width===p.master.width/4&&c.height===p.master.height));
});
