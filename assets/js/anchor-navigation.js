/* One navigation clock for all same-document landing links. Keep native
 * scrolling and the Hero stage controller independent of link transitions. */
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function anchorDestination(id,target,hero,{y,max,headerBottom}){
  if(id==='main'||id==='page-top')return 0;
  const work=id==='selected-work';
  if(work&&hero.motion&&hero.distance>0)return clamp(Math.ceil(y+hero.track.getBoundingClientRect().top+hero.distance),0,max);
  const el=work?(hero.work||target):target;
  return clamp(Math.round(y+el.getBoundingClientRect().top-Math.max(0,headerBottom)-12),0,max);
}
export function anchorDuration(distance){return clamp(420+Math.sqrt(Math.abs(distance))*12,450,1200);}
export function anchorEase(t){return t*t*(3-2*t);}
export function initAnchorNavigation(hero,header){
  const root=document.documentElement;
  if(root.dataset.heatmapPreview==='1')return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let raf=0,serial=0;
  function cancel(){
    serial++;
    if(raf)cancelAnimationFrame(raf);
    raf=0;root.removeAttribute('data-anchor-scrolling');
  }
  function targetFor(hash){
    if(!hash||hash==='#')return null;
    try{return document.getElementById(decodeURIComponent(hash.slice(1)));}catch{return null;}
  }
  function destination(target){
    return anchorDestination(target.id,target,hero,{y:scrollY,max:Math.max(0,document.scrollingElement.scrollHeight-innerHeight),
      headerBottom:document.querySelector('#site-header .header-shell')?.getBoundingClientRect().bottom||0});
  }
  function focusTarget(target){
    if(!target)return;
    const el=target.id==='selected-work'?(hero.heading?.querySelector('h2')||hero.work):
      target.id==='page-top'?document.getElementById('main'):target;
    if(!el)return;
    if(!el.hasAttribute('tabindex'))el.setAttribute('tabindex','-1');
    el.focus({preventScroll:true});
  }
  function go(target,{focus=true,restore=null}={}){
    cancel();header.close();window.__PP_BOOT_SCROLL__?.release();hero.stageScroll?.cancel();
    const from=scrollY,to=target?destination(target):clamp(Number(restore)||0,0,Math.max(0,document.scrollingElement.scrollHeight-innerHeight));
    const stamp=serial;
    const finish=()=>{
      if(stamp!==serial)return;
      raf=0;window.scrollTo({top:target?destination(target):to,behavior:'instant'});
      hero.request();root.removeAttribute('data-anchor-scrolling');
      if(focus)focusTarget(target);
    };
    if(reduce.matches||root.dataset.motion==='off'||Math.abs(to-from)<2){finish();return;}
    root.setAttribute('data-anchor-scrolling','');
    const start=performance.now(),duration=anchorDuration(to-from);
    const tick=now=>{
      if(stamp!==serial)return;
      const t=clamp((now-start)/duration,0,1);
      if(t===1){finish();return;}
      window.scrollTo({top:from+(to-from)*anchorEase(t),behavior:'instant'});
      // The existing Hero scroll RAF remains the sole rendering clock.
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  }
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest?.('a[href^="#"]');
    if(!a||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;
    const hash=a.getAttribute('href'),target=targetFor(hash);
    if(!target)return;
    e.preventDefault();
    if(location.hash!==hash){
      // Remember the location being left, without erasing unrelated history metadata.
      history.replaceState({...history.state,ppAnchorY:scrollY},'',location.href);
      history.pushState({...history.state,ppAnchorY:null},'',hash);
    }
    go(target);
  });
  window.addEventListener('popstate',e=>{
    const target=targetFor(location.hash);
    if(target)go(target,{focus:false});
    else if(!location.hash)go(null,{focus:false,restore:e.state?.ppAnchorY??0});
    else cancel();
  });
  for(const name of ['wheel','touchstart','pointerdown'])window.addEventListener(name,cancel,{passive:true,capture:true});
  window.addEventListener('keydown',e=>{if(['Escape','Tab','Home','End','PageDown','PageUp','ArrowDown','ArrowUp',' '].includes(e.key))cancel();},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  reduce.addEventListener?.('change',()=>{if(reduce.matches)cancel();});
  document.addEventListener('pp-motion-change',()=>{if(root.dataset.motion==='off')cancel();});
}
