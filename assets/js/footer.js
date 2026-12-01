// Phase 11.1: entrance, viewport-gated brand loop and scroll progress.
export function footerProgress(top, height, viewport) {
  const range = height - viewport;
  return range > 0 ? Math.max(0, Math.min(1, top / range)) : 1;
}

export function initFooter(footer = document.querySelector('.pp-ft')) {
  if (!footer || footer.dataset.ftReady) return;
  const root = document.documentElement;
  const logo = footer.querySelector('.pp-ft-logo');
  const top = footer.querySelector('.pp-ft-top');
  const trace = footer.querySelector('.pp-ft-trace');
  if (!logo || !top) return;
  footer.dataset.ftReady = 'true';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let seen = false, timer = 0, raf = 0, logoVisible = false, traceVisible = false;
  const motion = () => root.dataset.motion !== 'off' && !reduce.matches;
  function settle() {
    clearTimeout(timer);
    footer.removeAttribute('data-ft-entering');
  }
  function enter() {
    if (seen || !motion() || document.hidden) return;
    seen = true;
    footer.setAttribute('data-ft-entering', '');
    timer = setTimeout(settle, 700);
  }
  function syncMotion() {
    if (!motion() || document.hidden) settle();
    footer.toggleAttribute('data-ft-logo-active', logoVisible && motion() && !document.hidden);
    footer.toggleAttribute('data-ft-trace-active', traceVisible && motion() && !document.hidden);
  }
  function progress() {
    raf = 0;
    const scroller = document.scrollingElement;
    if (scroller) footer.style.setProperty('--ft-progress', String(footerProgress(scroller.scrollTop, scroller.scrollHeight, scroller.clientHeight)));
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(progress); }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting && e.intersectionRatio > 0)) enter();
      else settle();
    }, {threshold:[0,.05]}).observe(footer);
    new IntersectionObserver(entries => {
      logoVisible = entries[0].isIntersecting && entries[0].intersectionRatio >= .15;
      syncMotion();
    }, {threshold:[0,.15]}).observe(logo);
    if (trace) new IntersectionObserver(([entry]) => {
      traceVisible = entry.isIntersecting && entry.intersectionRatio > 0;
      syncMotion();
    }, {threshold:[0,.01]}).observe(trace);
  }
  document.addEventListener('pp-motion-change', syncMotion);
  reduce.addEventListener?.('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  footer.addEventListener('focusin', settle);
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule, {passive:true});
  if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(document.body);
  top.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // Move keyboard focus out of the footer, without a second scroll jump.
    document.getElementById('main')?.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:motion()?'smooth':'instant'});
  });
  syncMotion();
  progress();
}
if (typeof document !== 'undefined') initFooter();
