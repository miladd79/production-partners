import { initKineticText } from './kinetic-text.js';

export const HWW_DURATIONS = Object.freeze([3000, 4000, 3000, 4000]);
export const HWW_REST = 2000;

// Search only forward in the cycle; the rest slot deliberately ends every pass.
export function nextVisibleStep(visible, cursor, count = HWW_DURATIONS.length) {
  for (let i = Math.max(0, cursor); i < count; i++) if (visible.has(i)) return i;
  return -1;
}

export function initHowWeWork(root) {
  if (!root || root.hasAttribute('data-hww-ready')) return;
  root.setAttribute('data-hww-ready', '');
  initKineticText(root);
  const steps = [...root.querySelectorAll('[data-hww-step]')];
  if (steps.length !== HWW_DURATIONS.length || !('IntersectionObserver' in window)) return;
  const arts = steps.map(step => step.querySelector('.hww-art'));
  if (arts.some(art => !art)) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  const lifecycle = new AbortController(), options = {signal:lifecycle.signal};
  const html = document.documentElement;
  let cursor = 0, active = -1, timer = null, suspended = false, destroyed = false;
  const allowed = () => !destroyed && !suspended && !document.hidden && !reduce.matches
    && html.dataset.motion !== 'off' && !html.hasAttribute('data-portfolio-open')
    && !document.querySelector('dialog[open]') && visible.size > 0;
  function paint(index = -1) {
    steps.forEach((step, stepIndex) => {
      step.removeAttribute('data-hww-active');
      if (index < 0) {
        step.removeAttribute('data-hww-state');
        return;
      }
      if (stepIndex < index) step.dataset.hwwState = 'past';
      else if (stepIndex === index) {
        step.dataset.hwwState = 'active';
        step.setAttribute('data-hww-active', '');
      } else step.dataset.hwwState = 'upcoming';
    });
  }

  function clear() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    active = -1;
    paint(-1);
  }
  function tick() {
    clear();
    if (!allowed()) {cursor = 0; return;}
    const i = nextVisibleStep(visible, cursor);
    if (i === -1) {
      cursor = 0;
      timer = setTimeout(tick, HWW_REST);
      return;
    }
    active = i; cursor = i + 1;
    paint(i);
    timer = setTimeout(tick, HWW_DURATIONS[i]);
  }
  function sync() {
    if (!allowed()) {clear();cursor = 0;return;}
    if (active !== -1 && !visible.has(active)) {tick();return;}
    if (timer === null) tick();
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const index = arts.indexOf(entry.target);
      if (index < 0) continue;
      if (entry.isIntersecting && entry.intersectionRatio >= .45) visible.add(index);
      else visible.delete(index);
    }
    sync();
  }, {threshold:[0,.45]});
  arts.forEach(art => observer.observe(art));
  // Use the existing shared motion preference and native portfolio lifecycle.
  document.addEventListener('visibilitychange',sync,options);
  document.addEventListener('pp-motion-change',sync,options);
  document.addEventListener('pp-portfolio-change',sync,options);
  reduce.addEventListener?.('change',sync,options);
  const dialogs = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) dialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
  window.addEventListener('pagehide',e => {
    suspended = true; clear(); cursor = 0;
    if (!e.persisted) destroy();
  },options);
  window.addEventListener('pageshow',() => {suspended = false;sync();},options);
  function destroy() {
    if (destroyed) return;
    destroyed = true;clear();observer.disconnect();dialogs.disconnect();lifecycle.abort();
    root.removeAttribute('data-hww-ready');
  }
  return destroy;
}
if (typeof document !== 'undefined') initHowWeWork(document.querySelector('#how-we-work'));
