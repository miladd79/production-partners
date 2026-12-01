// Structural entrances are independent from the kinetic text timeline.
export const ELEMENT_TRIGGER_FRACTION = 0.99;
export function elementBottomInset(height) {
  return Math.max(0, Math.round(height * (1 - ELEMENT_TRIGGER_FRACTION)));
}
export const ELEMENT_PRESETS = Object.freeze({
  line: {from:{opacity:0,transform:'scaleX(0)'},to:{opacity:1,transform:'scaleX(1)'},duration:380},
  glass:{from:{opacity:0,transform:'translateY(14px)'},to:{opacity:1,transform:'translateY(0)'},duration:440},
  image:{from:{opacity:0,clipPath:'inset(12% 0 0 0)',transform:'scale(1.025)'},to:{opacity:1,clipPath:'inset(0 0 0 0)',transform:'scale(1)'},duration:620},
  panel:{from:{opacity:0},to:{opacity:1},duration:360},
  logo:{from:{opacity:0},to:{opacity:1},duration:360},
});
export function initElementReveal(root = document) {
  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || document.documentElement.dataset.motion === 'off') return;
  const states = new Map();
  const height = () => document.documentElement.clientHeight || innerHeight;
  let trigger, disposed = false;
  const visible = r => r.width > 0 && r.height > 0 && r.top < height() && r.bottom > 0 && r.right > 0 && r.left < innerWidth;
  function cleanup() {
    if (states.size || disposed) return;
    disposed = true;
    trigger?.disconnect(); exit.disconnect();
    removeEventListener('resize', onResize);
    removeEventListener('scroll', atPageEnd);
    document.removeEventListener('visibilitychange', onVisibility);
    reduced.removeEventListener?.('change', onReduced);
    document.removeEventListener('pp-motion-change', onMotion);
    root.removeEventListener('focusin', onFocus);
  }
  function finish(el) {
    const state = states.get(el); if (!state) return;
    states.delete(el);
    trigger?.unobserve(el); exit.unobserve(el);
    el.dataset.revealState = 'done';
    state.animation?.cancel(); cleanup();
  }
  function start(el) {
    const state = states.get(el); if (!state || state.animation) return;
    if (reduced.matches || document.hidden) { finish(el); return; }
    trigger.unobserve(el);
    try {
      const {from,to} = state.preset;
      const duration = el.dataset.elementReveal==='panel' && el.dataset.revealSpeed==='quick' ? 240 : state.preset.duration;
      state.animation = state.visual.animate([from,to], {duration,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
      el.dataset.revealState = 'active'; exit.observe(el);
      state.animation.finished.then(() => finish(el), () => finish(el));
    } catch { finish(el); }
  }
  const exit = new IntersectionObserver(entries => {
    for (const e of entries) if (!e.isIntersecting && states.get(e.target)?.animation) finish(e.target);
  }, {rootMargin:'20px 0px',threshold:0});
  function rebuild() {
    trigger?.disconnect();
    const observer = new IntersectionObserver(entries => {
      if (trigger !== observer) return;
      for (const e of entries) if (e.isIntersecting && e.intersectionRatio > 0) start(e.target);
    }, {rootMargin:`0px 0px -${elementBottomInset(height())}px 0px`,threshold:[0,.001]});
    trigger = observer;
    for (const [el,s] of states) if (!s.animation) trigger.observe(el);
  }
  function atPageEnd() {
    const s = document.scrollingElement;
    if (!s || s.scrollHeight-s.scrollTop-s.clientHeight > 2) return;
    for (const [el,state] of states) if (!state.animation && visible(el.getBoundingClientRect())) start(el);
  }
  function settleActive() { for (const [el,state] of states) if (state.animation) finish(el); }
  function onResize() { settleActive(); if (!disposed) { rebuild(); atPageEnd(); } }
  function onVisibility() { if (document.hidden) settleActive(); }
  function onReduced() { if (reduced.matches) for (const el of states.keys()) finish(el); }
  function onMotion() { if (document.documentElement.dataset.motion==='off') for (const el of states.keys()) finish(el); }
  function onFocus(e) { for (const el of states.keys()) if (el.contains(e.target)) finish(el); }
  for (const el of root.querySelectorAll('[data-element-reveal]')) {
    const preset = ELEMENT_PRESETS[el.dataset.elementReveal];
    if (!preset || el.dataset.revealState) continue;
    const r = el.getBoundingClientRect();
    // Do not hide already painted content on late init or deep links.
    if (!r.width || !r.height || r.top < height()) {el.dataset.revealState='done';continue;}
    const visual = el.querySelector(':scope > [data-reveal-visual]') || el;
    states.set(el,{preset,visual,animation:null}); el.dataset.revealState='pending';
  }
  if (!states.size) {cleanup();return;}
  rebuild();
  addEventListener('resize',onResize,{passive:true});
  addEventListener('scroll',atPageEnd,{passive:true});
  document.addEventListener('visibilitychange',onVisibility);
  reduced.addEventListener?.('change',onReduced);
  document.addEventListener('pp-motion-change', onMotion);
  root.addEventListener('focusin',onFocus);
  atPageEnd();
}
