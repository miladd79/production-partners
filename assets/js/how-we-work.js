import { initKineticText } from './kinetic-text.js';

export const HWW_DURATIONS = Object.freeze([3000, 4000, 3000, 4000]);
export const HWW_REST = 2000;

// Search only forward in the cycle; the rest slot deliberately ends every pass.
export function nextVisibleStep(visible, cursor, count = HWW_DURATIONS.length) {
  for (let i = Math.max(0, cursor); i < count; i++) if (visible.has(i)) return i;
  return -1;
}

// All navigation positions are clamped: the final tablet viewport contains no empty filler.
export function hwwScrollTarget(left, max) {
  return Math.max(0, Math.min(left, Math.max(0, max)));
}

export function hwwLeadingIndex(offsets, scrollLeft, max) {
  if (!offsets.length || max <= 1 || scrollLeft <= 1) return 0;
  if (max - scrollLeft <= 1) return offsets.length - 1;
  return offsets.reduce((best, offset, i) =>
    Math.abs(offset - scrollLeft) < Math.abs(offsets[best] - scrollLeft) ? i : best, 0);
}

function initHwwScroll(root, steps, options, onChange) {
  const board = root.querySelector('.hww-board');
  const nav = root.querySelector('.hww-scroll-nav');
  if (!board || !nav) return null;
  const media = matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1366px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = [...nav.querySelectorAll('[data-hww-go]')];
  const prev = nav.querySelector('[data-hww-prev]'), next = nav.querySelector('[data-hww-next]');
  const label = nav.querySelector('[data-hww-current]'), count = nav.querySelector('[data-hww-count]');
  if (buttons.length !== steps.length || !prev || !next || !label || !count) return null;
  let index = 0, busy = false, pending = null, settleTimer = null;
  const max = () => Math.max(0, board.scrollWidth - board.clientWidth);
  const offsets = () => {
    const origin = board.getBoundingClientRect().left + board.clientLeft - board.scrollLeft;
    return steps.map(step => step.getBoundingClientRect().left - origin);
  };
  function render() {
    nav.hidden = !media.matches;
    if (media.matches) board.tabIndex = 0;
    else board.removeAttribute('tabindex');
    const title = buttons[index].getAttribute('aria-label').split(': ').slice(1).join(': ');
    if (label.textContent !== title) label.textContent = title;
    const text = `${String(index + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`;
    if (count.textContent !== text) count.textContent = text;
    buttons.forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.toggleAttribute('data-hww-reached', i <= index);
    });
    prev.disabled = index === 0;
    next.disabled = index === steps.length - 1;
  }
  function cancelPending() {
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = null; pending = null; busy = false;
  }
  function settle() {
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = null;
    if (!media.matches) {cancelPending(); return;}
    const before = index, wasBusy = busy;
    // Preserve explicit selection when several cards share a clamped end position.
    if (pending !== null && Math.abs(board.scrollLeft - pending.left) <= 2) index = pending.index;
    else index = hwwLeadingIndex(offsets(), board.scrollLeft, max());
    pending = null; busy = false; render();
    if (wasBusy || index !== before) onChange();
  }
  function scheduleSettle() {
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 180);
  }
  function onScroll() {
    if (!media.matches) return;
    if (!busy) {busy = true; onChange();}
    scheduleSettle();
  }
  function go(i) {
    if (!media.matches) return;
    i = Math.max(0, Math.min(i, steps.length - 1));
    const left = hwwScrollTarget(offsets()[i], max());
    index = i; render();
    const instant = reduced.matches || document.documentElement.dataset.motion === 'off';
    // A step can already be fully visible in the final tablet viewport.
    if (Math.abs(board.scrollLeft - left) <= 1) {
      cancelPending(); onChange(); return;
    }
    pending = {index:i, left}; busy = true; onChange();
    board.scrollTo({left, behavior:instant ? 'instant' : 'smooth'});
    scheduleSettle();
  }
  function interrupt() {pending = null;}
  function updateLayout() {
    cancelPending();
    if (media.matches) index = hwwLeadingIndex(offsets(), board.scrollLeft, max());
    else index = 0;
    render(); onChange();
  }
  board.addEventListener('scroll', onScroll, {...options, passive:true});
  board.addEventListener('scrollend', () => {if (busy) settle();}, options);
  board.addEventListener('pointerdown', interrupt, {...options, passive:true});
  board.addEventListener('wheel', interrupt, {...options, passive:true});
  board.addEventListener('keydown', event => {
    if (!media.matches || event.target !== board || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:steps.length-1}[event.key];
    if (target === undefined) return;
    event.preventDefault(); go(target);
  }, options);
  buttons.forEach((button, i) => button.addEventListener('click', () => go(i), options));
  prev.addEventListener('click', () => go(index-1), options);
  next.addEventListener('click', () => go(index+1), options);
  media.addEventListener?.('change', updateLayout, options);
  window.addEventListener('resize', () => {if (media.matches) updateLayout();}, {...options, passive:true});
  render();
  return {get horizontal() {return media.matches;}, get index() {return index;}, get busy() {return busy;}, cancelPending};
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
  let scrollNav = null;
  const allowed = () => !destroyed && !suspended && !document.hidden && !reduce.matches
    && html.dataset.motion !== 'off' && !html.hasAttribute('data-portfolio-open')
    && !document.querySelector('dialog[open]') && visible.size > 0
    && (!scrollNav?.horizontal || (!scrollNav.busy && visible.has(scrollNav.index)));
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
    const horizontal = scrollNav?.horizontal;
    const i = horizontal ? scrollNav.index : nextVisibleStep(visible, cursor);
    if (i === -1) {
      cursor = 0;
      timer = setTimeout(tick, HWW_REST);
      return;
    }
    active = i; cursor = i + 1;
    paint(i);
    timer = setTimeout(horizontal ? () => {
      clear();
      if (allowed()) timer = setTimeout(tick, HWW_REST);
    } : tick, HWW_DURATIONS[i]);
  }
  function sync() {
    if (!allowed()) {clear();cursor = 0;return;}
    if (active !== -1 && !visible.has(active)) {tick();return;}
    if (timer === null) tick();
  }
  scrollNav = initHwwScroll(root, steps, options, () => {
    clear(); cursor = 0; sync();
  });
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
    suspended = true; scrollNav?.cancelPending(); clear(); cursor = 0;
    if (!e.persisted) destroy();
  },options);
  window.addEventListener('pageshow',() => {suspended = false;sync();},options);
  function destroy() {
    if (destroyed) return;
    destroyed = true;scrollNav?.cancelPending();clear();observer.disconnect();dialogs.disconnect();lifecycle.abort();
    root.removeAttribute('data-hww-ready');
  }
  return destroy;
}
if (typeof document !== 'undefined') initHowWeWork(document.querySelector('#how-we-work'));
