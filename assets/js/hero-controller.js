import { clamp, lerp, smooth, mixRect } from './math.js';
import { HERO_MOTION, mapStops, tallPanelRects, horizontalPanelRects, HERO_ROWS_QUERY, centeredGalleryBand, galleryStackProgress } from './hero-motion-config.js';
import { HeroVideoController, readHeroMediaConfig, captureVideoFrame } from './hero-media.js';
import { panelSourceRect, rowPosterPlacement, focalFromPair } from './hero-media-geometry.js';
import { HeroLivePanels } from './hero-live-panels.js';
import { HeroStageScroll } from './hero-stage-scroll.js';

/** Layout CSS-px thresholds — validated against laptop/zoom viewports. */
export const FULL_MOTION_HEIGHT = 720;
export const COMPACT_MOTION_HEIGHT = 480;
export const MIN_MOTION_WIDTH = 320;
const MIN_CARD = { desktop: { w: 110, h: 72 }, mobile: { w: 96, h: 64 } };

export class HeroController {
  constructor(header) {
    this.header = header;
    this.track = document.querySelector('#hero-experience');
    this.stage = document.querySelector('#hero-stage');
    this.intro = document.querySelector('#hero-intro');
    this.photo = document.querySelector('#hero-photo');
    this.videoEl = document.querySelector('#hero-video');
    this.videoToggle = document.querySelector('#hero-video-toggle');
    this.content = document.querySelector('#hero-content');
    this.shade = this.intro.querySelector('.hero-shade');
    this.meta = this.intro.querySelector('.hero-meta');
    this.work = this.track.querySelector('.work');
    this.beyond = this.track.nextElementSibling?.matches('#beyond-design') ? this.track.nextElementSibling : null;
    this.beyondShell = this.beyond?.querySelector('.bd-shell');
    this.heading = document.querySelector('#work-heading');
    this.anchor = document.querySelector('#selected-work');
    this.cards = [...this.track.querySelectorAll('.project-card')];
    this.cardParts = this.cards.map(card => ({
      rotor: card.querySelector('.card-rotor'),
      frontFace: card.querySelector('.card-front'),
      backFace: card.querySelector('.card-back'),
      front: card.querySelector('.card-front img'),
      caption: card.querySelector('.card-caption')
    }));
    this.videoToggleLabel = this.videoToggle?.querySelector('.hero-video-toggle-label');
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    this.rowsQuery = matchMedia(HERO_ROWS_QUERY);
    this.raf = 0;
    this.refreshRaf = 0;
    this.progress = 0;
    this.motion = false;
    this.mode = 'static';
    this.driver = 'native';
    this.fallbackReason = 'pending';
    this.warnings = [];
    this.mediaConfig = readHeroMediaConfig();
    this.panelFocal = focalFromPair(this.mediaConfig.focal || [50, 50]);
    this.handoffState = 'live';
    this.capturedFrame = null;
    this._cardAngles = [0, 0, 0, 0];
    this._panelsVisible = false;
    this._visibleVideoFaces = 0;
    this._videoSuspendReason = '';
    this.livePanels = null;

    // Native colour video owns the fullscreen stage. No tile renderer or WebGL import.
    this.video = new HeroVideoController({
      video: this.videoEl, config: this.mediaConfig, reducedMotion: this.reduce
    });
    if (this.videoEl) {
      this.videoEl.style.objectPosition = this.photo?.dataset.focal || '50% 50%';
      this.livePanels = new HeroLivePanels({ video: this.videoEl, cards: this.cards,
        stage: this.stage, focal: this.mediaConfig.focal || [50, 50] });
      this.livePanels.mount();
      this.videoEl.addEventListener('emptied', () => this.livePanels.invalidateFrame());
      for (const event of ['loadeddata', 'seeked', 'playing', 'pause', 'error', 'emptied', 'hero-frame-ready']) {
        this.videoEl.addEventListener(event, this.request.bind(this));
      }
    }
    this.videoReady = this.video.init().then(() => this.request()).catch(() => this.request());
    this.refresh = this.refresh.bind(this);
    this.scheduleRefresh = this.scheduleRefresh.bind(this);
    this.request = this.request.bind(this);
    this.render = this.render.bind(this);

    this.photo?.addEventListener('load', this.request);
    for (const card of this.cards.slice(0, 4)) {
      card.querySelector('.card-front img')?.addEventListener('load', () => {
        this._lastGeometryProgress = null;
        this.request();
      });
    }
    window.addEventListener('scroll', this.request, { passive: true });
    window.addEventListener('resize', this.scheduleRefresh, { passive: true });
    this.reduce.addEventListener('change', this.scheduleRefresh);
    this.rowsQuery.addEventListener('change', this.scheduleRefresh);
    if (window.visualViewport) {
      // visualViewport resize fires for browser chrome; layout mode still uses layout viewport.
      window.visualViewport.addEventListener('resize', this.scheduleRefresh, { passive: true });
      window.visualViewport.addEventListener('scroll', this.request, { passive: true });
    }
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(this.scheduleRefresh);
      this.ro.observe(this.stage);
    }
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => this.scheduleRefresh()).catch(() => {});
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.intro.setAttribute('data-background-hidden', '');
        this.livePanels?.stop('tab-hidden');
      }
      this.request();
    });
    document.addEventListener('pp-motion-change', this.request);
    document.addEventListener('pp-portfolio-change', this.request);
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href="#selected-work"]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      this.goToWork();
    });

    // The overlay can cover a still-sticky card. Keyboard focus must never
    // remain behind that opaque surface; reveal the gallery when needed.
    this.work.addEventListener('focusin', e => {
      if (!this.motion || !this.beyond || !e.target.closest('.project-card, #work-title')) return;
      const r = e.target.getBoundingClientRect();
      if (this.beyond.getBoundingClientRect().top < r.bottom || r.top < this.headerReserve()) {
        this.stageScroll?.cancel();
        window.scrollTo({ top: window.scrollY + this.track.getBoundingClientRect().top + this.distance, behavior: 'instant' });
        this.render();
      }
    });

    this.videoToggle?.addEventListener('click', async () => {
      await this.video.toggleUserPlayback();
      this.syncVideoToggle();
      this.request();
    });

    this.track.style.setProperty('--hero-perspective', `${HERO_MOTION.perspectivePx}px`);
    this.refresh();
    this.stageScroll = new HeroStageScroll(this);
    requestAnimationFrame(() => requestAnimationFrame(this.refresh));
    // Fresh loads clear URL hashes in boot-scroll.js — do not auto-jump to #selected-work.
    window.__PP_HERO__ = this;
  }

  syncVideoToggle() {
    const btn = this.videoToggle;
    if (!btn) return;
    const usable = this.mediaConfig.mode === 'video' && this.video && this.video.status !== 'skipped' && this.video.status !== 'error' && this.video.status !== 'destroyed' && !this.reduce.matches && this.video.frameReady;
    const paused = this.video.userPaused || this.videoEl?.paused;
    const state = !usable ? 'hidden' : paused ? 'paused' : 'playing';
    if (state === this._videoToggleState) return;
    this._videoToggleState = state;
    btn.hidden = !usable;
    if (!usable) return;
    btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    btn.setAttribute('aria-label', paused ? 'Play background video' : 'Pause background video');
    if (this.videoToggleLabel) this.videoToggleLabel.textContent = paused ? 'Play video' : 'Pause video';
    btn.classList.toggle('is-paused', Boolean(paused));
  }

  syncCssVideoRender() {
    if (!this.track) return;
    const cssVideo = this.mediaConfig.mode === 'video' && !this.reduce.matches &&
      this.video?.surfaceReady && this.videoEl?.readyState >= 2 &&
      !this.videoEl.error && !['error', 'skipped'].includes(this.video.status);
    // Keep the poster below the native video, including through source changes.
    this.track.classList.toggle('has-native-video', Boolean(cssVideo));
    const render = this.livePanels?.running && this._visibleVideoFaces > 0
      ? 'live-panels' : cssVideo ? 'css-video' : 'poster';
    if (this.track.dataset.heroRender !== render) this.track.dataset.heroRender = render;
  }

  /**
   * Fallback-only still capture for unsupported / failed live panel paths.
   */
  applyCapturedFrame(capture) {
    if (!capture?.dataUrl) return false;
    this.capturedFrame = capture;
    if (this.photo) {
      this.photo.src = capture.dataUrl;
      this.photo.style.filter = 'none';
      this.photo.style.opacity = '1';
    }
    this.livePanels?.showFallbackStills(capture.dataUrl);
    for (const img of this.track.querySelectorAll('[data-hero-panel-src]')) {
      img.parentElement?.querySelector('source')?.remove();
      img.src = capture.dataUrl;
    }
    return true;
  }

  /**
   * Continuous live video lifecycle — do not freeze at scroll start.
   * Suspend only when no front-facing video surface remains visible.
   */
  syncLiveVideoPlayback(p, { angles = [], panelsVisible = false } = {}) {
    if (this.mediaConfig.mode !== 'video' || !this.videoEl) return;

    this._cardAngles = angles;
    this._panelsVisible = panelsVisible;
    const splitA = HERO_MOTION.stages.split[0];
    let visibleFaces = 0;
    if (p < splitA || (!this.motion && p < 1)) {
      // Native fullscreen video owns the surface.
      visibleFaces = this.video?.frameReady ? 1 : 0;
      this.handoffState = 'live';
    } else if (panelsVisible) {
      visibleFaces = angles.reduce((count, angle) => {
        const a = ((Number(angle) % 360) + 360) % 360;
        return count + (a < 90 || a > 270 ? 1 : 0);
      }, 0);
      this.handoffState = visibleFaces > 0 ? 'live-panels' : 'suspended';
    } else {
      visibleFaces = 0;
      this.handoffState = 'suspended';
    }
    this._visibleVideoFaces = visibleFaces;

    const dialogOpen = document.documentElement.hasAttribute('data-portfolio-open');
    const usable = !this.reduce.matches && !document.hidden && !dialogOpen &&
      !['skipped', 'error'].includes(this.video.status) && !this.videoEl.error;
    const needsPlayback = usable && visibleFaces > 0 && !this.video.userPaused;
    if (this.livePanels) {
      const sizeChanged = this.livePanels.setStageSize(this.w || this.stage?.clientWidth || 1, this.h || this.stage?.clientHeight || 1, this.panelAxis);
      const facesChanged = this.livePanels.setFaceState({ angles, visibleCount: panelsVisible ? visibleFaces : 0 });
      if (usable && panelsVisible && visibleFaces > 0) {
        // Geometry is independent of frame distribution. Only paint immediately on
        // activation / resize / a newly visible face, never on each scroll tick.
        if (sizeChanged || facesChanged || !this.livePanels.running) this.livePanels.seedFrame();
        const presenting = needsPlayback && this.video.frameReady && !this.videoEl.paused;
        if (presenting) this.livePanels.start();
        else if (this.livePanels.running) this.livePanels.stop('paused');
      } else {
        if (this.livePanels.running) this.livePanels.stop('fronts-hidden');
      }
    }
    this.video.setPlaybackWanted(needsPlayback);
    this._videoSuspendReason = needsPlayback ? '' : document.hidden ? 'tab-hidden' : dialogOpen ? 'portfolio-open' : this.reduce.matches ? 'reduced-motion' : this.video.userPaused ? 'user-paused' : 'no-visible-fronts';

    // Exceptional fallback: if panels are visible but live composer failed, capture once.
    if (usable && panelsVisible && visibleFaces > 0 && this.livePanels && !this.livePanels.enabled && !this.capturedFrame) {
      const capture = captureVideoFrame(this.videoEl, { focal: this.mediaConfig.focal || [50, 50] });
      if (capture) this.applyCapturedFrame(capture);
    }

    this.syncVideoToggle();
  }

  updateHeroShade(p, textFade) {
    if (!this.shade) return;
    const splitA = HERO_MOTION.stages.split[0];
    // Coordinated multilayer fade — center scrim tracks typography; overall clears into panels.
    const strength = 1 - smooth(0.02, splitA, p);
    const center = 0.38 * textFade;
    const top = 0.5 * Math.max(textFade, 0.28);
    const bottom = 0.45 * Math.max(textFade, 0.22);
    const base = 0.16 * (0.55 + 0.45 * textFade);
    this.shade.style.opacity = String(strength);
    this.intro?.style.setProperty('--hero-shade-strength', String(strength));
    this.intro?.style.setProperty('--hero-center-shade', String(center));
    this.intro?.style.setProperty('--hero-top-shade', String(top));
    this.intro?.style.setProperty('--hero-bottom-shade', String(bottom));
    this.intro?.style.setProperty('--hero-base-shade', String(base));
  }

  /**
   * Instant reset to the fullscreen colour hero (progress 0).
   * Used after fresh load/reload coordination — never animated.
   */
  resetInitialView({ force = true } = {}) {
    const boot = window.__PP_BOOT_SCROLL__;
    if (!force && boot?.userInteracted) return this;
    this.stageScroll?.cancel();
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    this.progress = 0;
    if (typeof this.header.setTheme === 'function') this.header.setTheme('hero', { force: true });
    else this.header.setLight(false);
    this.render();
    return this;
  }

  /** CSS layout viewport — tracks page zoom as CSS pixels, not pinch-zoom visualViewport. */
  layoutViewport() {
    const doc = document.documentElement;
    return {
      width: Math.round(doc.clientWidth || window.innerWidth || 0),
      height: Math.round(doc.clientHeight || window.innerHeight || 0)
    };
  }

  scheduleRefresh() {
    if (this._refreshing || this.refreshRaf) return;
    this.refreshRaf = requestAnimationFrame(() => {
      this.refreshRaf = 0;
      this.refresh();
    });
  }

  getDiagnostics() {
    const layout = this.layoutViewport();
    const vv = window.visualViewport;
    const content = this.content?.getBoundingClientRect();
    const headline = this.content?.querySelector('h1');
    return {
      motion: this.motion,
      mode: this.mode,
      fallbackReason: this.fallbackReason,
      progress: this.motion ? this.progress : null,
      driver: this.driver,
      stageScroll: this.stageScroll?.getDiagnostics() || null,
      layoutViewport: layout,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      clientViewport: {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight
      },
      visualViewport: vv
        ? { width: vv.width, height: vv.height, scale: vv.scale, offsetTop: vv.offsetTop }
        : null,
      devicePixelRatio: window.devicePixelRatio,
      reducedMotion: this.reduce.matches,
      stage: {
        width: this.stage?.clientWidth || 0,
        height: this.stage?.clientHeight || 0
      },
      heroContent: content
        ? { width: Math.round(content.width), height: Math.round(content.height) }
        : null,
      availableContentHeight: this.stage
        ? Math.max(0, this.stage.clientHeight - (this.meta?.offsetHeight || 0) - 24)
        : null,
      headerHeight: this.headerReserve(),
      headerTheme: this.header?.getTheme?.() || document.querySelector('#site-header')?.getAttribute('data-header-theme'),
      portfolioAvailableHeight: this._portfolioAvailable || null,
      scrollTrackHeight: this.track?.getBoundingClientRect().height || null,
      scrollDistance: this.distance || null,
      headlineFontSize: headline ? getComputedStyle(headline).fontSize : null,
      breakpoint: this.mobile ? 'mobile' : 'desktop',
      warnings: this.warnings.slice(),
      cssBreakpoint: this.activeCssBreakpoint(),
      flipTiles: null,
      heroMedia: {
        mode: this.mediaConfig?.mode || 'image',
        video: this.video?.getDiagnostics?.() || null,
        handoffState: this.handoffState,
        capturedTimestamp: this.capturedFrame?.timestamp ?? null,
        posterVisible: this.photo ? getComputedStyle(this.photo).opacity !== '0' : null,
        webglVisible: false,
        videoRenderingMode: this.track?.dataset.heroRender || null,
        grayscale: 0,
        overlay: {
          strength: this.intro ? getComputedStyle(this.intro).getPropertyValue('--hero-shade-strength').trim() : null,
          base: this.intro ? getComputedStyle(this.intro).getPropertyValue('--hero-base-shade').trim() : null,
          top: this.intro ? getComputedStyle(this.intro).getPropertyValue('--hero-top-shade').trim() : null,
          center: this.intro ? getComputedStyle(this.intro).getPropertyValue('--hero-center-shade').trim() : null,
          bottom: this.intro ? getComputedStyle(this.intro).getPropertyValue('--hero-bottom-shade').trim() : null
        },
        livePanels: this.livePanels?.getDiagnostics?.() || null,
        visibleVideoFaces: this._visibleVideoFaces,
        cardAngles: this._cardAngles?.slice?.() || null,
        suspendReason: this._videoSuspendReason || null,
        userPaused: Boolean(this.video?.userPaused)
      },
      motionConfig: {
        perspectivePx: HERO_MOTION.perspectivePx,
        splitRadiusPx: HERO_MOTION.splitRadiusPx,
        galleryRadiusPx: HERO_MOTION.galleryRadiusPx,
        splitScale: HERO_MOTION.splitScale,
        rotateZOuter: HERO_MOTION.rotateZOuter
      }
    };
  }

  activeCssBreakpoint() {
    const w = this.layoutViewport().width;
    if (w <= 420) return 'max-420';
    if (w <= 800) return 'max-800';
    return 'desktop';
  }

  motionDecision() {
    const { width, height } = this.layoutViewport();
    this.warnings = [];

    if (this.reduce.matches) {
      return {
        motion: false,
        mode: 'static',
        reason: `prefers-reduced-motion (layout ${width}x${height})`
      };
    }
    if (width < MIN_MOTION_WIDTH) {
      return {
        motion: false,
        mode: 'static',
        reason: `layout width ${width}px < ${MIN_MOTION_WIDTH}px`
      };
    }
    if (height < COMPACT_MOTION_HEIGHT) {
      return {
        motion: false,
        mode: 'static',
        reason: `layout height ${height}px < ${COMPACT_MOTION_HEIGHT}px (too constrained for cinematic composition)`
      };
    }
    if (height >= FULL_MOTION_HEIGHT) {
      return { motion: true, mode: 'full', reason: 'none' };
    }
    return {
      motion: true,
      mode: 'compact',
      reason: `compact motion (layout height ${height}px in ${COMPACT_MOTION_HEIGHT}–${FULL_MOTION_HEIGHT - 1}px)`
    };
  }

  /** Floating header occupies top inset + bar height over the sticky stage. */
  headerReserve() {
    const el = document.querySelector('#site-header');
    if (!el) return this.mobile ? 68 : 88;
    const top =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-top')) || 0;
    return Math.max(Math.ceil(el.getBoundingClientRect().height + top), Math.ceil(el.offsetHeight + top));
  }

  goToWork(updateHash = true) {
    this.stageScroll?.cancel();
    if (updateHash && location.hash !== '#selected-work') history.pushState(null, '', '#selected-work');
    const y = this.motion
      ? window.scrollY + this.track.getBoundingClientRect().top + this.distance
      : this.anchor.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: y, behavior: 'auto' });
    this.render();
    this.heading.querySelector('h2').focus({ preventScroll: true });
  }

  applyMode(mode) {
    this.mode = mode;
    this.track.dataset.motionMode = mode;
    document.documentElement.dataset.motionMode = mode;
    this.track.classList.toggle('is-motion', mode === 'full' || mode === 'compact');
    this.track.classList.toggle('is-compact', mode === 'compact');
    this.track.classList.toggle('is-full', mode === 'full');
  }

  refresh() {
    if (this._refreshing || document.documentElement.hasAttribute('data-portfolio-open')) return;
    this._refreshing = true;
    const wasMotion = this.motion;
    const old = this.progress;
    // Preserve the settled gallery or partial stacking position on resize.
    const previousDistance = this.distance || 0;
    const previousHeight = this.h || 0;
    const previousOverlap = this.galleryOverlap || 0;
    const previousOffset = -this.track.getBoundingClientRect().top - previousDistance;
    const near =
      wasMotion &&
      this.track.getBoundingClientRect().top <= 0 &&
      this.track.getBoundingClientRect().bottom >= this.stage.clientHeight - 1;

    const decision = this.motionDecision();
    this.motion = decision.motion;
    this.fallbackReason = decision.reason;
    const layout = this.layoutViewport();
    // Unify sticky stage height with the layout viewport used for geometry.
    if (decision.motion) {
      this.track.style.setProperty('--hero-height', `${layout.height}px`);
    } else {
      this.track.style.removeProperty('--hero-height');
    }

    this.applyMode(decision.mode);
    this.track.dataset.fallback =
      decision.mode === 'static' ? decision.reason : decision.reason === 'none' ? 'none' : decision.reason;

    // Responsive video source: only reload when the desktop/mobile breakpoint crosses.
    if (this.mediaConfig.mode === 'video' && this.handoffState === 'live') {
      this.video?.syncSourceForLayout?.();
    }

    if (this.motion) {
      if (this.anchor.parentNode !== this.track) this.track.append(this.anchor);
      this.w = this.stage.clientWidth || layout.width;
      this.h = this.stage.clientHeight || layout.height;
      if (this.h < 100) this.h = layout.height;
      this.mobile = this.w <= 800;
      this.panelAxis = this.rowsQuery.matches ? 'rows' : 'columns';
      this.track.dataset.panelAxis = this.panelAxis;
      this.compact = this.mode === 'compact';

      const scrollFactor = this.mobile
        ? this.compact
          ? HERO_MOTION.scrollFactorMobileCompact
          : HERO_MOTION.scrollFactorMobileFull
        : this.compact
          ? HERO_MOTION.scrollFactorCompact
          : HERO_MOTION.scrollFactorFull;
      this.distance = Math.round(this.h * scrollFactor);
      this.track.style.setProperty('--scroll-distance', `${this.distance}px`);
      this.syncGalleryStack();

      this.geometry();
      this._lastGeometryProgress = null;
      if (near && wasMotion && old > 0 && old < 1) {
        window.scrollTo({
          top: window.scrollY + this.track.getBoundingClientRect().top + this.distance * old,
          behavior: 'auto'
        });
      }
      else if (wasMotion && previousDistance > 0 && previousOffset >= -1 &&
          previousOffset <= previousOverlap + 1 &&
          (previousDistance !== this.distance || previousHeight !== this.h || previousOverlap !== this.galleryOverlap)) {
        const fraction = previousOverlap > 0 ? clamp(previousOffset / previousOverlap) : 0;
        window.scrollTo({ top: window.scrollY + this.track.getBoundingClientRect().top +
          this.distance + this.galleryOverlap * fraction, behavior: 'instant' });
      }
      this.checkContentFit();
    } else {
      this.stageScroll?.cancel();
      this.distance = 0;
      this.syncGalleryStack();
      if (this.anchor.parentNode !== this.work) this.work.append(this.anchor);
      this.track.style.removeProperty('--scroll-distance');
      this.track.style.removeProperty('--hero-height');
      this.resetStatic();
    }
    this.render();
    this._refreshing = false;
  }

  checkContentFit() {
    if (!this.motion || this.progress > 0.05) return;
    const stage = this.stage.getBoundingClientRect();
    const content = this.content.getBoundingClientRect();
    const meta = this.meta.getBoundingClientRect();
    if (content.bottom > meta.top - 4) {
      this.warnings.push('Hero content may overlap scroll meta at current typography/spacing');
    }
    if (content.top < stage.top + this.headerReserve()) {
      this.warnings.push('Hero content may sit under fixed header');
    }
  }

  /** Extend the sticky track without extending the hero animation clock.
   * An equal negative margin on the following section cancels the extra
   * document height, so native scrolling moves it over the settled gallery. */
  syncGalleryStack() {
    this.galleryOverlap = this.motion && this.beyond
      ? Math.min(this.h, this.beyond.offsetHeight) : 0;
    this.track.style.setProperty('--gallery-overlap', `${this.galleryOverlap}px`);
    this.beyond?.style.setProperty('--gallery-overlap', `${this.galleryOverlap}px`);
  }

  /** Depth is independent of the clamped hero progress (which stays at 1
   * throughout the overlap). Reuse its existing scroll RAF, with no extra loop.
   * Clear the effect when outside the visible track or decorative motion is off. */
  syncGalleryDepth(offset = 0) {
    const enabled = this.motion && this.beyond && !this.reduce.matches &&
      document.documentElement.dataset.motion !== 'off';
    const overlap = this.galleryOverlap || 0;
    // At a full-height overlap the opaque section covers the released stage.
    const visibleUntil = this.distance + overlap + (overlap < this.h ? this.h : 0);
    const raw = enabled && offset <= visibleUntil
      ? galleryStackProgress(offset, this.distance, overlap) : 0;
    const depth = Math.round(raw * 1000) / 1000;
    if (depth === this._galleryDepth) return;
    this._galleryDepth = depth;
    this.track.toggleAttribute('data-stack-depth', depth > 0);
    if (depth > 0) this.work.style.setProperty('--stack-depth', String(depth));
    else this.work.style.removeProperty('--stack-depth');

    // Keep the covering surface opaque. Only its contents soften on entry,
    // reaching full clarity early, before the main text reaches the reading zone.
    const entering = depth > 0 && depth < .60;
    this.beyond?.toggleAttribute('data-stack-entering', entering);
    if (entering) {
      const clarity = smooth(0, .60, depth);
      this.beyondShell?.style.setProperty('--stack-clarity', String(clarity));
    } else this.beyondShell?.style.removeProperty('--stack-clarity');
  }

  panelRects(margin, gap) {
    const layout = this.panelAxis === 'rows' ? horizontalPanelRects : tallPanelRects;
    return layout({ width: this.w, height: this.h, margin, gap,
      header: this.headerReserve(), mobile: this.mobile, compact: this.compact });
  }

  geometry() {
    const { w, h, mobile, compact } = this;
    // The heading and static editorial sections share the same CSS rail.
    // Read its resolved layout, not a separate viewport formula.
    const gutter = parseFloat(getComputedStyle(this.heading).left) || (mobile ? 20 : 32);
    const margin = mobile ? (compact ? 10 : 12) : compact ? Math.max(20, w * 0.03) : Math.max(32, w * 0.045);
    const peakGap = mobile
      ? compact
        ? Math.min(HERO_MOTION.compactSplitGapPeak, 12)
        : Math.min(HERO_MOTION.compactSplitGapPeak + 4, 18)
      : compact
        ? Math.min(HERO_MOTION.splitGapPeak - 6, w * 0.02)
        : Math.min(HERO_MOTION.splitGapPeak, w * 0.024);
    const settleGap = mobile
      ? compact
        ? Math.min(HERO_MOTION.compactSplitGapSettle, 10)
        : Math.min(HERO_MOTION.compactSplitGapSettle + 2, 14)
      : compact
        ? Math.min(HERO_MOTION.splitGapSettle - 4, w * 0.014)
        : Math.min(HERO_MOTION.splitGapSettle, w * 0.018);

    const rows = this.panelAxis === 'rows';
    this.start = this.cards.slice(0, 4).map((_, i) => {
      const {sx, sy, sw, sh} = panelSourceRect(w, h, i, 4, this.panelAxis);
      return [sx, sy, sw, sh];
    });
    const rowMargin = Math.max(14, Math.min(28, w * .035));
    this.splitPeak = this.panelRects(rows ? rowMargin : margin, rows ? (compact ? 10 : 14) : peakGap);
    this.splitSettle = this.panelRects(rows ? rowMargin : margin, rows ? (compact ? 8 : 10) : settleGap);
    // Back-compat alias used by diagnostics / older mental model
    this.split = this.splitPeak;

    const header = this.headerReserve() || (mobile ? 68 : compact ? 72 : 88);
    const prevVis = this.heading.style.visibility;
    const prevOp = this.heading.style.opacity;
    this.heading.style.visibility = 'hidden';
    this.heading.style.opacity = '1';
    const headH = this.heading.offsetHeight || (compact ? 44 : 64);
    this.heading.style.visibility = prevVis;
    this.heading.style.opacity = prevOp;

    // The final gallery has its own editorial rhythm, not the tall split-card height.
    // Use the real header reserve and the shared CSS gap (including compact layouts).
    const topGap = parseFloat(getComputedStyle(this.heading).getPropertyValue('--gallery-top-gap')) || 24;
    const headGap = compact ? 12 : 20;
    const gw = Math.max(120, parseFloat(getComputedStyle(this.heading).width) || w - gutter * 2);
    const g = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gallery-gap')) || (mobile ? 8 : 12);
    const mins = mobile ? MIN_CARD.mobile : MIN_CARD.desktop;
    const minBand = mobile ? mins.h * 3 + g * 2 : mins.h * 2 + g;
    // Cap by viewport height and rail width; balance the remaining space
    // above and below the entire gallery, not just its image grid.
    const preferred = mobile ? Math.min(h * .64, 560) : Math.min(h * .60, gw * .43, 560);
    const { headingTop, cardTop: top, galleryHeight: gh } = centeredGalleryBand({
      height: h, header, headingHeight: headH, headingGap: headGap,
      minGap: topGap, preferred, minBand
    });
    this.heading.style.top = `${headingTop}px`;
    this._portfolioAvailable = Math.round(gh);

    if (mobile) {
      let featureH = Math.round(gh * (compact ? 0.34 : 0.39));
      let ch = (gh - featureH - 2 * g) / 2;
      const cw = (gw - g) / 2;
      if (ch < mins.h || featureH < mins.h) {
        featureH = Math.max(mins.h, Math.round((gh - 2 * g) * 0.36));
        ch = Math.max(mins.h, (gh - featureH - 2 * g) / 2);
      }
      // Final clamp so row bottoms stay on-stage.
      const total = featureH + ch * 2 + g * 2;
      if (total > gh) {
        const scale = gh / total;
        featureH *= scale;
        ch *= scale;
      }
      this.final = [
        [gutter, top, gw, featureH],
        [gutter, top + featureH + g, cw, ch],
        [gutter + cw + g, top + featureH + g, cw, ch],
        [gutter, top + featureH + g + ch + g, cw, ch],
        [gutter + cw + g, top + featureH + g + ch + g, cw, ch]
      ];
    } else {
      const featureW = Math.round((gw - 2 * g) * (compact ? 0.46 : 0.5));
      const cw = (gw - featureW - 2 * g) / 2;
      const ch = Math.max(1, (gh - g) / 2);
      const x = gutter + featureW + g;
      this.final = [
        [gutter, top, featureW, gh],
        [x, top, cw, ch],
        [x + cw + g, top, cw, ch],
        [x, top + ch + g, cw, ch],
        [x + cw + g, top + ch + g, cw, ch]
      ];
    }

    for (const rect of this.final) {
      rect[0] = Math.max(0, rect[0]);
      rect[1] = Math.max(0, rect[1]);
      rect[2] = Math.max(1, rect[2]);
      rect[3] = Math.max(1, Math.min(rect[3], h - rect[1] - 4));
      if (rect[0] + rect[2] > w - 4) rect[2] = Math.max(1, w - 4 - rect[0]);
    }
  }

  resetStatic() {
    this.intro.classList.remove('is-inactive');
    this.intro.inert = false;
    this.intro.removeAttribute('aria-hidden');
    for (const node of [this.intro, this.content, this.meta, this.shade, this.stage, this.heading]) {
      node.removeAttribute('style');
    }
    // Restore native media focal position.
    this.photo.style.objectPosition = this.photo.dataset.focal;
    this.cards.forEach((card, i) => {
      const {rotor, frontFace, backFace, front, caption} = this.cardParts[i];
      card.classList.remove('is-ready');
      card.inert = false;
      card.removeAttribute('aria-hidden');
      for (const n of [card, rotor, frontFace, backFace, front, caption]) {
        n?.removeAttribute('style');
      }
      if (front) front.style.objectPosition = this.photo.dataset.focal;
    });
  }

  request() {
    // The automatic stage driver renders in its own RAF. Scroll/video events
    // will be reflected by that tick, avoiding redundant rendering callbacks.
    if (this.stageScroll?.target != null) return;
    if (!this.raf) this.raf = requestAnimationFrame(this.render);
  }

  /** Continuous face radius: 0 → split → gallery (no sudden corner jumps). */
  faceRadius(i, radiusPx, count = 4) {
    if (radiusPx < 0.05) return '0px';
    // Early separation favors outer corners (reference starts with outer 16px / inner 0),
    // then fills inner corners as radius reaches its peak — adapted from 0 so the hero stays seamless.
    const peak = HERO_MOTION.splitRadiusPx;
    const t = clamp(radiusPx / peak);
    const outer = peak * Math.min(1, t * 2);
    const inner = peak * Math.max(0, (t - 0.5) * 2);
    const o = Math.min(outer, radiusPx);
    const n = Math.min(inner, radiusPx);
    if (this.panelAxis === 'rows') {
      if (i === 0) return `${o}px ${o}px ${n}px ${n}px`;
      if (i === count - 1) return `${n}px ${n}px ${o}px ${o}px`;
      return `${n}px`;
    }
    if (i === 0) return `${o}px ${n}px ${n}px ${o}px`;
    if (i === count - 1) return `${n}px ${o}px ${o}px ${n}px`;
    return `${n}px`;
  }

  cardShadow(intensity) {
    if (intensity <= 0.001) return 'none';
    const border = intensity * HERO_MOTION.shadowBorderPeak;
    const drop = intensity * HERO_MOTION.shadowDropPeak;
    return `inset 0 1px 1px rgba(255,255,255,${border}), inset 0 -24px 48px rgba(0,0,0,${drop}), 0 25px 50px -12px rgba(0,0,0,${drop})`;
  }

  render() {
    this.renderAtOffset();
  }

  renderAtOffset(scrollOffset) {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (!this.motion) {
      this.syncGalleryDepth();
      const b = this.intro.getBoundingClientRect();
      const overLight = b.bottom < this.headerReserve();
      if (typeof this.header.setTheme === 'function') this.header.setTheme(overLight ? 'light' : 'hero');
      else this.header.setLight(overLight);
      // Native video plays only while the static hero is actually on-screen.
      const p = b.bottom > 0 && b.top < innerHeight ? 0 : 1;
      this.intro.toggleAttribute('data-background-hidden', document.hidden || p === 1);
      this.syncLiveVideoPlayback(p, { angles: [0, 0, 0, 0], panelsVisible: false });
      this.syncCssVideoRender();
      this.updateHeroShade(p, 1);
      return;
    }

    // Single authoritative scroll progress — linear pin track (Framer useScroll equivalent).
    // No secondary spring/scrub stack: reference uses direct useTransform maps only.
    const offset = scrollOffset ?? -this.track.getBoundingClientRect().top;
    this.intro.toggleAttribute('data-background-hidden', document.hidden);
    const p = clamp(offset / Math.max(1, this.distance));
    this.progress = p;
    // Must run before the unchanged-geometry early return at progress 1.
    this.syncGalleryDepth(offset);
    const previous = this._lastGeometryProgress;
    if (previous === p) {
      this.syncLiveVideoPlayback(p, { angles: this._cardAngles, panelsVisible: this._panelsVisible });
      this.syncCssVideoRender();
      return;
    }
    this._lastGeometryProgress = p;
    const progressLabel = p.toFixed(3);
    if (this.track.dataset.progress !== progressLabel) this.track.dataset.progress = progressLabel;
    if (previous == null) this.track.dataset.driver = this.driver;

    const S = HERO_MOTION.stages;
    const [contentA, contentB] = S.contentFade;
    const [splitA, splitB] = S.split;
    const [radiusA, radiusB] = S.radius;
    const [rotateA, rotateB] = S.rotate;
    const [morphA, morphB] = S.morph;
    const [fifthA, fifthB] = S.fifth;
    const [headA, headB] = S.heading;
    const [labelA, labelB] = S.labels;
    const [paperA, paperB] = S.paper;

    const textFade = 1 - smooth(contentA, contentB, p);
    // Linear keyframe maps — Componentry useTransform equivalent (no spring).
    const splitT = mapStops(p, [S.splitMovementStart ?? splitA, splitB], [0, 1]);
    const settleT = mapStops(p, [splitB, rotateB], [0, 1]);
    const morph = smooth(morphA, morphB, p);
    const paper = smooth(paperA, paperB, p);
    const lift = this.compact ? 10 : 18;
    const radiusProgress = mapStops(p, [radiusA, radiusB], [0, 1]);
    const shadowProgress = mapStops(p, [radiusA, radiusB], [0, 1]);
    const cardScale = lerp(
      mapStops(p, [S.splitMovementStart ?? splitA, splitB], [1, HERO_MOTION.splitScale]),
      1,
      morph
    );

    this.content.style.opacity = textFade;
    this.content.style.transform = `translateY(${-lift * (1 - textFade)}px)`;
    this.meta.style.opacity = textFade;
    this.updateHeroShade(p, textFade);
    this.intro.style.opacity = 1 - smooth(splitA, splitA + 0.03, p);

    const inactive = p >= contentB;
    if (previous == null || inactive !== (previous >= contentB)) {
      this.intro.inert = inactive;
      this.intro.setAttribute('aria-hidden', inactive ? 'true' : 'false');
    }
    const inactiveIntro = p >= splitA + 0.04;
    if (previous == null || inactiveIntro !== (previous >= splitA + 0.04)) {
      this.intro.classList.toggle('is-inactive', inactiveIntro);
    }
    // A CSS colour mix resolves the live theme even while scroll progress is unchanged.
    this.stage.style.backgroundColor = paper >= 1 ? 'var(--paper)' :
      `color-mix(in srgb, #111512, var(--paper) ${paper * 100}%)`;
    if (typeof this.header.setThemeFromProgress === 'function') this.header.setThemeFromProgress(p);
    else this.header.setLight(p >= fifthA);

    const head = smooth(headA, headB, p);
    this.heading.style.opacity = head;
    this.heading.style.visibility = head > 0 ? 'visible' : 'hidden';
    this.heading.style.transform = `translateY(${(this.compact ? 8 : 12) * (1 - head)}px)`;

    const ready = p >= 0.999;
    const readinessChanged = previous == null || ready !== (previous >= 0.999);
    const label = smooth(labelA, labelB, p);
    const splitRadius = HERO_MOTION.splitRadiusPx * radiusProgress;
    const liveRadius = lerp(splitRadius, HERO_MOTION.galleryRadiusPx, morph);
    const shadowFade = shadowProgress * (1 - morph);

    const cardAngles = [0, 0, 0, 0];
    let panelsVisible = false;

    this.cards.forEach((card, i) => {
      const {rotor, frontFace, backFace, front, caption} = this.cardParts[i];
      let rect;
      let angle = 0;
      let tiltZ = 0;
      let visible;
      let opacity = 1;
      let radius = `${HERO_MOTION.galleryRadiusPx}px`;
      let shadow = 'none';

      if (i < 4) {
        const mid = mixRect(this.splitPeak[i], this.splitSettle[i], settleT);
        rect = mixRect(mixRect(this.start[i], mid, splitT), this.final[i], morph);
        // Bake reference scale (1→0.9) into geometry so transform-origin stays top-left stable.
        if (cardScale < 0.999) {
          const cx = rect[0] + rect[2] / 2;
          const cy = rect[1] + rect[3] / 2;
          const rw = rect[2] * cardScale;
          const rh = rect[3] * cardScale;
          rect = [cx - rw / 2, cy - rh / 2, rw, rh];
        }
        const stagger = HERO_MOTION.rotateStagger * i;
        angle = mapStops(p, [rotateA + stagger, rotateB + stagger], [0, 180]);
        cardAngles[i] = angle;
        // Wide bands rotate around their long axis without Z tilt, which
        // would otherwise overlap neighbouring rows or the floating header.
        const zMag = this.panelAxis === 'rows' ? 0 : i === 0 || i === 3 ? HERO_MOTION.rotateZOuter : HERO_MOTION.rotateZInner;
        const zDir = i <= 1 ? 1 : -1;
        tiltZ = lerp(
          mapStops(p, [rotateA + stagger, rotateB + stagger], [0, zDir * zMag]),
          0,
          morph
        );
        visible = p >= splitA;
        panelsVisible = panelsVisible || visible;
        radius = morph > 0.001 ? `${liveRadius}px` : this.faceRadius(i, liveRadius);
        shadow = this.cardShadow(shadowFade);
        // Still-image fallback strip (hidden when live canvases are active).
        if (front) {
          const rows = this.panelAxis === 'rows';
          front.style.left = rows ? '0' : `${-i * 100}%`;
          front.style.top = rows ? `${-i * 100}%` : '0';
          // Poster-only paths must match the live UVs even after the bands
          // shrink. Keep the CSS percentage crop as a loading fallback.
          if (rows && front.naturalWidth && front.naturalHeight) {
            const placement = rowPosterPlacement(front.naturalWidth, front.naturalHeight,
              this.w, this.h, rect[2], rect[3], i, this.panelFocal.x, this.panelFocal.y);
            for (const [key, value] of Object.entries(placement)) front.style[key] = `${value}px`;
          } else {
            front.style.width = '';
            front.style.height = '';
          }
        }
      } else {
        const appear = smooth(fifthA, fifthB, p);
        rect = this.final[i].slice();
        rect[1] += (this.compact ? 18 : 30) * (1 - appear);
        visible = appear > 0;
        opacity = appear;
        const fifthR = lerp(0, HERO_MOTION.galleryRadiusPx, appear);
        radius = `${fifthR}px`;
        shadow = this.cardShadow(appear * 0.55);
        // Keep reveal mask corners rounded so bottom L/R shade stays circular.
        card.style.clipPath =
          appear >= 0.999 ? 'none' : `inset(${100 * (1 - appear)}% 0 0 0 round ${fifthR}px)`;
      }

      card.style.visibility = visible ? 'visible' : 'hidden';
      card.style.opacity = opacity;
      card.style.width = `${Math.max(1, rect[2])}px`;
      card.style.height = `${Math.max(1, rect[3])}px`;
      // Position on the outer wrapper; rotation stays on the rotor (preserve-3d safe).
      card.style.transform = `translate3d(${rect[0]}px,${rect[1]}px,0)`;
      const axis = this.panelAxis === 'rows' ? 'X' : 'Y';
      rotor.style.transform = `rotate${axis}(${angle}deg) rotateZ(${tiltZ}deg)`;
      rotor.style.transformOrigin = 'center center';

      // Late morph / settled gallery: clip the caption shade to the card radius.
      const clipGallery = ready || morph > 0.85 || i === 4;
      card.style.borderRadius = clipGallery ? radius : '';
      card.style.overflow = clipGallery ? 'hidden' : '';

      if (frontFace) {
        frontFace.style.borderRadius = radius;
        frontFace.style.boxShadow = shadow;
      }
      if (backFace) {
        backFace.style.borderRadius = radius;
        backFace.style.boxShadow = shadow;
      }

      caption.style.opacity = label;
      caption.style.visibility = label > 0 ? 'visible' : 'hidden';
      caption.style.borderRadius = '';
      if (readinessChanged) {
        card.inert = !ready;
        card.setAttribute('aria-hidden', ready ? 'false' : 'true');
        card.classList.toggle('is-ready', ready);
      }
    });

    this.syncLiveVideoPlayback(p, { angles: cardAngles, panelsVisible });
    this.syncCssVideoRender();
  }
}
