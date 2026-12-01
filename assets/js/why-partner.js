import { initKineticText, KINETIC_PRESETS, animateKineticUnit } from './kinetic-text.js';
import { initElementReveal } from './element-reveal.js';
import { initBeyondSlider } from './beyond-slider.js';

export const WP_COUNT_TIMING = Object.freeze({ duration: 850, stagger: 65, card: 360, iconAt: 45, icon: 300, numberAt: 90, number: 340, countAt: 110, labelAt: 145, plusAt: 960, plus: 240 });
export function countValue(target, progress) {
  const p = Math.max(0, Math.min(1, progress));
  return Math.round(target * (1 - (1-p)**3));
}
export function nextTab(index, key, count, orientation='vertical') {
  if (key === 'Home') return 0;
  if (key === 'End') return count-1;
  const forward = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
  const backward = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
  if (key === forward) return (index+1)%count;
  if (key === backward) return (index+count-1)%count;
  return index;
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)');
const motionEnabled = mq => !mq.matches && document.documentElement.dataset.motion !== 'off';

// One coordinated entrance per card. The shared Kinetic primitive owns the
// label animation; the regular element/text observers never hide these cards.
export function initMetrics(root) {
  const mq = reduced();
  const metrics = [...root.querySelectorAll('[data-wp-count]')].map(el => ({
    el, card:el.closest('.wp-metric'), plus:el.nextElementSibling,
    target:Number(el.dataset.wpCount), state:'pending', animations:[], start:0
  }));
  const format = new Intl.NumberFormat('en-CA');
  const timing = WP_COUNT_TIMING, ease = 'cubic-bezier(.22,1,.36,1)';
  let raf = 0, observer;
  function finish(m) {
    m.state='done'; m.card.dataset.countState='done';
    m.el.textContent=format.format(m.target);
    for (const a of m.animations) a.cancel();
    m.animations=[]; observer?.unobserve(m.card);
  }
  if (!('IntersectionObserver' in window) || !Element.prototype.animate || !motionEnabled(mq)) {
    metrics.forEach(finish); return;
  }
  function tick(now) {
    raf=0;
    for (const m of metrics) if (m.state==='running') {
      const elapsed=now-m.start;
      const value=format.format(countValue(m.target,(elapsed-timing.countAt)/timing.duration));
      if (m.el.textContent!==value) m.el.textContent=value;
      if (elapsed>=timing.plusAt+timing.plus) finish(m);
    }
    if (metrics.some(m=>m.state==='running')) raf=requestAnimationFrame(tick);
  }
  function start(m, now, delay) {
    if (!motionEnabled(mq) || document.hidden) {finish(m);return;}
    m.state='running'; m.start=now+delay; m.el.textContent='0';
    const animate=(node,frames,duration,offset=0)=>{
      const a=node.animate(frames,{duration,delay:delay+offset,easing:ease,fill:'both'});
      m.animations.push(a); return a;
    };
    try {
      const card=m.card, icon=card.querySelector('.wp-metric-icon');
      const number=card.querySelector('.wp-number-current'), label=card.querySelector('.wp-metric-label');
      const radius=getComputedStyle(card).borderRadius;
      // Focus wave only on desktop. No filter animation on small screens.
      const soft=matchMedia('(min-width: 901px) and (pointer: fine)').matches;
      const from={opacity:0,transform:'translateY(18px) scale(.975)',clipPath:`inset(20% 0 0 0 round ${radius})`};
      const to={opacity:1,transform:'none',clipPath:`inset(0 round ${radius})`};
      if (soft) {from.filter='blur(3px)';to.filter='blur(0px)';}
      animate(card,[from,to],timing.card).finished.then(()=>{
        // Release clip/filter as soon as assembly ends (before count finishes).
        if(m.state==='running') m.animations[0]?.cancel();
      },()=>{});
      animate(icon,[{opacity:0,transform:'translateX(-7px) scale(.8)'},{opacity:1,transform:'none'}],timing.icon,timing.iconAt);
      animate(number,[{opacity:0,transform:'translateY(115%)'},{opacity:1,transform:'none'}],timing.number,timing.numberAt);
      m.animations.push(animateKineticUnit(label,{...KINETIC_PRESETS.subtle,duration:280},'subtle',undefined,delay+timing.labelAt));
      animate(m.plus,[{opacity:0,transform:'translateX(-4px) scale(.6)'},{opacity:1,transform:'scale(1.12)',offset:.65},{opacity:1,transform:'none'}],timing.plus,timing.plusAt);
      m.card.dataset.countState='running';
    } catch {finish(m);}
  }
  observer=new IntersectionObserver(entries=>{
    const now=performance.now();
    let order=0;
    // Stagger only cards entering together; mobile rows trigger independently.
    for (const m of metrics) {
      const e=entries.find(e=>e.target===m.card);
      if (!e || m.state==='done') continue;
      if (!e.isIntersecting || e.intersectionRatio===0) {if(m.state==='running') finish(m);continue;}
      if (e.intersectionRatio>=.08 && m.state==='pending') start(m,now,order++*timing.stagger);
    }
    if (!raf && metrics.some(m=>m.state==='running')) raf=requestAnimationFrame(tick);
  },{threshold:[0,.08]});
  for (const m of metrics) {
    const r=m.card.getBoundingClientRect();
    // Never hide content already painted during late init/deep linking.
    if (r.top<innerHeight && r.bottom>0) {finish(m);continue;}
    m.card.dataset.countState='pending'; observer.observe(m.card);
  }
  function settle(all=false) {
    for(const m of metrics) if(m.state==='running' || (all && m.state==='pending')) finish(m);
    if (raf) {cancelAnimationFrame(raf);raf=0;}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden) settle();});
  document.addEventListener('pp-motion-change',()=>{if(!motionEnabled(mq)) settle(true);});
  mq.addEventListener?.('change',()=>{if(mq.matches) settle(true);});
  // Avoid replay/reflow during rotation or zoom midway through an entrance.
  addEventListener('resize',()=>settle(),{passive:true});
}

// Only visible icons animate. No frame loop, timer or scroll listener is needed.
export function initMetricIcons(root) {
  if (!('IntersectionObserver' in window)) return;
  const mq = reduced(), cards = [...root.querySelectorAll('[data-wp-metric]')];
  const visible = new Set();
  function sync() {
    for (const card of cards) card.toggleAttribute('data-wp-icon-live', visible.has(card) && !document.hidden && motionEnabled(mq));
  }
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting && e.intersectionRatio >= .15) visible.add(e.target);
      else visible.delete(e.target);
    }
    sync();
  }, {threshold:[0,.15]});
  cards.forEach(card=>observer.observe(card));
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('pp-motion-change',sync);
  mq.addEventListener?.('change',sync);
}

export function initWhyPartner(root) {
  if (!root || root.hasAttribute('data-wp-ready')) return;
  const tabs=[...root.querySelectorAll('[data-wp-tab]')];
  const panels=[...root.querySelectorAll('[data-wp-panel]')];
  if (!tabs.length || tabs.length!==panels.length) return;
  const mq=reduced(); let active=0, animation=null;
  const list=root.querySelector('.wp-tabs');
  const horizontalTabs=matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1366px)');
  function revealTab(tab, animate=false) {
    if (!horizontalTabs.matches) return;
    const listRect=list.getBoundingClientRect(),tabRect=tab.getBoundingClientRect(),edge=10;
    let delta=0;
    if(tabRect.left<listRect.left+edge) delta=tabRect.left-listRect.left-edge;
    else if(tabRect.right>listRect.right-edge) delta=tabRect.right-listRect.right+edge;
    if(delta) list.scrollBy({left:delta,behavior:animate&&motionEnabled(mq)?'smooth':'auto'});
  }
  const syncTabOrientation=()=>{
    list.setAttribute('aria-orientation',horizontalTabs.matches?'horizontal':'vertical');
    revealTab(tabs.includes(document.activeElement)?document.activeElement:tabs[active]);
  };
  list.setAttribute('role','tablist'); syncTabOrientation();
  horizontalTabs.addEventListener?.('change',syncTabOrientation);
  function activate(i, animate=true) {
    if (animate && i===active) return;
    animation?.cancel(); animation=null; active=i;
    tabs.forEach((tab,j)=>{tab.setAttribute('aria-selected',String(j===i));tab.tabIndex=j===i?0:-1;});
    panels.forEach((panel,j)=>{panel.hidden=j!==i;panel.dispatchEvent(new Event('pp-slider-visibility'));});
    if (animate) revealTab(tabs[i],true);
    if (animate && motionEnabled(mq) && !document.hidden && panels[i].animate) {
      // Animate the visual only, not the controls or the fixed frame geometry.
      const visual=panels[i].querySelector('.bd-photo-visual');
      animation=visual.animate([{opacity:.45},{opacity:1}],{duration:300,easing:'ease-out'});
    }
    root.dataset.wpActive=tabs[i].dataset.wpTab;
  }
  tabs.forEach((tab,i)=>{
    tab.disabled=false; tab.setAttribute('role','tab');
    panels[i].setAttribute('role','tabpanel'); panels[i].setAttribute('aria-labelledby',tab.id);
    panels[i].removeAttribute('aria-label'); panels[i].tabIndex=0;
    tab.addEventListener('click',()=>activate(i));
    tab.addEventListener('keydown',e=>{
      if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      const orientation=horizontalTabs.matches?'horizontal':'vertical';
      const isAxisKey=orientation==='horizontal'?['ArrowLeft','ArrowRight'].includes(e.key):['ArrowUp','ArrowDown'].includes(e.key);
      if (!isAxisKey && !['Home','End'].includes(e.key)) return;
      e.preventDefault(); const next=nextTab(i,e.key,tabs.length,orientation);
      tabs.forEach((t,j)=>t.tabIndex=j===next?0:-1);
      tabs[next].focus({preventScroll:true});
      revealTab(tabs[next],true);
    });
  });
  activate(0,false);
  root.setAttribute('data-wp-ready','');
  panels.forEach(panel=>initBeyondSlider(panel));
  initElementReveal(root); initKineticText(root); initMetrics(root); initMetricIcons(root);
  document.addEventListener('pp-motion-change',()=>{if(!motionEnabled(mq)) animation?.cancel();});
  mq.addEventListener?.('change',()=>{if(mq.matches) animation?.cancel();});
}
if (typeof document !== 'undefined') initWhyPartner(document.querySelector('#why-partner'));
