// Five reusable motion presets inspired by Componentry, implemented without React.
// Measure original text in place; clip visual copies instead of changing glyph
// layout. All original nodes, kerning, line breaks and semantics are preserved.
export const KINETIC_PRESETS = Object.freeze({
  'default': { split: 'word', duration: 580, stagger: 58, distance: 18 },
  'edge-stagger': { split: 'char', duration: 650, stagger: 60, distance: 35 },
  'center-wave': { split: 'char', duration: 700, stagger: 75, distance: 30 },
  'line-stack': { split: 'line', duration: 700, stagger: 150, distance: 35 },
  'subtle': { split: 'block', duration: 450, stagger: 0, distance: 8 },
  'simple': { split: 'element', duration: 480, stagger: 0, distance: 8 },
});
export function kineticOrder(index, count, mode, edge = 'left') {
  if (mode === 'center-wave') return Math.floor(Math.abs(index - (count - 1) / 2));
  if (mode === 'edge-stagger' && edge === 'right') return count - 1 - index;
  return index;
}
// Start ordinary copy just inside the viewport; early labels start at its edge.
export const KINETIC_TRIGGER_FRACTION = 0.96;
export const KINETIC_EARLY_FRACTION = 1.0;
// Bound copy latency without changing the exported presets used by other timelines.
export function kineticRevealTiming(mode, speed, delay) {
  const standard=KINETIC_PRESETS[mode];
  return {...standard,duration:Math.min(standard.duration,speed==='quick'?280:420),
    stagger:Math.min(standard.stagger,mode==='line-stack'?70:32),
    delay:Math.max(0,Math.min(100,Number(delay)||0))};
}
export function kineticUnitDelay(preset, order) {
  return preset.delay+Math.min(140,order*preset.stagger);
}
function bottomInset(height, fraction) {
  return Math.max(0, Math.round(height * (1 - fraction)));
}
export function kineticBottomInset(height) {
  return bottomInset(height, KINETIC_TRIGGER_FRACTION);
}
export function kineticEarlyBottomInset(height) {
  return bottomInset(height, KINETIC_EARLY_FRACTION);
}
const EASE = 'cubic-bezier(.22,1,.36,1)';
// Shared primitive for coordinated timelines that own their own visibility trigger.
export function animateKineticUnit(node, preset, mode, edge, delay = 0) {
  const x=mode==='edge-stagger'?(edge==='right'?preset.distance:-preset.distance):0;
  const y=mode==='edge-stagger'?0:preset.distance;
  return node.animate([{opacity:0,transform:`translate(${x}px,${y}px)`},{opacity:1,transform:'translate(0,0)'}], {duration:preset.duration,delay,easing:EASE,fill:'both'});
}
function segments(text, split) {
  if (split === 'char' && typeof Intl.Segmenter === 'function') {
    return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)]
      .filter(x => /\S/u.test(x.segment)).map(x => [x.index, x.index + x.segment.length]);
  }
  if (split === 'char') {
    let offset = 0; const result = [];
    for (const char of text) { if (/\S/u.test(char)) result.push([offset, offset + char.length]); offset += char.length; }
    return result;
  }
  return [...text.matchAll(/\S+/gu)].map(m => [m.index, m.index + m[0].length]);
}
function measure(source, split) {
  const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
  const range = document.createRange(); const rects = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const [start, end] of segments(node.data, split)) {
      range.setStart(node, start); range.setEnd(node, end);
      for (const r of range.getClientRects()) if (r.width && r.height) rects.push(r);
    }
  }
  if (split !== 'line') return rects;
  const lines = [];
  for (const r of rects) {
    let line = lines.find(x => Math.abs(x.top - r.top) < 2);
    if (!line) { line = {top:r.top, bottom:r.bottom,left:r.left,right:r.right}; lines.push(line); }
    else { line.left=Math.min(line.left,r.left); line.right=Math.max(line.right,r.right); line.bottom=Math.max(line.bottom,r.bottom); }
  }
  return lines.sort((a,b)=>a.top-b.top);
}
// Partition by actual rendered positions, including font kerning and wrapping.
function clips(source, target, split) {
  if (split === 'block') return ['none'];
  const bounds = target.getBoundingClientRect(), rects = measure(source, split);
  if (!bounds.width || !bounds.height || !rects.length || rects.length > 32) return ['none'];
  const outside = 24;
  return rects.map((r,i) => {
    const prev = rects[i-1], next = rects[i+1];
    const same = x => x && Math.abs(x.top-r.top)<2;
    const left = split==='line' || !same(prev) ? -outside : (prev.right+r.left)/2-bounds.left;
    const right = split==='line' || !same(next) ? -outside : bounds.right-(r.right+next.left)/2;
    const preceding = rects.slice(0,i).reverse().find(x=>x.top<r.top-2);
    const following = rects.slice(i+1).find(x=>x.top>r.top+2);
    const top = preceding ? (preceding.bottom+r.top)/2-bounds.top : -outside;
    const bottom = following ? bounds.bottom-(r.bottom+following.top)/2 : -outside;
    return `inset(${top}px ${right}px ${bottom}px ${left}px)`;
  });
}
export function initKineticText(root = document) {
  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches || document.documentElement.dataset.motion === 'off') return;
  const states = new Map();
  const lifecycle = new AbortController();
  const options = {signal:lifecycle.signal};
  function cleanup() {
    if (states.size) return;
    triggerObserver.disconnect(); earlyObserver.disconnect(); exitObserver.disconnect();
    lifecycle.abort();
  }
  function finish(el) {
    const state = states.get(el); if (!state) return;
    states.delete(el); observerFor(el).unobserve(el); exitObserver.unobserve(el);
    for (const anim of state.animations) anim.cancel();
    state.overlay?.remove();
    if (state.source) state.source.replaceWith(...state.source.childNodes);
    el.classList.remove('kt-pending','kt-active'); el.dataset.kineticState='done';
    cleanup();
  }
  function start(el) {
    const state = states.get(el); if (!state || state.started) return;
    if (reduce.matches || document.hidden) { finish(el); return; }
    state.started=true;
    observerFor(el).unobserve(el); exitObserver.observe(el);
    try {
      const mode=el.dataset.kinetic, edge=el.dataset.kineticEdge;
      const preset=kineticRevealTiming(mode,el.dataset.kineticSpeed,el.dataset.kineticDelay);
      const animate = (node, i, count) => {
        const delay=kineticUnitDelay(preset,kineticOrder(i,count,mode,edge));
        const anim=animateKineticUnit(node,preset,mode,edge,delay);
        state.animations.push(anim);
      };
      if (preset.split==='element') { el.classList.remove('kt-pending'); animate(el,0,1); }
      else {
        const masks=clips(state.source,el,preset.split);
        const overlay=document.createElement('span'); overlay.className='kt-overlay'; overlay.setAttribute('aria-hidden','true');
        state.overlay=overlay;
        for (const [i,mask] of masks.entries()) {
          const unit=document.createElement('span'); unit.className='kt-unit';
          const copy=state.source.cloneNode(true); copy.className='kt-copy'; copy.style.clipPath=mask;
          unit.append(copy); overlay.append(unit); animate(unit,i,masks.length);
        }
        el.append(overlay);el.classList.replace('kt-pending','kt-active');
      }
      Promise.allSettled(state.animations.map(a=>a.finished)).then(()=>finish(el));
    } catch { finish(el); }
  }
  // Trigger and exit are separate: backing out of the activation band should
  // not cut off an animation that is still visible in the real viewport.
  const viewportHeight=()=>document.documentElement.clientHeight || innerHeight;
  const exitObserver=new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (!entry.isIntersecting && states.get(entry.target)?.started) finish(entry.target);
    }
  // Allow the small reveal translation at the viewport edge to finish normally.
  },{rootMargin:'16px 0px',threshold:0});
  let triggerObserver, earlyObserver;
  const observerFor = el => el.dataset.kineticPriority === 'early' ? earlyObserver : triggerObserver;
  function rebuildTrigger() {
    triggerObserver?.disconnect(); earlyObserver?.disconnect();
    // IntersectionObserver percentage root margins resolve against width, not
    // height. Use pixels so the trigger remains consistent across aspect ratios.
    function build(fraction, early) {
      const inset=bottomInset(viewportHeight(), fraction);
      const next=new IntersectionObserver(entries=>{
        if ((early ? earlyObserver : triggerObserver)!==next) return;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio>0) start(entry.target);
        }
      },{rootMargin:`0px 0px -${inset}px 0px`,threshold:[0,0.001]});
      return next;
    }
    triggerObserver=build(KINETIC_TRIGGER_FRACTION, false);
    earlyObserver=build(KINETIC_EARLY_FRACTION, true);
    for (const [el,state] of states) if (!state.started) observerFor(el).observe(el);
  }
  rebuildTrigger();
  // Elements at the end of a short page may never reach the trigger band.
  // Only at the actual document bottom, reveal remaining visible elements.
  function revealAtPageEnd() {
    const scroller=document.scrollingElement;
    if (!scroller || scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight>2) return;
    const height=viewportHeight();
    for (const [el,state] of states) {
      if (state.started) continue;
      const r=el.getBoundingClientRect();
      if (r.width && r.height && r.top<height && r.bottom>0 && r.right>0 && r.left<innerWidth) start(el);
    }
  }
  for (const el of root.querySelectorAll('[data-kinetic]')) {
    const preset=KINETIC_PRESETS[el.dataset.kinetic];
    if (!preset || el.dataset.kineticState || el.querySelector('a,button,input,[id]')) continue;
    const r=el.getBoundingClientRect();
    // Late initialization / deep link: don't hide already painted content.
    if (!r.width || !r.height || (r.top<innerHeight && r.bottom>0)) {el.dataset.kineticState='done';continue;}
    const state={source:null,overlay:null,animations:[],started:false};
    if (preset.split!=='element') {
      const source=document.createElement('span');source.className='kt-source';source.append(...el.childNodes);el.append(source);state.source=source;
    }
    states.set(el,state);el.classList.add('kt-pending');el.dataset.kineticState='pending';observerFor(el).observe(el);
  }
  const settleActive=()=>{ for(const [el,s] of states) if(s.started) finish(el); };
  const settleAll=()=>{for(const el of states.keys()) finish(el);};
  if (!states.size) { cleanup(); return; }
  addEventListener('resize',()=>{settleActive();if(states.size){rebuildTrigger();revealAtPageEnd();}},{...options,passive:true});
  addEventListener('scroll',revealAtPageEnd,{...options,passive:true});
  revealAtPageEnd();
  document.fonts?.addEventListener?.('loadingdone',settleActive,options);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)settleActive();},options);
  reduce.addEventListener?.('change',()=>{if(reduce.matches)settleAll();},options);
  document.addEventListener('pp-motion-change',()=>{if(document.documentElement.dataset.motion==='off')settleAll();},options);
  // If IO is delayed (e.g. a focused fragment), reveal on focus without delay.
  root.addEventListener('focusin',e=>{for(const el of states.keys())if(el.contains(e.target))finish(el);},options);
}
