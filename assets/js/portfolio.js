import { animateKineticUnit, KINETIC_PRESETS } from './kinetic-text.js';
import { swipeDirection } from './beyond-slider.js';

const EASE = 'cubic-bezier(.22,1,.36,1)';
export const PORTFOLIO_SHEET_QUERY = '(max-width:1024px), (pointer:coarse) and (max-width:1366px)';
export function wrapPhoto(index, step, length) { return length > 0 ? ((index + step) % length + length) % length : 0; }
export function shouldDismissSheet(dy, elapsed) { return dy > 110 || (dy > 48 && dy / Math.max(1, elapsed) > .55); }

export function initPortfolio(hero) {
  const dialog = document.querySelector('#project-dialog');
  const data = document.querySelector('#portfolio-data');
  if (!dialog?.showModal || !data) return;
  let projects;
  try { projects = JSON.parse(data.textContent); } catch { return; }
  const root = document.documentElement, q = s => dialog.querySelector(s);
  const shell = q('.portfolio-shell'), body = q('.portfolio-body'), stage = q('.portfolio-stage');
  const main = q('#dialog-image'), incoming = q('.portfolio-incoming'), thumbs = q('.portfolio-thumbs');
  const collection = q('.portfolio-collection'), empty = q('.portfolio-empty'), count = q('.portfolio-count');
  const closeBtn = q('.dialog-close'), zoomBtn = q('.portfolio-zoom'), expandBtn = q('.portfolio-expand');
  const contact = q('.portfolio-contact'), contactHref = contact.getAttribute('href');
  const modes = [...dialog.querySelectorAll('[data-portfolio-mode]')], steps = [...dialog.querySelectorAll('[data-portfolio-step]')];
  const sheet = matchMedia(PORTFOLIO_SHEET_QUERY), reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => !reduce.matches && root.dataset.motion !== 'off' && !document.hidden && !!Element.prototype.animate;
  let project = null, origin = null, saved = null, view = 'overview', index = -1;
  let closing = false, transition = 0, photoRequest = 0, desired = -1, fade = null, drag = null, swipe = null;
  let failed = new Set(), animations = new Set(), ghost = null, collectionBuilt = false;
  let pendingLoad = null;
  const notify = () => document.dispatchEvent(new Event('pp-portfolio-change'));
  function runAnimation(el, frames, duration, delay = 0) {
    if (!motion()) return Promise.resolve();
    const a = el.animate(frames, {duration, delay, easing:EASE, fill:'both'});
    animations.add(a);
    return a.finished.catch(()=>{}).finally(()=>{animations.delete(a);a.cancel();});
  }
  function cancelAnimations() {
    for (const a of animations) a.cancel();
    animations.clear(); ghost?.remove(); ghost = null;
    dialog.removeAttribute('data-opening');
  }
  function cancelLoad() { pendingLoad?.(); pendingLoad = null; }
  // Bounded, cancellable decode. A slow or broken file never replaces a good photo.
  function loadPhoto(url) {
    cancelLoad();
    return new Promise(resolve => {
      const probe = new Image(); let done = false, timer;
      const finish = ok => { if(done)return;done=true;clearTimeout(timer);probe.onload=probe.onerror=null; if(pendingLoad===cancel)pendingLoad=null;resolve(ok); };
      const cancel = () => finish(false);
      pendingLoad=cancel;
      probe.onload=async()=>{try{await probe.decode?.();}catch{}finish(probe.naturalWidth>0);};
      probe.onerror=()=>finish(false); timer=setTimeout(()=>finish(false),12000);probe.src=url;
      if(probe.complete && probe.naturalWidth>0) probe.onload();
    });
  }
  function clearFade() { if (fade) {fade.cancel();fade=null;} incoming.style.opacity='';incoming.removeAttribute('src'); }
  function setZoom(on) {
    stage.toggleAttribute('data-zoomed',on);zoomBtn.setAttribute('aria-pressed',String(on));
    zoomBtn.querySelector('span').textContent=on?'Reset zoom':'Zoom';
    if(!on){const sc=q('.portfolio-image-space');sc.scrollTop=0;sc.scrollLeft=0;}
  }
  function updateControls() {
    const available=project.images.length-failed.size;
    const position=index<0?0:project.images.slice(0,index+1).filter((_,i)=>!failed.has(i)).length;
    count.textContent=String(position).padStart(2,'0')+' / '+String(available).padStart(2,'0');
    for (const b of dialog.querySelectorAll('[data-photo-index]')) {
      const n=Number(b.dataset.photoIndex);b.disabled=failed.has(n);b.hidden=failed.has(n);
      if(n===index)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
    }
    steps.forEach(b=>b.disabled=available<2);
    expandBtn.hidden=index<0;zoomBtn.hidden=view!=='immersive'||index<0;
    q('.portfolio-navigation').hidden=available<2;
    empty.hidden=index>=0;main.hidden=index<0;
    if(available===0&&project.images.length)empty.querySelector('span').textContent='Photographs are currently unavailable.';
    modes.filter(b=>b.dataset.portfolioMode!=='overview').forEach(b=>b.disabled=available===0);
  }
  function photoButton(url,i,large=false) {
    const b=document.createElement('button');b.type='button';b.dataset.photoIndex=i;
    b.setAttribute('aria-label',`Show photograph ${i+1}`);
    const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
    img.src=url;
    b.append(img);
    if(large){const label=document.createElement('span');label.textContent=`Photograph ${String(i+1).padStart(2,'0')}`;b.append(label);}
    return b;
  }
  function setView(next,focus=false) {
    if(!project || closing || !['overview','collection','immersive'].includes(next))return;
    if(next!=='overview' && project.images.length===failed.size)return;
    view=next;shell.dataset.view=next;setZoom(false);body.scrollTop=0;
    modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.portfolioMode===next)));
    if(next==='collection'&&!collectionBuilt){collection.replaceChildren(...project.images.map((u,i)=>photoButton(u,i,true)));collectionBuilt=true;}
    collection.hidden=next!=='collection';updateControls();
    if(focus)modes.find(b=>b.dataset.portfolioMode===next)?.focus({preventScroll:true});
  }
  async function selectPhoto(i, initial=false) {
    if(!project || !dialog.open || closing || i<0 || i>=project.images.length || failed.has(i))return false;
    if(i===index && !initial){++photoRequest;cancelLoad();clearFade();desired=index;return true;}
    const token=++photoRequest, currentProject=project;desired=i;clearFade();setZoom(false);
    const ok=await loadPhoto(project.images[i]);
    if(token!==photoRequest || currentProject!==project || !dialog.open || closing)return false;
    if(!ok){failed.add(i);desired=index;updateControls();if(index<0){const next=project.images.findIndex((_,j)=>!failed.has(j));if(next>=0)return selectPhoto(next,true);empty.querySelector('span').textContent='Photographs are currently unavailable.';}return false;}
    const url=project.images[i];
    if(index>=0 && !initial && view!=='collection' && motion()){
      incoming.src=url;try{await incoming.decode?.();}catch{}
      if(token!==photoRequest || closing || !dialog.open)return false;
      incoming.style.opacity='1';
      const a=incoming.animate([{opacity:0},{opacity:1}],{duration:450,easing:'ease',fill:'both'});fade=a;
      await a.finished.catch(()=>{});
      if(token!==photoRequest || closing || !dialog.open){a.cancel();return false;}
      main.src=url; main.alt=`${project.title} — photograph ${i+1}`;index=i;desired=i;clearFade();
    }else{main.src=url;main.alt=`${project.title} — photograph ${i+1}`;index=i;desired=i;}
    updateControls();return true;
  }
  function step(delta) {
    if(!project || view==='collection' || project.images.length<2)return;
    let next=desired>=0?desired:index;
    for(let j=0;j<project.images.length;j++){next=wrapPhoto(next,delta,project.images.length);if(!failed.has(next)){void selectPhoto(next);break;}}
  }
  function kinetic(el, mode, delay) {
    if(!motion())return;
    try {const a=animateKineticUnit(el,KINETIC_PRESETS[mode],mode,'left',delay);animations.add(a);a.finished.catch(()=>{}).finally(()=>{animations.delete(a);a.cancel();});}catch{}
  }
  function makeGhost(from,to,opening) {
    if(!origin || !project || project.placeholder || !motion() || sheet.matches || !from.width || !to.width)return Promise.resolve();
    const img=origin.querySelector('.card-back img');if(!img?.complete || !img.naturalWidth)return Promise.resolve();
    const el=document.createElement('img');el.className='portfolio-ghost';el.alt='';el.setAttribute('aria-hidden','true');el.src=img.currentSrc||img.src;
    Object.assign(el.style,{left:`${to.left}px`,top:`${to.top}px`,width:`${to.width}px`,height:`${to.height}px`});dialog.append(el);ghost=el;
    const transform=`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${from.width/to.width},${from.height/to.height})`;
    const frames=opening?[{transform,opacity:1},{transform:'none',opacity:1,offset:.72},{transform:'none',opacity:0}]:[{transform:'none',opacity:0},{transform:'none',opacity:1,offset:.18},{transform,opacity:1}];
    return runAnimation(el,frames,opening?550:380).finally(()=>{el.remove();if(ghost===el)ghost=null;});
  }
  async function open(card) {
    if(dialog.open || saved)return;
    const selected=projects[Number(card.dataset.index)];if(!selected)return;
    origin=card;project=selected;closing=false;const run=++transition;++photoRequest;
    failed=new Set();collectionBuilt=false;index=-1;desired=-1;clearFade();main.removeAttribute('src');main.alt='';
    q('#dialog-title').textContent=project.title;q('#dialog-note').textContent=project.description;
    q('.portfolio-tags').replaceChildren(...project.tags.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
    contact.setAttribute('href',contactHref.startsWith('mailto:')?contactHref+(contactHref.includes('?')?'&':'?')+'subject='+encodeURIComponent('Project inquiry — '+project.title):contactHref);
    empty.querySelector('span').textContent='Project photography coming soon.';
    thumbs.replaceChildren(...project.images.map((u,i)=>photoButton(u,i)));collection.replaceChildren();
    setView('overview');
    // Reuse the already decoded cover immediately; subsequent photographs load on demand.
    const cover=card.querySelector('.card-back img');
    const coverIndex=Number(card.dataset.coverIndex||0);
    if(project.images[coverIndex] && cover?.complete && cover.naturalWidth && !card.hasAttribute('data-cover-error')){main.src=project.images[coverIndex];main.alt=`${project.title} — photograph ${coverIndex+1}`;index=desired=coverIndex;}
    updateControls();const from=card.getBoundingClientRect();
    hero?.stageScroll?.cancel();
    saved={x:scrollX,y:scrollY,w:innerWidth,h:innerHeight,settled:!!hero?.motion && hero.progress>=.999};
    root.setAttribute('data-portfolio-open','');notify();
    try{dialog.showModal();}catch{cleanup();return;}
    closeBtn.focus({preventScroll:true});body.scrollTop=0;
    if(index<0 && project.images.length){empty.querySelector('span').textContent='Loading photography…';void selectPhoto(0,true);}
    if(motion()){
      dialog.setAttribute('data-opening','');
      if(sheet.matches){
        await runAnimation(shell,[{transform:'translateY(105%)'},{transform:'translateY(0)'}],480);
        if(run===transition && dialog.open && !closing){
          const bounds=body.getBoundingClientRect();
          for(const [el,mode] of [[q('#dialog-title'),'line-stack'],[q('#dialog-note'),'subtle']]){const r=el.getBoundingClientRect();if(r.bottom>bounds.top&&r.top<bounds.bottom-30)kinetic(el,mode,0);}
        }
      }
      else {
        const to=stage.getBoundingClientRect();
        const a=runAnimation(shell,[{opacity:0},{opacity:1}],420,65);
        const b=makeGhost(from,to,true);
        kinetic(q('#dialog-title'),'line-stack',260);kinetic(q('#dialog-note'),'subtle',350);
        await Promise.all([a,b]);
      }
      if(run===transition)dialog.removeAttribute('data-opening');
    }
  }
  async function requestClose(fromDrag=0) {
    if(!dialog.open || closing)return;
    closing=true;const run=++transition;++photoRequest;cancelLoad();clearFade();cancelAnimations();
    if(motion()){
      dialog.setAttribute('data-closing','');
      if(sheet.matches)await runAnimation(shell,[{transform:`translateY(${fromDrag}px)`},{transform:'translateY(105%)'}],280);
      else {
        const useGhost=view==='overview' && origin && index===Number(origin.dataset.coverIndex||0);
        const a=runAnimation(shell,[{opacity:1},{opacity:0}],280);
        const b=useGhost?makeGhost(origin.getBoundingClientRect(),stage.getBoundingClientRect(),false):Promise.resolve();
        await Promise.all([a,b]);
      }
    }
    if(run===transition && dialog.open)dialog.close();
  }
  function cleanup() {
    if(!saved)return;
    ++transition;++photoRequest;cancelLoad();clearFade();cancelAnimations();dialog.removeAttribute('data-closing');dialog.removeAttribute('data-dragging');
    const pos=saved, card=origin;saved=null;closing=false;drag=null;swipe=null;shell.style.transform='';
    root.removeAttribute('data-portfolio-open');notify();hero?.stageScroll?.cancel();
    // Keep the original position at the same viewport size. If the user rotated
    // a tablet/changed layout, refresh then restore the equivalent settled stage.
    if(pos.w!==innerWidth || pos.h!==innerHeight){hero?.refresh?.();if(pos.settled && hero?.motion)hero.goToWork(false);else window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});}
    else window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});
    hero?.request?.();card?.focus({preventScroll:true});main.removeAttribute('src');thumbs.replaceChildren();collection.replaceChildren();project=null;origin=null;
  }
  for (const card of document.querySelectorAll('.project-card')) {
    const img=card.querySelector('.card-back img');
    const broken=()=>{
      if(card.hasAttribute('data-cover-error'))return;
      const p=projects[Number(card.dataset.index)], next=Number(card.dataset.coverIndex||0)+1;
      if(p?.images[next]){card.dataset.coverIndex=String(next);img.src=p.images[next];card.href=p.images[next];return;}
      card.setAttribute('data-cover-error','');img.src='assets/images/portfolio-placeholder.svg';
      card.dataset.demo='true';card.querySelector('.portfolio-card-hint').textContent='Photography coming soon';
    };
    img?.addEventListener('error',broken);if(img?.complete&&!img.naturalWidth)broken();
    card.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;e.preventDefault();void open(card);});
  }
  modes.forEach(b=>b.addEventListener('click',()=>setView(b.dataset.portfolioMode)));
  dialog.addEventListener('click', e => {
    const button = e.target.closest('[data-photo-index]');
    if (!button || button.disabled) return;
    if (collection.contains(button)) setView('immersive', true);
    void selectPhoto(Number(button.dataset.photoIndex));
  });
  // Capture image errors from the current thumbnail DOM. A request finishing
  // after those thumbnails are removed can no longer affect the next opening.
  dialog.addEventListener('error', e => {
    const button = e.target.closest('[data-photo-index]');
    if (!button || !project || closing) return;
    const photo = Number(button.dataset.photoIndex);
    if (photo === index || failed.has(photo)) return;
    failed.add(photo); updateControls();
  }, true);
  steps.forEach(b=>b.addEventListener('click',()=>step(Number(b.dataset.portfolioStep))));
  expandBtn.addEventListener('click',()=>setView('immersive',true));zoomBtn.addEventListener('click',()=>setZoom(!stage.hasAttribute('data-zoomed')));
  closeBtn.addEventListener('click',()=>void requestClose());
  dialog.addEventListener('cancel',e=>{if(!saved)return;e.preventDefault();void requestClose();});
  dialog.addEventListener('close',cleanup);
  let outsideDown=false;
  dialog.addEventListener('pointerdown',e=>{outsideDown=e.target===dialog;});
  dialog.addEventListener('click',e=>{if(outsideDown&&e.target===dialog)void requestClose();outsideDown=false;});
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Tab'){
      const list=[...dialog.querySelectorAll('button:not(:disabled),a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);
      if(list.length&&(e.shiftKey&&document.activeElement===list[0]||!e.shiftKey&&document.activeElement===list.at(-1))){e.preventDefault();(e.shiftKey?list.at(-1):list[0]).focus();}
    }else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&view!=='collection'&&!stage.hasAttribute('data-zoomed')&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
  });
  // Horizontal photo swipe preserves vertical scrolling and pinch zoom.
  stage.addEventListener('touchstart',e=>{swipe=e.touches.length===1&&!stage.hasAttribute('data-zoomed')?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{passive:true});
  stage.addEventListener('touchend',e=>{if(swipe&&e.changedTouches.length){const t=e.changedTouches[0],d=swipeDirection(t.clientX-swipe.x,t.clientY-swipe.y);if(d)step(d);}swipe=null;},{passive:true});
  stage.addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
  // iOS-like downward dismissal is limited to the grab handle; scrolling
  // inside the sheet cannot accidentally close it.
  const grab=q('.portfolio-grab');
  grab.addEventListener('pointerdown',e=>{if(!sheet.matches||closing||!e.isPrimary||e.button!==0)return;cancelAnimations();drag={id:e.pointerId,y:e.clientY,t:performance.now(),dy:0};dialog.setAttribute('data-dragging','');grab.setPointerCapture(e.pointerId);});
  grab.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;drag.dy=Math.max(0,e.clientY-drag.y);shell.style.transform=`translateY(${drag.dy}px)`;});
  function endDrag(e,cancel=false){if(drag?.id!==e.pointerId)return;const {dy,t}=drag;drag=null;dialog.removeAttribute('data-dragging');shell.style.transform='';if(!cancel&&shouldDismissSheet(dy,performance.now()-t))void requestClose(dy);else void runAnimation(shell,[{transform:`translateY(${dy}px)`},{transform:'translateY(0)'}],220);}
  grab.addEventListener('pointerup',e=>endDrag(e));grab.addEventListener('pointercancel',e=>endDrag(e,true));
  grab.addEventListener('lostpointercapture',e=>endDrag(e,true));
  contact.addEventListener('click',()=>{if(dialog.open)dialog.close();});
  function settle(){if(!motion()&&dialog.open){cancelAnimations();if(fade){try{fade.finish();}catch{}}if(closing)dialog.close();}}
  reduce.addEventListener?.('change',settle);document.addEventListener('pp-motion-change',settle);document.addEventListener('visibilitychange',settle);
  sheet.addEventListener?.('change',()=>{cancelAnimations();drag=null;dialog.removeAttribute('data-dragging');shell.style.transform='';if(closing&&dialog.open)dialog.close();});
}
