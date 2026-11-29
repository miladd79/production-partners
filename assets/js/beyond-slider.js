// One dwell animation and one crossfade at a time. No RAF loop, no carousel dependency.
export const BD_SLIDER_TIMING = Object.freeze({ hold: 5000, fade: 850, visibleRatio: .35 });
export const BD_SLIDER_SWIPE = Object.freeze({ threshold: 48, dominance: 1.15 });
export function nextSlide(index, count, failed = new Set()) {
  for (let step = 1; step < count; step++) {
    const candidate = (index + step) % count;
    if (!failed.has(candidate)) return candidate;
  }
  return index;
}
export function prevSlide(index, count, failed = new Set()) {
  for (let step = 1; step < count; step++) {
    const candidate = (index - step + count) % count;
    if (!failed.has(candidate)) return candidate;
  }
  return index;
}
/** 1 = next, -1 = previous, 0 = ignore (vertical scroll or short flick). */
export function swipeDirection(dx, dy, { threshold = BD_SLIDER_SWIPE.threshold, dominance = BD_SLIDER_SWIPE.dominance } = {}) {
  if (Math.abs(dx) < threshold) return 0;
  if (Math.abs(dx) < Math.abs(dy) * dominance) return 0;
  return dx < 0 ? 1 : -1;
}
export function initBeyondSlider(root, timing = BD_SLIDER_TIMING) {
  const slides = [...root.querySelectorAll('.bd-slide')];
  const nav = root.querySelector('.bd-slide-navigation');
  const dots = [...root.querySelectorAll('[data-slide-index]')];
  const dotStrip = nav?.querySelector('.bd-slide-dots');
  const rail = root.querySelector('.bd-slide-rail>span');
  const counter = root.querySelector('[data-slide-current]');
  const frame = root.querySelector('.bd-photo-frame');
  if (!slides.length || !frame) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hoverDevice = matchMedia('(hover:hover)');
  const failed = new Set(), loads = new Map();
  let index = 0, visible = false, hovered = false, focused = false, dragging = false;
  let ready = false, busy = false, request = 0, dwell = null, fade = null;
  let pendingSelection = null;
  let swipe = null;
  const motion = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  const active = () => !root.hidden;
  const uncovered = () => !document.documentElement.hasAttribute('data-portfolio-open');
  const allowed = () => active() && uncovered() && visible && !document.hidden && motion() && !hovered && !focused && !dragging && ready && slides.length - failed.size > 1;
  function load(i) {
    if (loads.has(i)) return loads.get(i);
    const img = slides[i];
    img.loading = 'eager';
    if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
    const result = new Promise(resolve => {
      let timer;
      const done = ok => {
        clearTimeout(timer);
        img.removeEventListener('load', loaded); img.removeEventListener('error', broken);
        if (!ok) { failed.add(i); if (dots[i]) dots[i].disabled = true; }
        resolve(ok);
      };
      const loaded = () => done(img.naturalWidth > 0);
      const broken = () => done(false);
      if (img.complete) { done(img.naturalWidth > 0); return; }
      img.addEventListener('load', loaded, {once:true}); img.addEventListener('error', broken, {once:true});
      timer = setTimeout(broken, 12000);
    }).then(async ok => {
      if (!ok) return false;
      try { await img.decode?.(); } catch {}
      if (!img.naturalWidth) { failed.add(i); if (dots[i]) dots[i].disabled = true; return false; }
      return true;
    });
    loads.set(i, result); return result;
  }
  function show(i) {
    index = i;
    slides.forEach((img, j) => {
      img.classList.toggle('is-current', i === j);
      img.classList.remove('is-incoming','is-outgoing');
      if (i === j) img.removeAttribute('aria-hidden'); else img.setAttribute('aria-hidden','true');
    });
    dots.forEach((dot,j) => { if (i === j) dot.setAttribute('aria-current','true'); else dot.removeAttribute('aria-current'); });
    // Keep the selected dot visible without scrollIntoView, which could scroll
    // the page (and trigger the sticky hero) while autoplay advances.
    if (dotStrip && dots[i] && dotStrip.clientWidth > 0) {
      const strip = dotStrip.getBoundingClientRect();
      const dot = dots[i].getBoundingClientRect();
      if (dot.left < strip.left) dotStrip.scrollLeft += dot.left - strip.left;
      else if (dot.right > strip.right) dotStrip.scrollLeft += dot.right - strip.right;
    }
    if (counter) counter.textContent = String(i+1).padStart(2,'0');
    root.dataset.slideCurrent = String(i);
  }
  function cancelDwell() { const a = dwell; dwell = null; a?.cancel(); }
  function settleFade() { if (fade) { try { fade.finish(); } catch {} } }
  function requestSelection(i) {
    if (!ready || !active() || failed.has(i)) return;
    if (busy) pendingSelection = i;
    else void select(i);
  }
  function selectionFinished() {
    busy = false;
    const next = pendingSelection;
    pendingSelection = null;
    if (active() && uncovered() && !document.hidden && next !== null && next !== index && !failed.has(next)) {
      void select(next);
    } else sync();
  }
  function sync() {
    if (!allowed()) {
      if (ready && slides.length - failed.size <= 1) cancelDwell();
      else dwell?.pause();
      // Never retain an expensive active fade offscreen or with motion disabled.
      if (!active() || !uncovered() || !visible || document.hidden || !motion()) settleFade();
      return;
    }
    if (busy || !rail || !rail.animate) return;
    if (dwell) { dwell.play(); return; }
    const a = rail.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}], {duration:timing.hold,fill:'forwards'});
    dwell = a;
    // Preload only the next candidate during the visible dwell.
    void load(nextSlide(index, slides.length, failed));
    a.finished.then(() => {
      if (dwell !== a) return;
      cancelDwell();
      if (allowed()) void advance();
    }, () => {});
  }
  async function select(i, automatic = false) {
    if (!ready || i === index || failed.has(i) || i < 0 || i >= slides.length) return false;
    const token = ++request;
    cancelDwell(); settleFade(); busy = true;
    const ok = await load(i);
    if (token !== request) return false;
    if (!ok || (automatic && !allowed())) { selectionFinished(); return false; }
    const old = slides[index], incoming = slides[i];
    // The new image is decoded underneath the outgoing image; only the latter
    // fades, so there is no blank frame or double-opacity dip.
    incoming.classList.add('is-incoming'); old.classList.add('is-outgoing');
    if (active() && uncovered() && motion() && visible && !document.hidden && old.animate) {
      const a = old.animate([{opacity:1},{opacity:0}], {duration:timing.fade,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});
      fade = a;
      root.dataset.slideState = 'transition';
      try { await a.finished; } catch {}
      if (fade === a) fade = null;
      if (token !== request) { a.cancel(); return false; }
      show(i); a.cancel();
    } else show(i);
    root.dataset.slideState = 'hold'; selectionFinished(); return true;
  }
  async function advance() {
    // Skip files that fail to load, without spinning indefinitely on an empty set.
    for (let attempt = 0; allowed() && attempt < slides.length; attempt++) {
      const candidate = nextSlide(index, slides.length, failed);
      if (candidate === index || await select(candidate, true)) return;
      if (!failed.has(candidate)) return;
    }
    sync();
  }
  function step(dir) {
    if (!ready || slides.length - failed.size <= 1) return;
    const candidate = dir > 0
      ? nextSlide(index, slides.length, failed)
      : prevSlide(index, slides.length, failed);
    if (candidate !== index) requestSelection(candidate);
  }
  function endSwipe(pointerId, dx = 0, dy = 0) {
    if (!swipe || swipe.id !== pointerId) return;
    const axis = swipe.axis;
    swipe = null;
    dragging = false;
    frame.classList.remove('is-dragging');
    try { frame.releasePointerCapture(pointerId); } catch {}
    sync();
    const dir = axis === 'x' ? swipeDirection(dx, dy) : 0;
    if (dir) step(dir);
  }
  async function initialize() {
    if (!active() || ready || busy) return;
    busy = true;
    for (let i = 0; i < slides.length; i++) {
      if (await load(i)) { show(i); ready = true; break; }
    }
    if (!ready) { slides.forEach(img => img.classList.remove('is-current')); root.dataset.slideState='empty'; }
    else { root.dataset.slideState='hold'; if (nav && slides.length-failed.size>1) nav.hidden=false; }
    busy = false; sync();
  }
  dots.forEach((dot,i) => dot.addEventListener('click', () => requestSelection(i)));
  frame.addEventListener('pointerdown', e => {
    if (e.button !== 0 || swipe || !ready || slides.length - failed.size <= 1) return;
    if (e.target.closest('a, button')) return;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
    dragging = true;
    sync();
    try { frame.setPointerCapture(e.pointerId); } catch {}
  });
  frame.addEventListener('pointermove', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (!swipe.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      swipe.axis = Math.abs(dx) >= Math.abs(dy) * BD_SLIDER_SWIPE.dominance ? 'x' : 'y';
      if (swipe.axis === 'y') { endSwipe(e.pointerId); return; }
      frame.classList.add('is-dragging');
    }
    if (swipe.axis === 'x' && e.cancelable) e.preventDefault();
  });
  frame.addEventListener('pointerup', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    endSwipe(e.pointerId, e.clientX - swipe.x, e.clientY - swipe.y);
  });
  frame.addEventListener('pointercancel', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    endSwipe(e.pointerId);
  });
  frame.addEventListener('lostpointercapture', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    endSwipe(e.pointerId);
  });
  root.addEventListener('pointerenter', e => { if (hoverDevice.matches && e.pointerType !== 'touch') { hovered=true; sync(); } });
  root.addEventListener('pointerleave', () => { hovered=false; sync(); });
  root.addEventListener('focusin', () => { focused=true; sync(); });
  root.addEventListener('focusout', e => { if (!root.contains(e.relatedTarget)) { focused=false; sync(); } });
  root.addEventListener('pp-slider-visibility', () => {
    if (!active()) { pendingSelection = null; visible = false; hovered = false; focused = false; if (swipe) endSwipe(swipe.id); }
    else {
      hovered = hoverDevice.matches && root.matches(':hover'); focused = root.contains(document.activeElement);
      // Recompute when tabs swap in the same frame (IO may not emit a new entry).
      const r = frame.getBoundingClientRect();
      const area = Math.max(0, Math.min(r.right, innerWidth)-Math.max(r.left,0)) * Math.max(0, Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
      visible = r.width*r.height>0 && area/(r.width*r.height)>=timing.visibleRatio;
      if (!('IntersectionObserver' in window) || (r.height>0 && r.top<innerHeight+250 && r.bottom>-250)) void initialize();
    }
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('pp-motion-change', sync);
  document.addEventListener('pp-portfolio-change', sync);
  reduced.addEventListener?.('change', sync);
  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver(entries => {
      if (active() && entries.some(e => e.isIntersecting)) { near.disconnect(); void initialize(); }
    }, {rootMargin:'250px 0px'});
    near.observe(frame);
    new IntersectionObserver(([entry]) => {
      visible = active() && entry.isIntersecting && entry.intersectionRatio >= timing.visibleRatio;
      if (visible) void initialize();
      // A pointer already on the frame on scroll must pause autoplay too.
      hovered = hoverDevice.matches && root.matches(':hover');
      sync();
    }, {threshold:[0,timing.visibleRatio]}).observe(frame);
  } else void initialize();
  // If a slow or broken first image was already loaded, initialize on demand
  // when the section approaches; the no-JS first photo remains the fallback.
}
