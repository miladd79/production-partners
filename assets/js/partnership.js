import { initKineticText } from './kinetic-text.js';

// Repeating CSS motion is scoped to visible, eligible content; static before enhancement.
export function initPartnership(root) {
  if (!root || root.hasAttribute('data-partnership-ready') || !('IntersectionObserver' in window)) return;
  const diagram = root.querySelector('.pp-partnership-diagram');
  if (!diagram) return;
  initKineticText(root);
  root.setAttribute('data-partnership-ready', '');
  const html = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const life = new AbortController(), options = {signal:life.signal};
  let visible = false, suspended = false;
  function sync() {
    root.toggleAttribute('data-partnership-active', visible && !suspended && !document.hidden
      && !reduced.matches && html.dataset.motion !== 'off' && !html.hasAttribute('data-portfolio-open')
      && !document.querySelector('dialog[open]'));
  }
  const observer = new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    visible = entry.isIntersecting && entry.intersectionRatio >= .3;
    sync();
  }, {threshold:[0,.3]});
  observer.observe(diagram);
  document.addEventListener('visibilitychange', sync, options);
  document.addEventListener('pp-motion-change', sync, options);
  document.addEventListener('pp-portfolio-change', sync, options);
  reduced.addEventListener?.('change', sync, options);
  const dialogs = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) dialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
  function destroy() {
    suspended = true; sync(); observer.disconnect(); dialogs.disconnect(); life.abort();
    root.removeAttribute('data-partnership-ready');
  }
  window.addEventListener('pagehide', event => {
    suspended = true; sync();
    if (!event.persisted) destroy();
  },options);
  window.addEventListener('pageshow', () => {suspended = false;sync();},options);
  return destroy;
}
if (typeof document !== 'undefined') initPartnership(document.querySelector('#white-label-partnership'));

// The header is fixed, so document visibility and overlay state are its lifecycle guards.
export function initBrandMotion(header) {
  if (!header?.querySelector('.pp-brand-logo')) return;
  const html = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const life = new AbortController(), options = {signal:life.signal};
  let suspended = false;
  function sync() {
    html.toggleAttribute('data-brand-active', !suspended && !document.hidden && !reduced.matches
      && html.dataset.motion !== 'off' && !html.hasAttribute('data-portfolio-open')
      && !document.querySelector('dialog[open]'));
  }
  document.addEventListener('visibilitychange',sync,options);
  document.addEventListener('pp-motion-change',sync,options);
  document.addEventListener('pp-portfolio-change',sync,options);
  reduced.addEventListener?.('change',sync,options);
  const dialogs = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) dialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
  window.addEventListener('pagehide',event=>{
    suspended=true;sync();
    if (!event.persisted) {dialogs.disconnect();life.abort();}
  },options);
  window.addEventListener('pageshow',()=>{suspended=false;sync();},options);
  sync();
}
if (typeof document !== 'undefined') initBrandMotion(document.querySelector('#site-header'));
