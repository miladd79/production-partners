import { HERO_MOTION } from './hero-motion-config.js';

/** Hybrid input only: real document scroll remains the sole animation clock. */
export const STAGE_SCROLL = Object.freeze({
  enabled: true,
  touch: true,
  // One independent gesture completes rotation + gallery on every viewport.
  autoRotate: true,
  quietMs: 260,
  wheelThreshold: 12,
  revealSplitMs: 1650,
  // Allow time for reverse flips before merging the four cards.
  reverseExtraMs: 450,
  galleryMs: 1200,
  // Full rotation and morph, formerly rows-only. Keep the public option name.
  rowsGalleryMs: 1800,
  // A fresh downward gesture at the settled gallery completes its CSS stack.
  galleryExitMs: 1000,
  // Input distance (CSS px) for the entire manual rotation band.
  manualWheelPx: 420,
  manualTouchPx: 340,
  // Allow quicker scrubbing, but never more than a quarter per input event.
  maxManualStep: 0.25
});

const S = HERO_MOTION.stages;
export const STAGE_STOPS = Object.freeze([
  0, S.split[1], S.rotate[1] + HERO_MOTION.rotateStagger * 3, 1
]);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/** Round split down (no premature rotation), last flip up (all four complete). */
export function stopPositions(start, distance) {
  return [Math.round(start), Math.floor(start + distance * STAGE_STOPS[1]),
    Math.ceil(start + distance * STAGE_STOPS[2]), Math.ceil(start + distance)];
}

/** Pure routing. Outside the track, scroll natively except a wheel crossing into it. */
export function stageIntent(y, delta, start, distance, galleryOverlap = 0, autoRotate = false) {
  if (!(distance > 0) || !Number.isFinite(delta) || !delta) return { kind: 'native' };
  const [hero, split, rotated, gallery] = stopPositions(start, distance);
  // Browser zoom can quantize scrollY to fractional CSS pixels.
  const near = [hero, split, rotated, gallery].find(stop => Math.abs(y - stop) < (stop === split && autoRotate ? 1.5 : 0.75));
  if (near !== undefined) y = near;
  const exit = gallery + Math.max(0, galleryOverlap);
  if (autoRotate && galleryOverlap > 0 && Math.abs(y - exit) < .75) y = exit;
  const down = delta > 0;
  const auto = index => ({ kind: 'auto', index });
  if (y < hero) return down && y + delta >= hero ? auto(0) : { kind: 'native' };
  if (y > gallery) {
    if (autoRotate && galleryOverlap > 0) {
      if (down) return { kind: 'native' };
      if (y <= exit) return auto(3);
      return y + delta <= exit ? auto(4) : { kind: 'native' };
    }
    return !down && y + delta <= gallery ? auto(3) : { kind: 'native' };
  }
  if (down) {
    if (y < split) return auto(1);
    if (y < rotated) return autoRotate ? auto(3) : { kind: 'manual' };
    if (y < gallery) return auto(3);
    if (y === gallery && galleryOverlap > 0) return auto(4);
  } else {
    if (autoRotate && y > split) return auto(1);
    if (y > rotated) return auto(2);
    // A fresh upward gesture from any rotation progress reverses the
    // existing timeline all the way to the full hero. Forward scrubbing
    // and the gallery boundary keep their original gesture gates.
    if (y > hero) return auto(0);
  }
  return { kind: 'native' };
}

/** No time-based rotation or queued movement. A single impulse is bounded. */
export function manualPosition(position, delta, low, high, inputPx, maxStep) {
  const fraction = clamp(delta / inputPx, -maxStep, maxStep);
  return clamp(position + fraction * (high - low), low, high);
}

function inspectorInput(event) {
  return document.documentElement.hasAttribute('data-performance-debug') &&
    event.target instanceof Element && event.target.closest('[data-performance-inspector]');
}

export class HeroStageScroll {
  constructor(hero, options = STAGE_SCROLL) {
    this.hero = hero;
    this.options = { ...STAGE_SCROLL, ...options };
    this.raf = 0;
    this.target = null;
    this.pendingStage = null;
    this.earlyWheel = null;
    this.transitionFraction = 0;
    this.transitionDirection = 0;
    this.lastWheel = -Infinity;
    this.wheelOwned = false;
    this.forwardReleaseAt = null;
    this.reverseReleaseAt = null;
    this.wheelDirection = 0;
    this.accum = 0;
    this.touch = null;
    this.manual = null;
    this.returnGuard = null;
    this.nativeTouch = null;
    for (const name of ['onWheel', 'onTouchStart', 'onTouchMove', 'onTouchEnd',
      'onKey', 'onPointer', 'onClick', 'onVisibility', 'onNativeScroll']) this[name] = this[name].bind(this);
    this.onPop = () => this.cancel();
    if (!this.options.enabled) return;
    window.addEventListener('wheel', this.onWheel, { capture: true, passive: false });
    window.addEventListener('scroll', this.onNativeScroll, { passive: true });
    if (this.options.touch) {
      window.addEventListener('touchstart', this.onTouchStart, { capture: true, passive: true });
      window.addEventListener('touchmove', this.onTouchMove, { capture: true, passive: false });
      window.addEventListener('touchend', this.onTouchEnd, { capture: true, passive: true });
      window.addEventListener('touchcancel', this.onTouchEnd, { capture: true, passive: true });
    }
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('pointerdown', this.onPointer, true);
    window.addEventListener('click', this.onClick, true);
    window.addEventListener('popstate', this.onPop);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  active() {
    return document.documentElement.dataset.heatmapPreview !== '1' && !document.documentElement.hasAttribute('data-anchor-scrolling') && this.options.enabled && this.hero.motion && this.hero.distance > 0 &&
      !this.hero.reduce.matches && !document.hidden &&
      !document.documentElement.hasAttribute('data-portfolio-open') &&
      !document.querySelector('dialog[open], .is-menu-open');
  }

  bounds() {
    const y = window.scrollY;
    return { y, start: y + this.hero.track.getBoundingClientRect().top, distance: this.hero.distance };
  }

  intent(delta) {
    const { y, start, distance } = this.bounds();
    return stageIntent(y, delta, start, distance, this.hero.galleryOverlap || 0,
      this.options.autoRotate || this.hero.panelAxis === 'rows');
  }

  galleryStop() {
    const { start, distance } = this.bounds();
    return stopPositions(start, distance)[3];
  }

  returnStop() {
    const gallery = this.galleryStop();
    return gallery + ((this.options.autoRotate || this.hero.panelAxis === 'rows') ? Math.max(0, this.hero.galleryOverlap || 0) : 0);
  }

  // Only a distinct gesture in the final part of a transition may queue one
  // adjacent stop in the same direction. Never queue a forward gallery exit.
  nextQueued(direction) {
    if (this.target === null || this.transitionFraction < .85 || direction !== this.transitionDirection) return null;
    if (direction > 0) return this.target === 1 ? 3 : null;
    if (!(this.options.autoRotate || this.hero.panelAxis === 'rows')) return null;
    return ({4:3, 3:1, 1:0})[this.target] ?? null;
  }

  // Native touch momentum (and platform wheel scrolling) can cross the end of
  // the sticky track without a cancellable input event at the boundary.
  // Arm only on a real upward input originating BELOW the gallery. Programmatic
  // navigation, keyboard and new gestures remain free to enter the earlier stage.
  armReturn(source) {
    if (this.returnGuard?.source === source) this.returnGuard.last = performance.now();
    else this.returnGuard = { source, last: performance.now(), landed: false };
  }

  // A finite tail starts at the boundary, not at every momentum event.
  holdReverseBoundary() {
    this.wheelOwned = true;
    this.wheelDirection = -1;
    if (this.reverseReleaseAt === null) this.reverseReleaseAt = performance.now() + 2 * this.options.quietMs;
  }

  releaseWheel() {
    this.wheelOwned = false;
    this.wheelDirection = 0;
    this.forwardReleaseAt = null;
    this.reverseReleaseAt = null;
    this.accum = 0;
    this.earlyWheel = null;
    this.returnGuard = null;
  }

  onNativeScroll() {
    const guard = this.returnGuard;
    if (!guard || !this.active() || this.target !== null) return;
    const now = performance.now();
    if (!(guard.source === 'touch' && this.nativeTouch) && now - guard.last > this.options.quietMs) {
      this.returnGuard = null;
      return;
    }
    guard.last = now; // Keep ownership through native momentum, not a fixed lock timer.
    const end = this.returnStop();
    if (window.scrollY <= end + .75) {
      if (guard.source === 'wheel') this.holdReverseBoundary();
      // Exact wheel landings also have a bounded tail. Keep touch behavior.
      if (guard.source === 'wheel' || window.scrollY < end - .75) guard.landed = true;
      if (window.scrollY < end - .75) {
        window.scrollTo({ top: end, behavior: 'instant' });
        this.hero.request();
      }
    }
  }

  excluded(target, direction) {
    if (!(target instanceof Element)) return false;
    if (target.closest('input, textarea, select, [contenteditable], dialog, .is-menu-open, [data-pp-chat]')) return true;
    for (let el = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (!/^(auto|scroll|overlay)$/.test(style.overflowY) || el.scrollHeight <= el.clientHeight + 1) continue;
      if (direction > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      if (direction < 0 && el.scrollTop > 1) return true;
    }
    return false;
  }

  // Keep fractional input until it reaches a CSS pixel. Reset on native navigation/resize.
  scrub(delta, inputPx) {
    const { y, start, distance } = this.bounds();
    const [, low, high] = stopPositions(start, distance);
    let m = this.manual;
    if (!m || m.low !== low || m.high !== high || Math.abs(m.lastY - y) > 0.51) {
      m = { low, high, position: y, lastY: y };
    }
    m.position = manualPosition(m.position, delta, low, high, inputPx, this.options.maxManualStep);
    // Do not round to an endpoint until the input actually reaches it.
    const atBoundary = m.position <= low || m.position >= high;
    const next = atBoundary ? m.position : clamp(Math.round(m.position), low + 1, high - 1);
    if (next !== y) window.scrollTo({ top: next, behavior: 'instant' });
    m.lastY = window.scrollY;
    this.manual = atBoundary ? null : m;
    this.hero.request();
    return atBoundary;
  }

  onWheel(e) {
    if (inspectorInput(e) || !this.active() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) || this.excluded(e.target, Math.sign(e.deltaY))) return;
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
    const delta = e.deltaY * scale;
    if (!Number.isFinite(delta) || !delta) return;
    // Event timestamps preserve gesture spacing even when the main thread is busy.
    const now = Number.isFinite(e.timeStamp) ? e.timeStamp : performance.now();
    const fresh = now - this.lastWheel > this.options.quietMs;
    if (fresh) {
      this.releaseWheel();
      this.earlyWheel = this.nextQueued(Math.sign(delta));
    }
    const direction = Math.sign(delta);
    if (this.target !== null && direction !== this.transitionDirection) { this.pendingStage = null; this.earlyWheel = null; }
    // A genuine change of direction at a settled stop is a new intent,
    // not the old gesture's momentum. Never interrupt a running transition.
    if (e.cancelable && this.target === null && this.wheelOwned && this.wheelDirection && direction !== this.wheelDirection) {
      this.releaseWheel();
    }
    if (delta > 0) {
      this.returnGuard = null;
      // A settled forward gallery/stack must not own an endless wheel stream.
      // Keep the original quiet-gesture gate, but cap the post-transition tail.
      // If native input already crossed the stack, release immediately.
      if (this.target === null && this.wheelOwned &&
          (window.scrollY > this.returnStop() + .75 ||
           (this.forwardReleaseAt !== null && performance.now() >= this.forwardReleaseAt &&
            window.scrollY >= this.galleryStop() - .75))) {
        this.releaseWheel();
      }
    } else {
      // A settled reverse transition or native return boundary cannot
      // retain a cancellable upward stream indefinitely. Let the usual
      // router select the next adjacent stop, never jump past it.
      if (e.cancelable && this.target === null && this.wheelOwned &&
          this.reverseReleaseAt !== null && performance.now() >= this.reverseReleaseAt) {
        this.releaseWheel();
      }
      if (window.scrollY > this.returnStop() + .75) this.armReturn('wheel');
    }
    this.lastWheel = now;
    if (!e.cancelable) {
      // A native upward burst is still guarded by the scroll listener.
      if (this.target === null && !this.wheelOwned && !this.returnGuard) this.cancel();
      return;
    }
    if (this.target !== null || this.wheelOwned) {
      // Only a fresh input, not momentum from the original gesture.
      if (this.earlyWheel !== null && Math.sign(delta) === this.transitionDirection) {
        this.accum += delta;
        if (Math.abs(this.accum) >= this.options.wheelThreshold) {
          this.pendingStage = this.earlyWheel; this.earlyWheel = null; this.accum = 0;
        }
      }
      e.preventDefault();
      if (!this.wheelOwned) this.wheelDirection = this.transitionDirection || direction;
      this.wheelOwned = true;
      return;
    }
    // Even if native scrolling landed exactly on the stop, its remaining wheel
    // events are not a fresh request to collapse the gallery.
    if (this.returnGuard?.source === 'wheel' && delta < 0 && window.scrollY <= this.returnStop() + .75) {
      e.preventDefault();
      this.holdReverseBoundary();
      this.returnGuard.landed = true;
      if (window.scrollY < this.returnStop() - .75) window.scrollTo({ top: this.returnStop(), behavior: 'instant' });
      this.hero.request();
      return;
    }
    const intent = this.intent(delta);
    if (intent.kind === 'native') { this.manual = null; return; }
    e.preventDefault();
    if (intent.kind === 'manual') {
      this.accum = 0;
      if (this.scrub(delta, this.options.manualWheelPx)) {
        if (direction < 0) this.holdReverseBoundary();
        else { this.wheelOwned = true; this.wheelDirection = direction; }
      }
      return;
    }
    // A new intent must cross the small wheel threshold; nothing is queued.
    if (Math.sign(this.accum) !== Math.sign(delta)) this.accum = 0;
    this.accum += delta;
    if (Math.abs(this.accum) < this.options.wheelThreshold) return;
    this.wheelOwned = true;
    this.wheelDirection = direction;
    this.accum = 0;
    this.start(intent.index);
  }

  onTouchStart(e) {
    if (inspectorInput(e)) return;
    this.returnGuard = null;
    this.nativeTouch = null;
    if (e.touches.length !== 1) { this.touch = null; this.cancel(); return; }
    if (!this.active() || this.excluded(e.target, 1) || this.excluded(e.target, -1)) { this.touch = null; return; }
    const t = e.touches[0];
    const y = window.scrollY, gallery = this.galleryStop(), end = this.returnStop();
    const inOverlap = end > gallery && y >= gallery - .75 && y <= end + .75;
    if ((!this.hero.stage.contains(e.target) && !inOverlap) || y > end + .75) {
      // Observe (do not hijack) native swipes starting in the next section.
      this.touch = null;
      this.nativeTouch = { x: t.clientX, y: t.clientY, lastY: t.clientY,
        fromBelow: y > end + .75 };
      return;
    }
    this.touch = { x: t.clientX, y: t.clientY, lastY: t.clientY, axis: null,
      early: this.nextQueued(this.transitionDirection),
      consumed: this.target !== null && this.nextQueued(this.transitionDirection) === null, native: false };
  }

  onTouchMove(e) {
    if (!this.active() || e.touches.length !== 1) return;
    const t = e.touches[0];
    const native = this.nativeTouch;
    if (native) {
      const dy = native.lastY - t.clientY;
      native.lastY = t.clientY;
      if (native.fromBelow && Math.abs(t.clientY - native.y) > Math.abs(t.clientX - native.x)) {
        if (dy < 0) this.armReturn('touch');
        else if (dy > 0) this.returnGuard = null;
        // After landing, consume the rest of this swipe if still cancellable;
        // otherwise onNativeScroll clamps the remaining native momentum.
        if (this.returnGuard?.landed && e.cancelable) e.preventDefault();
      }
      return;
    }
    const s = this.touch;
    if (!s || s.native) return;
    if (!e.cancelable) {
      // A non-cancellable momentum event must not abort an owned transition.
      if (this.target !== null || s.consumed) return;
      s.native = true; this.cancel(); return;
    }
    if (!s.axis) {
      const dy = s.y - t.clientY, dx = t.clientX - s.x;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
      if (Math.abs(dx) >= Math.abs(dy)) { s.native = true; return; }
      s.axis = 'vertical';
    }
    const delta = s.lastY - t.clientY;
    s.lastY = t.clientY;
    if (s.consumed || this.target !== null) {
      if (!s.consumed && s.early !== null && Math.sign(delta) === this.transitionDirection) this.pendingStage = s.early;
      if (delta && Math.sign(delta) !== this.transitionDirection) this.pendingStage = null;
      e.preventDefault(); s.consumed = true; return;
    }
    if (!delta) return;
    const intent = this.intent(delta);
    if (intent.kind === 'native') { s.native = true; this.manual = null; return; }
    e.preventDefault();
    if (intent.kind === 'manual') {
      if (this.scrub(delta, this.options.manualTouchPx)) s.consumed = true;
    } else {
      s.consumed = true; // require lift + a new swipe after every automatic/boundary transition
      this.start(intent.index);
    }
  }

  onTouchEnd() {
    this.touch = null;
    this.nativeTouch = null;
    if (this.returnGuard?.source === 'touch') this.returnGuard.last = performance.now();
  }
  onKey(e) {
    if (inspectorInput(e)) return;
    if (['Tab', 'Escape', 'Home', 'End', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) this.cancel();
  }
  onPointer(e) { if (!inspectorInput(e) && e.pointerType === 'mouse') this.cancel(); }
  onClick(e) { if (!inspectorInput(e) && e.target instanceof Element && e.target.closest('a, button')) this.cancel(); }
  onVisibility() { if (document.hidden) this.cancel(); }

  start(index) {
    if (!this.active() || this.target !== null || ![0, 1, 2, 3, 4].includes(index)) return;
    if (index === 4 && !(this.hero.galleryOverlap > 0)) return;
    const { y, start, distance } = this.bounds();
    const from = (y - start) / distance;
    // Stage 4 is outside the hero timeline. The existing native scroll
    // drives CSS stacking while hero progress remains clamped to 1.
    const destination = b => index === 4
      ? stopPositions(b.start, b.distance)[3] + (this.hero.galleryOverlap || 0)
      : stopPositions(b.start, b.distance)[index];
    const to = index === 4 ? (destination({ start, distance }) - start) / distance : STAGE_STOPS[index];
    const reverseRotation = index === 0
      ? clamp((from - STAGE_STOPS[1]) / (STAGE_STOPS[2] - STAGE_STOPS[1]), 0, 1) : 0;
    const fullGallery = index === 3 && from < STAGE_STOPS[2];
    const reverseGallery = index === 1 && from > STAGE_STOPS[1];
    const reverseStack = index === 3 && y > stopPositions(start, distance)[3] + .75;
    const duration = reverseStack || index === 4 ? this.options.galleryExitMs
      : reverseGallery || fullGallery ? this.options.rowsGalleryMs
      : index <= 1 ? this.options.revealSplitMs + reverseRotation * this.options.reverseExtraMs
      : this.options.galleryMs;
    const begun = performance.now();
    let animationBounds = {start,distance};
    let overlap = this.hero.galleryOverlap;
    this.manual = null;
    this.returnGuard = null;
    this.target = index;
    this.forwardReleaseAt = null;
    this.reverseReleaseAt = null;
    this.transitionDirection = Math.sign(destination({start,distance}) - y);
    if (this.wheelOwned && this.transitionDirection) this.wheelDirection = this.transitionDirection;
    this.transitionFraction = 0;
    this.hero.track.dataset.stageScroll = 'running';
    const tick = now => {
      if (!this.active()) { this.cancel(); return; }
      const t = clamp((now - begun) / Math.max(1, duration), 0, 1);
      const ease = t * t * (3 - 2 * t);
      this.transitionFraction = ease;
      // The track origin is stable while pinned. Avoid a layout read on every
      // animation tick; a responsive geometry change invalidates the cache.
      if (animationBounds.distance !== this.hero.distance || overlap !== this.hero.galleryOverlap) {
        animationBounds = this.bounds(); overlap = this.hero.galleryOverlap;
      }
      const b = animationBounds;
      const position = t === 1 ? destination(b)
        : b.start + b.distance * (from + (to - from) * ease);
      window.scrollTo({ top: position, behavior: 'instant' });
      // Drive the render in the same RAF as scroll, not one frame later.
      // Use the actual scroll value so pixel rounding and document clamping
      // match native scrolling. The pinned origin is already in our bounds.
      if (typeof this.hero.renderAtOffset === 'function') this.hero.renderAtOffset(window.scrollY - b.start);
      else if (typeof this.hero.render === 'function') this.hero.render();
      else this.hero.request();
      if (t < 1) this.raf = requestAnimationFrame(tick);
      else {
        this.raf = 0;
        this.target = null;
        // Bound forward ownership from completion, never from the latest wheel
        // event. A sustained stream can then leave the gallery without a click.
        if (this.wheelOwned && this.transitionDirection > 0 && (index === 3 || index === 4)) {
          this.forwardReleaseAt = performance.now() + 2 * this.options.quietMs;
        } else if (this.wheelOwned && this.transitionDirection < 0) {
          this.reverseReleaseAt = performance.now() + 2 * this.options.quietMs;
        }
        this.hero.track.dataset.stageScroll = 'idle';
        // Consume one separately initiated adjacent-stage request, if any.
        const queued = this.pendingStage;
        this.pendingStage = null; this.earlyWheel = null;
        this.transitionDirection = 0;
        if (queued !== null) this.start(queued);
        // Preserve short momentum tails; reverse and forward gallery tails are bounded.
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  cancel() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.target = null;
    this.pendingStage = null; this.earlyWheel = null;
    this.releaseWheel();
    this.transitionFraction = 0;
    this.transitionDirection = 0;
    this.lastWheel = -Infinity;
    this.manual = null;
    this.touch = null;
    this.nativeTouch = null;
    this.returnGuard = null;
    this.hero.track.dataset.stageScroll = 'idle';
  }

  getDiagnostics() {
    const { y, start, distance } = this.bounds();
    const [, low, high, end] = stopPositions(start, distance);
    const phase = this.target !== null ? 'automatic' : y < low ? 'hero' :
      y < high ? ((this.options.autoRotate || this.hero.panelAxis === 'rows') ? 'automatic-rotation-ready' : 'manual-rotation') : y < end ? 'rotation-complete-or-morph' : 'gallery-or-native';
    return { enabled: this.active(), target: this.target, stops: STAGE_STOPS, phase,
      manualProgress: clamp((y - low) / Math.max(1, high - low), 0, 1),
      running: this.target !== null, wheelOwned: this.wheelOwned, touch: this.options.touch };
  }
}
