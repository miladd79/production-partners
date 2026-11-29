/**
 * Centralized hero media resolution (image / video).
 * Reads config from #hero-media-config JSON — never hardcode paths in other modules.
 */
import { drawCoverFrame } from './hero-media-geometry.js';

export { drawCoverFrame, coverSourceRect, coverTextureTransform, HERO_GRAYSCALE } from './hero-media-geometry.js';

export function readHeroMediaConfig(root = document) {
  const node = root.querySelector('#hero-media-config');
  if (!node) {
    const photo = root.querySelector('#hero-photo');
    return {
      mode: 'image',
      alt: '',
      focal: [50, 50],
      image: {
        url: photo?.dataset.colorSrc || photo?.src || '',
        monochrome_url: photo?.dataset.monoSrc || null
      },
      video: null
    };
  }
  try {
    return JSON.parse(node.textContent);
  } catch {
    return { mode: 'image', image: {}, video: null, focal: [50, 50] };
  }
}

export function layoutWidth() {
  return Math.round(document.documentElement.clientWidth || window.innerWidth || 0);
}

export function prefersDataSave() {
  try {
    return Boolean(navigator.connection?.saveData);
  } catch {
    return false;
  }
}

/**
 * Choose a single video source for the current layout.
 * Mobile quality defaults to lite; never pick full solely because of high DPR.
 */
export function selectVideoSource(videoCfg, { width = layoutWidth(), forceQuality = null } = {}) {
  if (!videoCfg) return null;
  const mobileMax = Number(videoCfg.mobile_max_width) || 800;
  const isMobileLayout = width <= mobileMax;
  if (!isMobileLayout) {
    return {
      key: 'desktop',
      url: videoCfg.desktop,
      poster: videoCfg.desktop_poster,
      quality: 'desktop'
    };
  }
  const quality = forceQuality || videoCfg.mobile_quality || 'lite';
  if (quality === 'full' && videoCfg.mobile) {
    return {
      key: 'mobile',
      url: videoCfg.mobile,
      poster: videoCfg.mobile_poster,
      quality: 'full'
    };
  }
  return {
    key: 'mobile_lite',
    url: videoCfg.mobile_lite || videoCfg.mobile,
    poster: videoCfg.mobile_poster,
    quality: videoCfg.mobile_lite ? 'lite' : 'full'
  };
}

export function selectPosterUrl(config, { width = layoutWidth() } = {}) {
  if (config.mode === 'video' && config.video) {
    const selected = selectVideoSource(config.video, { width });
    return selected?.poster || config.url || config.image?.url || '';
  }
  return config.url || config.image?.url || '';
}

export function waitForVideoFrame(video, { timeoutMs = 8000, preferPresentedFrame = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!(video && typeof video === 'object' && video.nodeName === 'VIDEO')) {
      reject(new Error('Expected HTMLVideoElement'));
      return;
    }
    let settled = false;
    const finish = (ok, reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('canplay', onLoaded);
      video.removeEventListener('error', onError);
      if (ok) resolve(video);
      else reject(new Error(reason || 'Video frame unavailable'));
    };
    const hasDecodableFrame = () => video.readyState >= 2 && video.videoWidth > 0;
    const onLoaded = () => {
      if (!hasDecodableFrame()) return;
      // rvfc only fires once a frame is presented; a paused element can sit at
      // HAVE_CURRENT_DATA forever without a callback. Prefer dimensions+readyState
      // for init, and only wait on rvfc when explicitly requested while playing.
      if (preferPresentedFrame && typeof video.requestVideoFrameCallback === 'function' && !video.paused) {
        try {
          video.requestVideoFrameCallback(() => finish(true));
          return;
        } catch {
          /* fall through */
        }
      }
      finish(true);
    };
    const onError = () => finish(false, video.error?.message || 'Video failed to load');
    const timer = setTimeout(() => {
      if (hasDecodableFrame()) finish(true);
      else finish(false, 'Timed out waiting for a decoded video frame');
    }, timeoutMs);

    video.addEventListener('loadeddata', onLoaded);
    video.addEventListener('canplay', onLoaded);
    video.addEventListener('error', onError);
    if (hasDecodableFrame()) onLoaded();
  });
}

/**
 * Capture the current decoded colour frame — fallback-only for live panel failures.
 */
export function captureVideoFrame(video, { focal = [50, 50], maxEdge = 1920, viewWidth = null, viewHeight = null } = {}) {
  if (!(video && video.nodeName === 'VIDEO') || video.readyState < 2 || !video.videoWidth) {
    return null;
  }
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const scale = Math.min(1, maxEdge / Math.max(vw, vh));
  const width = Math.max(1, Math.round(viewWidth || vw * scale));
  const height = Math.max(1, Math.round(viewHeight || vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
  if (!ctx) return null;
  try {
    const fx = Array.isArray(focal) ? Number(focal[0]) / 100 : 0.5;
    const fy = Array.isArray(focal) ? Number(focal[1]) / 100 : 0.5;
    drawCoverFrame(ctx, video, width, height, fx, fy);
  } catch {
    return null;
  }
  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/webp', 0.92);
  } catch {
    try {
      dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    } catch {
      return null;
    }
  }
  return {
    dataUrl,
    width,
    height,
    timestamp: video.currentTime,
    focal
  };
}

export class HeroVideoController {
  constructor({ video, config, reducedMotion }) {
    this.video = video;
    this.config = config;
    this.videoCfg = config?.video || null;
    this.reducedMotion = reducedMotion;
    this.source = null;
    this.status = 'idle';
    this.autoplayRejected = false;
    this.frameReady = false;
    this.surfaceReady = false;
    this._presentationGeneration = 0;
    this._presentationTimer = 0;
    this._presentationCallback = 0;
    this.fallbackReason = '';
    this.userPaused = false;
    this.captured = null;
    this._boundVisibility = () => this.onVisibility();
    this._restoreSourceTime = null;
    this.playbackWanted = false;
    this._playPromise = null;
  }

  get active() {
    return this.status === 'playing' || this.status === 'paused' || this.status === 'ready';
  }

  async init() {
    if (!this.video || !this.videoCfg || this.config.mode !== 'video') {
      this.status = 'skipped';
      this.fallbackReason = 'image-mode';
      return this;
    }
    if (this.reducedMotion?.matches) {
      this.status = 'skipped';
      this.fallbackReason = 'prefers-reduced-motion';
      return this;
    }
    if (prefersDataSave()) {
      this.status = 'skipped';
      this.fallbackReason = 'save-data';
      return this;
    }

    this.applySource(selectVideoSource(this.videoCfg));
    const source = this.source;
    this.video.muted = this.videoCfg.muted !== false;
    this.video.defaultMuted = true;
    this.video.playsInline = this.videoCfg.playsinline !== false;
    this.video.loop = this.videoCfg.loop !== false;
    this.video.preload = 'auto';
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('webkit-playsinline', '');
    this.video.muted = true;
    if (this.videoCfg.autoplay === false) this.userPaused = true;

    document.addEventListener('visibilitychange', this._boundVisibility);

    try {
      await waitForVideoFrame(this.video);
      if (source !== this.source || this.status === 'destroyed') return this;
      this.frameReady = true;
      this.status = 'ready';
    } catch (error) {
      if (source !== this.source || this.status === 'destroyed') return this;
      this.status = 'error';
      this.fallbackReason = error instanceof Error ? error.message : String(error);
    }
    return this;
  }

  applySource(selected) {
    if (!selected?.url || !this.video) return;
    const absolute = new URL(selected.url, document.baseURI).href;
    if (this.source?.url === selected.url && this.video.currentSrc) return;
    const preserveTime = this.video.currentTime || 0;
    if (this._restoreSourceTime) this.video.removeEventListener('loadeddata', this._restoreSourceTime);
    this._restoreSourceTime = null;
    this.source = selected;
    this.frameReady = false;
    this.surfaceReady = false;
    this.cancelPresentation();
    // Native poster and the underlying picture show the same composition.
    if (selected.poster) this.video.poster = new URL(selected.poster, document.baseURI).href;
    this.video.src = absolute;
    this.video.load();
    if (preserveTime > 0.05) {
      const restore = () => {
        this._restoreSourceTime = null;
        try {
          this.video.currentTime = preserveTime;
        } catch {
          /* ignore */
        }
      };
      this._restoreSourceTime = restore;
      this.video.addEventListener('loadeddata', restore, {once:true});
    }
  }

  /** Avoid reloading on ordinary resize; only swap when desktop↔mobile breakpoint crosses. */
  syncSourceForLayout() {
    if (!this.videoCfg || ['skipped', 'error', 'destroyed'].includes(this.status)) return false;
    const next = selectVideoSource(this.videoCfg);
    if (!next?.url || next.url === this.source?.url) return false;
    this.applySource(next);
    waitForVideoFrame(this.video)
      .then(() => {
        if (next !== this.source || this.status === 'destroyed') return;
        this.frameReady = true;
        this.status = 'ready';
        this.autoplayRejected = false;
        this.setPlaybackWanted(this.playbackWanted);
        this.video.dispatchEvent(new Event('hero-frame-ready'));
      })
      .catch(() => {});
    return true;
  }

  cancelPresentation() {
    this._presentationGeneration++;
    if (this._presentationTimer) clearTimeout(this._presentationTimer);
    if (this._presentationCallback) this.video?.cancelVideoFrameCallback?.(this._presentationCallback);
    this._presentationTimer = 0;
    this._presentationCallback = 0;
  }

  /** Native video stays behind the poster until its first presented frame.
   * The bounded fallback handles browsers without rVFC / throttled callbacks.
   * A stale callback from an earlier responsive source cannot reveal it. */
  awaitPresentation() {
    const v = this.video;
    if (!v || this.surfaceReady || !this.frameReady || v.paused || v.readyState < 2) return;
    this.cancelPresentation();
    const generation = this._presentationGeneration;
    const ready = () => {
      if (generation !== this._presentationGeneration || this.surfaceReady ||
          !this.frameReady || v.readyState < 2 || v.error || v.paused) return;
      this.cancelPresentation();
      this.surfaceReady = true;
      v.dispatchEvent(new Event('hero-frame-ready'));
    };
    const afterPaint = () => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(ready));
      else ready();
    };
    if (typeof v.requestVideoFrameCallback === 'function') {
      try {
        this._presentationCallback = v.requestVideoFrameCallback(afterPaint);
        this._presentationTimer = setTimeout(afterPaint, 250);
        return;
      } catch { /* use paint fallback */ }
    }
    afterPaint();
  }

  setPlaybackWanted(wanted) {
    this.playbackWanted = Boolean(wanted);
    if (!this.video) return;
    if (!this.playbackWanted || this.userPaused || document.hidden || this.reducedMotion?.matches) {
      if (!this.video.paused) this.pause();
      if (!this.userPaused && this.status === 'paused') this.status = 'suspended';
      return;
    }
    if (this.frameReady && !this.autoplayRejected && this.video.paused) this.play();
  }

  play() {
    if (!this.video || this.userPaused || !this.playbackWanted || document.hidden || this.reducedMotion?.matches) return Promise.resolve(false);
    if (this._playPromise) return this._playPromise;
    const source = this.source;
    const current = () => this.source === source && this.status !== 'destroyed';
    // At most one pending play request; late resolution cannot restart hidden media.
    this._playPromise = Promise.resolve().then(() => current() && this.video.play()).then(() => {
      if (!current()) return false;
      if (!this.playbackWanted || this.userPaused || document.hidden || this.reducedMotion?.matches) {
        this.video.pause();
        return false;
      }
      this.status = 'playing';
      this.autoplayRejected = false;
      this.awaitPresentation();
      return true;
    }).catch(error => {
      if (current() && this.playbackWanted && !this.userPaused && !document.hidden) {
        this.autoplayRejected = true;
        this.status = 'ready';
        this.fallbackReason = error?.message || 'autoplay-rejected';
      }
      return false;
    }).finally(() => {
      this._playPromise = null;
      this.video.dispatchEvent(new Event('hero-frame-ready'));
    });
    return this._playPromise;
  }

  pause({ user = false } = {}) {
    if (!this.video) return;
    if (user) this.userPaused = true;
    this.video.pause();
    if (this.status === 'playing') this.status = 'paused';
  }

  resume({ user = false } = {}) {
    if (user) { this.userPaused = false; this.autoplayRejected = false; }
    return this.play();
  }

  toggleUserPlayback() {
    if (this.video?.paused || this.userPaused) {
      this.userPaused = false;
      this.autoplayRejected = false;
      this.playbackWanted = true;
      return this.play();
    }
    this.pause({ user: true });
    return Promise.resolve(false);
  }

  /** Fallback-only still capture — normal scroll path keeps the decoder live. */
  captureFallbackStill(viewSize = null) {
    if (!this.video) return null;
    this.captured = captureVideoFrame(this.video, {
      focal: this.config.focal || [50, 50],
      viewWidth: viewSize?.width || null,
      viewHeight: viewSize?.height || null
    });
    return this.captured;
  }

  suspendForHandoff() {
    // Legacy alias retained for tests / exceptional fallbacks.
    const still = this.captureFallbackStill();
    this.video?.pause();
    this.status = 'suspended';
    return still;
  }

  restoreFromHandoff() {
    if (!this.video) return;
    if (this.captured && Number.isFinite(this.captured.timestamp)) {
      try {
        const drift = Math.abs(this.video.currentTime - this.captured.timestamp);
        if (drift > 0.04) this.video.currentTime = this.captured.timestamp;
      } catch {
        /* ignore seek errors */
      }
    }
    this.status = 'paused';
    if (!this.userPaused) this.play();
  }

  onVisibility() {
    if (document.hidden && this.video && !this.video.paused) this.pause();
    // HeroController recalculates visible surfaces before resuming.
  }

  getDiagnostics() {
    const v = this.video;
    const quality = v?.getVideoPlaybackQuality?.();
    return {
      mode: this.config?.mode || 'image',
      sourceKey: this.source?.key || null,
      sourceUrl: this.source?.url || null,
      quality: this.source?.quality || null,
      resolution: v && v.videoWidth ? `${v.videoWidth}x${v.videoHeight}` : null,
      currentTime: v ? Number(v.currentTime.toFixed(3)) : null,
      duration: v && Number.isFinite(v.duration) ? Number(v.duration.toFixed(3)) : null,
      paused: v ? v.paused : null,
      readyState: v ? v.readyState : null,
      droppedFrames: quality?.droppedVideoFrames ?? null,
      totalFrames: quality?.totalVideoFrames ?? null,
      networkState: v ? v.networkState : null,
      autoplayRejected: this.autoplayRejected,
      frameReady: this.frameReady,
      surfaceReady: this.surfaceReady,
      status: this.status,
      userPaused: this.userPaused,
      capturedTimestamp: this.captured?.timestamp ?? null,
      fallbackReason: this.fallbackReason || null
    };
  }

  destroy() {
    this.cancelPresentation();
    document.removeEventListener('visibilitychange', this._boundVisibility);
    if (this.video) {
      if (this._restoreSourceTime) this.video.removeEventListener('loadeddata', this._restoreSourceTime);
      this._restoreSourceTime = null;
      try {
        this.video.pause();
        this.video.removeAttribute('src');
        this.video.load();
      } catch {
        /* ignore */
      }
    }
    this.status = 'destroyed';
  }
}
