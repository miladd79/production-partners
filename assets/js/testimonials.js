import { initKineticText } from './kinetic-text.js';

/** Phase 08 — manual review pagination. No wheel handler or external API. */
export const pageSizeFor = value => [1,2,4].includes(Number(value)) ? Number(value) : 1;
export const pageStartFor = (index,size,total) => Math.floor(Math.max(0,Math.min(total-1,index))/size)*size;
export function rangeLabel(start,size,total) {
  const pad=n=>String(n).padStart(2,'0');
  const end=Math.min(start+size,total);
  return `${pad(start+1)}${end>start+1?'–'+pad(end):''} / ${pad(total)}`;
}

// A deliberate horizontal drag advances one page; vertical gestures remain native scrolling.
export function dragDirection(dx,dy,threshold=48) {
  if(Math.abs(dx)<=threshold||Math.abs(dx)<=Math.abs(dy)*1.35)return 0;
  return dx<0?1:-1;
}
export function initTestimonials(root) {
  if(root.hasAttribute('data-ts-ready')) return;
  const cards=[...root.querySelectorAll('[data-ts-card]')], nav=root.querySelector('[data-ts-nav]');
  const board=root.querySelector('.pp-ts-board'), reviews=root.querySelector('.pp-ts-reviews');
  const prev=root.querySelector('[data-ts-prev]'),next=root.querySelector('[data-ts-next]');
  const range=root.querySelector('[data-ts-range]');
  const score=root.querySelector('[data-ts-score]'),rating=root.querySelector('.pp-ts-rating');
  if(!cards.length||!nav||!board||!reviews||!prev||!next||!range||!score||!rating) return;
  initKineticText(root);
  const total=cards.length, reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const motion=()=>!reduce.matches&&document.documentElement.dataset.motion!=='off';
  let selected=0,size=1,changeTimer=0,scoreRaf=0,sparkleTimer=0,sparkleEnd=0,cardsEntranceTimer=0;
  let seen=false,inView=false,cardsInView=false,cardsSeen=false;
  const readSize=()=>pageSizeFor(getComputedStyle(reviews).getPropertyValue('--ts-page-size').trim());
  function render(animate=false){
    const start=pageStartFor(selected,size,total),end=Math.min(start+size,total),columns=size===1?1:2;
    for(let i=0;i<total;i++){
      const card=cards[i],slot=i%size,active=i>=start&&i<end;
      card.style.setProperty('--ts-col',String(slot%columns+1));card.style.setProperty('--ts-row',String(Math.floor(slot/columns)+1));
      card.toggleAttribute('data-ts-visible',active);card.toggleAttribute('inert',!active);
      if(active) card.removeAttribute('aria-hidden');else card.setAttribute('aria-hidden','true');
    }
    prev.disabled=start===0;next.disabled=end>=total;range.textContent=rangeLabel(start,size,total);
    root.dataset.analyticsPage='r'+start+'-s'+size;
    clearTimeout(changeTimer);root.removeAttribute('data-ts-change');
    if(animate&&motion()){void board.offsetWidth;root.setAttribute('data-ts-change','');changeTimer=setTimeout(()=>root.removeAttribute('data-ts-change'),540);}
  }
  function choose(i){const n=Math.max(0,Math.min(total-1,i));if(pageStartFor(n,size,total)===pageStartFor(selected,size,total))return;selected=n;render(true);}
  function move(direction){choose(pageStartFor(selected,size,total)+direction*size);}
  // Move the single nav, preserving focus and listeners, at the existing container breakpoint.
  function placeNav(){
    const slot=root.querySelector(size===4?'[data-ts-desktop-nav]':'[data-ts-rating-nav]');
    if(!slot||nav.parentElement===slot)return;
    const focus=nav.contains(document.activeElement)?document.activeElement:null;
    slot.append(nav);if(focus)focus.focus({preventScroll:true});
  }
  function refresh(){const n=readSize();if(n===size&&root.hasAttribute('data-ts-ready'))return;size=n;placeNav();render(false);}
  prev.addEventListener('click',()=>{move(-1);if(prev.disabled&&!next.disabled)next.focus({preventScroll:true});});next.addEventListener('click',()=>{move(1);if(next.disabled&&!prev.disabled)prev.focus({preventScroll:true});});
  nav.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}else if(e.key==='Home'||e.key==='End'){e.preventDefault();choose(e.key==='Home'?0:total-1);}});
  // Move focus only when its currently focused arrow becomes disabled.
  const keepArrowFocus=()=>{if(document.activeElement===prev&&prev.disabled&&!next.disabled)next.focus({preventScroll:true});else if(document.activeElement===next&&next.disabled&&!prev.disabled)prev.focus({preventScroll:true});};
  nav.addEventListener('click',keepArrowFocus);nav.addEventListener('keydown',keepArrowFocus);
  const fine=matchMedia('(hover: hover) and (pointer: fine)');
  // Only update local decorative CSS variables while the visible card is hovered.
  board.addEventListener('pointermove',e=>{if(!fine.matches||!motion()||e.pointerType!=='mouse')return;const card=e.target.closest('[data-ts-card][data-ts-visible]');if(!card||!board.contains(card))return;const r=card.getBoundingClientRect();card.style.setProperty('--ts-spot-x',`${Math.round(e.clientX-r.left)}px`);card.style.setProperty('--ts-spot-y',`${Math.round(e.clientY-r.top)}px`);},{passive:true});
  // Unified pointer drag supports mouse, pen and touch. CSS touch-action keeps vertical page scrolling native.
  let drag=null;
  function finishDrag(event,commit=true){
    if(!drag||event.pointerId!==drag.pointerId)return;
    const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
    const intentional=drag.active||(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.25);
    const direction=commit&&intentional?dragDirection(dx,dy):0;
    const pointerId=drag.pointerId;
    drag=null;root.removeAttribute('data-ts-dragging');
    if(board.hasPointerCapture?.(pointerId)){
      try{board.releasePointerCapture(pointerId);}catch{}
    }
    if(direction)move(direction);
  }
  board.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||(event.pointerType==='mouse'&&event.button!==0))return;
    if(event.target.closest?.('button,a,input,textarea,select,[contenteditable="true"]'))return;
    drag={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,active:false};
    try{board.setPointerCapture(event.pointerId);}catch{}
  },{passive:true});
  board.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointerId)return;
    const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
    if(!drag.active&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.25){
      drag.active=true;root.setAttribute('data-ts-dragging','');
    }
    if(drag.active)event.preventDefault();
  },{passive:false});
  board.addEventListener('pointerup',event=>finishDrag(event,true));
  board.addEventListener('pointercancel',event=>finishDrag(event,false));
  board.addEventListener('lostpointercapture',event=>finishDrag(event,false));
  board.addEventListener('dragstart',event=>event.preventDefault());
  function syncCardEntrance(){
    if(!cardsInView||cardsSeen||!motion()||document.hidden)return;
    cardsSeen=true;
    root.setAttribute('data-ts-cards-enter','');
    clearTimeout(cardsEntranceTimer);
    cardsEntranceTimer=setTimeout(()=>root.removeAttribute('data-ts-cards-enter'),650);
  }
  function stopSparkle(){clearTimeout(sparkleTimer);clearTimeout(sparkleEnd);root.removeAttribute('data-ts-sparkle');}
  function scheduleSparkle(delay=4400){stopSparkle();if(!inView||!motion()||document.hidden)return;sparkleTimer=setTimeout(()=>{if(!inView||!motion()||document.hidden)return;root.setAttribute('data-ts-sparkle','');sparkleEnd=setTimeout(()=>{root.removeAttribute('data-ts-sparkle');scheduleSparkle();},1650);},delay);}
  function finishScore(){cancelAnimationFrame(scoreRaf);scoreRaf=0;score.textContent=Number(score.dataset.tsScore).toFixed(1);root.removeAttribute('data-ts-entrance');}
  function enter(){if(seen)return;seen=true;if(!motion()||document.hidden){finishScore();return;}const target=Number(score.dataset.tsScore),start=performance.now();root.setAttribute('data-ts-entrance','');score.textContent='0.0';const tick=now=>{if(!motion()||!inView||document.hidden){finishScore();return;}const p=Math.min(1,(now-start)/1050);score.textContent=(target*(1-Math.pow(1-p,3))).toFixed(1);if(p<1)scoreRaf=requestAnimationFrame(tick);else finishScore();};scoreRaf=requestAnimationFrame(tick);}
  const syncMotion=()=>{
    if(!motion()||document.hidden){
      finishScore();stopSparkle();root.removeAttribute('data-ts-change');
      root.removeAttribute('data-ts-cards-enter');clearTimeout(cardsEntranceTimer);
    }else{
      syncCardEntrance();
      if(!inView)stopSparkle();else if(seen)scheduleSparkle();
    }
  };
  if(typeof IntersectionObserver==='function'){
    new IntersectionObserver(entries=>{inView=entries[0].isIntersecting&&entries[0].intersectionRatio>=.08;if(inView){const first=!seen;enter();scheduleSparkle(first?2200:4400);}else{if(seen)finishScore();stopSparkle();}},{threshold:[0,.08]}).observe(rating);
    const cardsObserver=new IntersectionObserver(entries=>{
      cardsInView=entries[0].isIntersecting&&entries[0].intersectionRatio>=.03;
      if(cardsInView)syncCardEntrance();
    },{threshold:[0,.03]});
    // Observe the first visible card, not the full (taller on mobile) pagination grid.
    cardsObserver.observe(cards[0]);
  }
  // Without IntersectionObserver, keep the static score and no repeated effects.
  reduce.addEventListener?.('change',syncMotion);document.addEventListener('visibilitychange',syncMotion);
  new MutationObserver(syncMotion).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  size=readSize();placeNav();render(false);root.setAttribute('data-ts-ready','');nav.hidden=false;
  if(typeof ResizeObserver==='function')new ResizeObserver(refresh).observe(root.querySelector('.pp-ts-shell'));else window.addEventListener('resize',refresh,{passive:true});
}
if(typeof document!=='undefined') document.querySelectorAll('[data-ts]').forEach(initTestimonials);
