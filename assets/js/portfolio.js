import { swipeDirection } from './beyond-slider.js';

const EASE = 'cubic-bezier(.22,1,.36,1)';
export const PORTFOLIO_SHEET_QUERY = '(max-width:1024px), (pointer:coarse) and (max-width:1366px)';
export function wrapPhoto(index, step, length) { return length > 0 ? ((index + step) % length + length) % length : 0; }
export function photoPanBounds(width,height,naturalWidth,naturalHeight,scale) {
  if(!(width>0&&height>0&&naturalWidth>0&&naturalHeight>0&&scale>=1))return {x:0,y:0};
  const fit=Math.min(width/naturalWidth,height/naturalHeight);
  return {x:Math.max(0,(naturalWidth*fit*scale-width)/2),y:Math.max(0,(naturalHeight*fit*scale-height)/2)};
}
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
  const space = q('.portfolio-image-space'), empty = q('.portfolio-empty'), count = q('.portfolio-count');
  const closeBtn = q('.dialog-close'), zoomBtn = q('.portfolio-zoom');
  const contact = q('.portfolio-contact'), contactHref = contact.getAttribute('href');
  const steps = [...dialog.querySelectorAll('[data-portfolio-step]')];
  const sheet = matchMedia(PORTFOLIO_SHEET_QUERY), reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => !reduce.matches && root.dataset.motion !== 'off' && !document.hidden && !!Element.prototype.animate;
  let project = null, origin = null, saved = null, index = -1;
  let closing = false, transition = 0, photoRequest = 0, desired = -1, fade = null, drag = null, swipe = null;
  let failed = new Set(), shellAnimation = null;
  let pendingLoad = null;
  const notify = () => document.dispatchEvent(new Event('pp-portfolio-change'));
  // Keep the final animation frame until native close. Reversals start at
  // the actually visible pose, not a hard-coded fully-open frame.
  function cancelAnimations() {
    shellAnimation?.cancel(); shellAnimation = null;
    dialog.removeAttribute('data-opening');
  }
  async function animateShell(from, to, duration, hold = false) {
    if (!motion()) return;
    const a = shell.animate([from,to], {duration, easing:EASE, fill:'both'});
    shellAnimation = a;
    await a.finished.catch(()=>{});
    if (shellAnimation === a && !hold) { a.cancel(); shellAnimation = null; }
  }
  function currentPose() {
    const style = getComputedStyle(shell);
    return {transform:style.transform,opacity:style.opacity};
  }
  const openPose = {transform:'none',opacity:1};
  const closedPose = () => sheet.matches ? {transform:'translateY(105%)',opacity:1} : {transform:'translateY(10px) scale(.985)',opacity:0};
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
  let zoom = {scale:1,x:0,y:0}, mousePan = null, touchPan = null, zoomGeometry = null;
  const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
  // Limits follow the actual object-fit:contain rectangle, not the letterbox.
  function zoomBounds(scale) {
    if(!zoomGeometry)zoomGeometry=[space.clientWidth,space.clientHeight,main.naturalWidth,main.naturalHeight];
    return photoPanBounds(...zoomGeometry,scale);
  }
  function paintZoom(scale,x,y) {
    const wasOn=zoom.scale>1.001;
    const bounds=zoomBounds(scale);
    zoom={scale,x:clamp(x,-bounds.x,bounds.x),y:clamp(y,-bounds.y,bounds.y)};
    const on=scale>1.001;
    main.style.transform=on?`translate3d(${zoom.x}px,${zoom.y}px,0) scale(${scale})`:'';
    if(wasOn===on)return;
    stage.toggleAttribute('data-zoomed',on);
    zoomBtn.setAttribute('aria-pressed',String(on));
    zoomBtn.setAttribute('aria-label',on?'Reset photograph zoom':'Zoom photograph');
    zoomBtn.querySelector('span').textContent=on?'Reset zoom':'Zoom';
  }
  function zoomAt(value,clientX,clientY) {
    if(index<0 || closing || fade || desired!==index || !main.naturalWidth)return;
    const scale=clamp(value,1,3), r=space.getBoundingClientRect();
    const x=(clientX??(r.left+r.width/2))-r.left-r.width/2;
    const y=(clientY??(r.top+r.height/2))-r.top-r.height/2;
    const ratio=scale/zoom.scale;
    paintZoom(scale,x-(x-zoom.x)*ratio,y-(y-zoom.y)*ratio);
  }
  function setZoom(on) {
    if(on){zoomAt(2);return;}
    zoomGeometry=null;mousePan=null;touchPan=null;swipe=null;stage.removeAttribute('data-panning');paintZoom(1,0,0);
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
    zoomBtn.hidden=index<0;space.tabIndex=index<0?-1:0;
    q('.portfolio-navigation').hidden=available<2;
    empty.hidden=index>=0;main.hidden=index<0;
    if(available===0&&project.images.length)empty.querySelector('span').textContent='Photographs are currently unavailable.';
  }
  function photoButton(url,i) {
    const b=document.createElement('button');b.type='button';b.dataset.photoIndex=i;
    b.setAttribute('aria-label',`Show photograph ${i+1}`);
    const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
    img.src=url;
    b.append(img);
    return b;
  }
  async function selectPhoto(i, initial=false) {
    if(!project || !dialog.open || closing || i<0 || i>=project.images.length || failed.has(i))return false;
    if(i===index && !initial){++photoRequest;cancelLoad();clearFade();desired=index;return true;}
    const token=++photoRequest, currentProject=project;desired=i;clearFade();setZoom(false);
    const ok=await loadPhoto(project.images[i]);
    if(token!==photoRequest || currentProject!==project || !dialog.open || closing)return false;
    if(!ok){failed.add(i);desired=index;updateControls();if(index<0){const next=project.images.findIndex((_,j)=>!failed.has(j));if(next>=0)return selectPhoto(next,true);empty.querySelector('span').textContent='Photographs are currently unavailable.';}return false;}
    const url=project.images[i];
    if(index>=0 && !initial && motion()){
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
    if(!project || project.images.length<2)return;
    let next=desired>=0?desired:index;
    for(let j=0;j<project.images.length;j++){next=wrapPhoto(next,delta,project.images.length);if(!failed.has(next)){void selectPhoto(next);break;}}
  }
  async function open(card) {
    if(dialog.open || saved)return;
    const selected=projects[Number(card.dataset.index)];if(!selected)return;
    origin=card;project=selected;closing=false;const run=++transition;++photoRequest;
    failed=new Set();index=-1;desired=-1;clearFade();main.removeAttribute('src');main.alt='';
    q('#dialog-title').textContent=project.title;q('#dialog-note').textContent=project.description;
    q('.portfolio-tags').replaceChildren(...project.tags.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
    contact.setAttribute('href',contactHref.startsWith('mailto:')?contactHref+(contactHref.includes('?')?'&':'?')+'subject='+encodeURIComponent('Project inquiry — '+project.title):contactHref);
    empty.querySelector('span').textContent='Project photography coming soon.';
    thumbs.replaceChildren(...project.images.map((u,i)=>photoButton(u,i)));
    setZoom(false);
    // Reuse the already decoded cover immediately; subsequent photographs load on demand.
    const cover=card.querySelector('.card-back img');
    const coverIndex=Number(card.dataset.coverIndex||0);
    if(project.images[coverIndex] && cover?.complete && cover.naturalWidth && !card.hasAttribute('data-cover-error')){main.src=project.images[coverIndex];main.alt=`${project.title} — photograph ${coverIndex+1}`;index=desired=coverIndex;}
    updateControls();
    hero?.stageScroll?.cancel();
    saved={x:scrollX,y:scrollY,w:innerWidth,h:innerHeight,settled:!!hero?.motion && hero.progress>=.999};
    root.setAttribute('data-portfolio-open','');notify();
    try{dialog.showModal();}catch{cleanup();return;}
    closeBtn.focus({preventScroll:true});body.scrollTop=0;
    if(index<0 && project.images.length){empty.querySelector('span').textContent='Loading photography…';void selectPhoto(0,true);}
    if(motion()){
      dialog.setAttribute('data-opening','');
      await animateShell(closedPose(),openPose,sheet.matches?340:260);
      if(run===transition)dialog.removeAttribute('data-opening');
    }
  }
  async function requestClose(fromDrag=null) {
    if(!dialog.open || closing)return;
    closing=true;const run=++transition;++photoRequest;cancelLoad();fade?.pause();
    const pose=fromDrag===null?currentPose():{transform:`translateY(${fromDrag}px)`,opacity:1};
    cancelAnimations();
    if(motion()){
      dialog.setAttribute('data-closing','');
      await animateShell(pose,closedPose(),sheet.matches?280:240,true);
    }
    if(run===transition && dialog.open)finishClose();
  }
  function finishClose() { dialog.close();cleanup(); }
  function cleanup() {
    if(!saved||dialog.open)return;
    ++transition;++photoRequest;cancelLoad();clearFade();cancelAnimations();dialog.removeAttribute('data-closing');dialog.removeAttribute('data-dragging');
    const pos=saved, card=origin;saved=null;closing=false;drag=null;swipe=null;shell.style.transform='';
    root.removeAttribute('data-portfolio-open');notify();hero?.stageScroll?.cancel();
    // Keep the original position at the same viewport size. If the user rotated
    // a tablet/changed layout, refresh then restore the equivalent settled stage.
    if(pos.w!==innerWidth || pos.h!==innerHeight){hero?.refresh?.();if(pos.settled && hero?.motion)hero.goToWork(false);else window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});}
    else window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});
    hero?.request?.();card?.focus({preventScroll:true});setZoom(false);main.removeAttribute('src');thumbs.replaceChildren();project=null;origin=null;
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
  dialog.addEventListener('click', e => {
    const button = e.target.closest('[data-photo-index]');
    if (!button || button.disabled) return;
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
  zoomBtn.addEventListener('click',()=>setZoom(!stage.hasAttribute('data-zoomed')));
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
    }else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!stage.hasAttribute('data-zoomed')&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
  });
  // The image viewer owns pinch/pan only inside its bounds. A one-finger
  // vertical gesture at scale 1 remains native sheet scrolling.
  space.addEventListener('dblclick',e=>{if(e.target!==main)return;if(zoom.scale>1)setZoom(false);else zoomAt(2,e.clientX,e.clientY);});
  space.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||zoom.scale<=1||closing||e.target.closest('button'))return;
    e.preventDefault();zoomAt(zoom.scale*Math.exp(-e.deltaY*.002),e.clientX,e.clientY);
  },{passive:false});
  space.addEventListener('keydown',e=>{
    if(e.target!==space||index<0)return;
    if(['+','=','-','0','Escape'].includes(e.key)&&!(e.key==='Escape'&&zoom.scale===1)){
      e.preventDefault();e.stopPropagation();if(e.key==='0'||e.key==='Escape')setZoom(false);else zoomAt(zoom.scale*(e.key==='-'?1/1.25:1.25));
    }else if(zoom.scale>1&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();e.stopPropagation();paintZoom(zoom.scale,zoom.x+(e.key==='ArrowLeft'?40:e.key==='ArrowRight'?-40:0),zoom.y+(e.key==='ArrowUp'?40:e.key==='ArrowDown'?-40:0));
    }
  });
  space.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||e.button!==0||zoom.scale<=1||e.target.closest('button'))return;
    mousePan={id:e.pointerId,x:e.clientX,y:e.clientY};space.setPointerCapture(e.pointerId);stage.setAttribute('data-panning','');e.preventDefault();
  });
  space.addEventListener('pointermove',e=>{if(mousePan?.id!==e.pointerId)return;paintZoom(zoom.scale,zoom.x+e.clientX-mousePan.x,zoom.y+e.clientY-mousePan.y);mousePan.x=e.clientX;mousePan.y=e.clientY;});
  const endPan=e=>{if(mousePan?.id===e.pointerId){mousePan=null;stage.removeAttribute('data-panning');}};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])space.addEventListener(event,endPan);
  const touchPoint=t=>({x:t.clientX,y:t.clientY});
  function pinchPoint(t){return {x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2,d:Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)};}
  space.addEventListener('touchstart',e=>{
    if(index<0||closing||e.target.closest('button'))return;
    if(e.touches.length===2){swipe=null;touchPan={...pinchPoint(e.touches),pinch:true};if(e.cancelable)e.preventDefault();}
    else if(e.touches.length===1){const pt=touchPoint(e.touches[0]);touchPan=zoom.scale>1?pt:null;swipe=zoom.scale===1?pt:null;}
    else {swipe=null;touchPan=null;}
  },{passive:false});
  space.addEventListener('touchmove',e=>{
    if(!touchPan||index<0||closing)return;
    if(e.touches.length===2){
      if(e.cancelable)e.preventDefault();const pt=pinchPoint(e.touches);
      if(touchPan.pinch&&touchPan.d>0){zoomAt(zoom.scale*pt.d/touchPan.d,touchPan.x,touchPan.y);paintZoom(zoom.scale,zoom.x+pt.x-touchPan.x,zoom.y+pt.y-touchPan.y);}
      touchPan={...pt,pinch:true};swipe=null;
    }else if(e.touches.length===1&&zoom.scale>1){
      if(e.cancelable)e.preventDefault();const pt=touchPoint(e.touches[0]);if(!touchPan.pinch)paintZoom(zoom.scale,zoom.x+pt.x-touchPan.x,zoom.y+pt.y-touchPan.y);touchPan=pt;
    }
  },{passive:false});
  space.addEventListener('touchend',e=>{
    if(swipe&&e.touches.length===0&&e.changedTouches.length){const t=e.changedTouches[0],d=swipeDirection(t.clientX-swipe.x,t.clientY-swipe.y);if(d)step(d);}
    swipe=null;touchPan=e.touches.length===1&&zoom.scale>1?touchPoint(e.touches[0]):null;
  },{passive:true});
  space.addEventListener('touchcancel',()=>{swipe=null;touchPan=null;},{passive:true});
  // Re-clamp pan if the image viewport changes without changing breakpoints.
  main.addEventListener('load',()=>{zoomGeometry=null;if(dialog.open&&zoom.scale>1)paintZoom(zoom.scale,zoom.x,zoom.y);});
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{zoomGeometry=null;if(dialog.open&&zoom.scale>1)paintZoom(zoom.scale,zoom.x,zoom.y);}).observe(space);
  // iOS-like downward dismissal is limited to the grab handle; scrolling
  // inside the sheet cannot accidentally close it.
  const grab=q('.portfolio-grab');
  grab.addEventListener('pointerdown',e=>{if(!sheet.matches||closing||dialog.hasAttribute('data-opening')||!e.isPrimary||e.button!==0)return;cancelAnimations();drag={id:e.pointerId,y:e.clientY,t:performance.now(),dy:0};dialog.setAttribute('data-dragging','');grab.setPointerCapture(e.pointerId);});
  grab.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;drag.dy=Math.max(0,e.clientY-drag.y);shell.style.transform=`translateY(${drag.dy}px)`;});
  function endDrag(e,cancel=false){if(drag?.id!==e.pointerId)return;const {dy,t}=drag;drag=null;dialog.removeAttribute('data-dragging');shell.style.transform='';if(!cancel&&shouldDismissSheet(dy,performance.now()-t))void requestClose(dy);else void animateShell({transform:`translateY(${dy}px)`,opacity:1},openPose,220);}
  grab.addEventListener('pointerup',e=>endDrag(e));grab.addEventListener('pointercancel',e=>endDrag(e,true));
  grab.addEventListener('lostpointercapture',e=>endDrag(e,true));
  contact.addEventListener('click',()=>{if(dialog.open)finishClose();});
  function settle(){if(!motion()&&dialog.open){cancelAnimations();if(fade){try{fade.finish();}catch{}}if(closing)finishClose();}}
  reduce.addEventListener?.('change',settle);document.addEventListener('pp-motion-change',settle);document.addEventListener('visibilitychange',settle);
  sheet.addEventListener?.('change',()=>{setZoom(false);cancelAnimations();drag=null;dialog.removeAttribute('data-dragging');shell.style.transform='';if(closing&&dialog.open)finishClose();});
}
