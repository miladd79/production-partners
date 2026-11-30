/**
 * Continuous live video on four CSS 3D card fronts.
 * One HTMLVideoElement → one cover-cropped master frame → four synchronized UV slices.
 * Capture/stills remain fallback-only.
 */
import {
  coverSourceRect,
  focalFromPair,
  mediaNaturalSize,
  panelSourceRect
} from './hero-media-geometry.js';

export function panelBackingSize(width, height, axis, resolutionScale = 1) {
  const scale = Math.min(1, 1920 / Math.max(width, height)) * resolutionScale;
  const rows = axis === 'rows';
  return {
    width: rows ? Math.max(1, Math.round(width * scale)) : Math.max(4, Math.round(width * scale / 4) * 4),
    height: rows ? Math.max(4, Math.round(height * scale / 4) * 4) : Math.max(1, Math.round(height * scale))
  };
}

export class HeroLivePanels {
  constructor({
    video,
    cards,
    stage,
    focal = [50, 50],
    enabled = true
  }) {
    this.video = video;
    this.cards = (cards || []).slice(0, 4);
    this.stage = stage;
    this.focal = focalFromPair(focal);
    this.enabled = Boolean(enabled && video);
    this.canvases = [];
    this.fallbackImages = [];
    this.master = null;
    this.masterCtx = null;
    this.running = false;
    this._rvfc = 0;
    this._raf = 0;
    this._lastFrameTime = -1;
    this.paintedFaces = 0;
    this.slices = [];
    this.drawCount = 0;
    this.masterDrawCount = 0;
    this.panelDrawCount = 0;
    this.resizeCount = 0;
    this.resolutionScale = 1;
    this.contexts = [];
    this.faceMask = 0;
    this.allocatedFaces = 0;
    this.revealedFaces = 0;
    this.visibleFaces = 0;
    this.angles = [0, 0, 0, 0];
    this.stageSize = { width: 1, height: 1 };
    this.axis = 'columns';
    this.mode = 'idle';
    this.suspendReason = 'init';
    this.onFrame = null;
  }

  mount() {
    if (!this.enabled) return this;
    this.master = document.createElement('canvas');
    this.master.width = 2;
    this.master.height = 2;
    this.masterCtx = this.master.getContext('2d', { alpha: false, colorSpace: 'srgb' });
    this.canvases = [];
    this.fallbackImages = [];

    this.cards.forEach((card, index) => {
      const front = card.querySelector('.card-front');
      if (!front) return;
      const img = front.querySelector('[data-hero-panel-src]');
      if (img) {
        img.hidden = false;
        img.setAttribute('data-live-fallback', '1');
        this.fallbackImages[index] = img;
      }
      let canvas = front.querySelector('canvas[data-hero-panel-live]');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.className = 'card-front-live';
        canvas.setAttribute('data-hero-panel-live', String(index));
        canvas.setAttribute('aria-hidden', 'true');
        front.prepend(canvas);
      }
      // Keep the fallback visible until the first successful synchronized draw.
      canvas.hidden = true;
      this.canvases[index] = canvas;
      this.contexts[index] = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
    });
    this.mode = 'mounted';
    return this;
  }

  setStageSize(width, height, axis = 'columns') {
    width = Math.max(1, Math.round(width || 1));
    height = Math.max(1, Math.round(height || 1));
    const axisChanged = axis !== this.axis;
    if (!axisChanged && width === this.stageSize.width && height === this.stageSize.height) return false;
    // Never show a stale column slice in a row after a responsive change.
    if (axisChanged) this.invalidateFrame();
    this._lastFrameTime = -1;
    this.slices = [];
    this.axis = axis;
    this.stageSize = {width, height};
    return true;
  }

  invalidateFrame() {
    this._lastFrameTime = -1;
    this.paintedFaces = 0;
    this.showFallbackStills();
  }

  setResolutionScale(scale) {
    if (!Number.isFinite(scale) || scale <= 0 || scale > 1) return false;
    if (scale === this.resolutionScale) return true;
    if (this.running || this.faceMask) return false;
    this.resolutionScale = scale;
    this.slices = [];
    // The next visible paint must be fresh, even at the same media timestamp.
    // Hidden stores are left allocated until then.
    this._lastFrameTime = -1;
    this.paintedFaces = 0;
    return true;
  }

  setFaceState({ angles = [], visibleCount = 0 } = {}) {
    this.angles = angles;
    this.visibleFaces = visibleCount;
    let mask = 0;
    for (let i = 0; visibleCount && i < Math.min(4, angles.length); i++) {
      if (this.frontFaceVisible(angles[i])) mask |= 1 << i;
    }
    const changed = mask !== this.faceMask;
    this.faceMask = mask;
    return changed;
  }

  /** Front face still facing camera (rotation under ~90°). */
  frontFaceVisible(angle) {
    const a = ((Number(angle) % 360) + 360) % 360;
    return a < 90 || a > 270;
  }

  countVisibleFrontFaces() {
    return this.angles.reduce((n, _, i) => n + ((this.faceMask & (1 << i)) ? 1 : 0), 0);
  }

  ensureMasterSize() {
    if (this.slices.length) return;
    // Allocate at most one stage-sized backing store (no DPR multiplier).
    // Panel backing sizes are stable during split, rotation and morph.
    const {width, height} = this.stageSize;
    this.coverSize = panelBackingSize(width, height, this.axis);
    const { width: w, height: h } = this.resolutionScale === 1
      ? this.coverSize : panelBackingSize(width, height, this.axis, this.resolutionScale);
    if (this.master.width !== w || this.master.height !== h) {
      if (this.master.width !== w) this.master.width = w;
      if (this.master.height !== h) this.master.height = h;
      this.resizeCount++;
    }
    // The video fills the opaque backing. Replace its contents rather than
    // blending over the previous published frame. Resizing resets this state.
    this.masterCtx.globalCompositeOperation = 'copy';
    this.slices = this.canvases.map((_, i) => panelSourceRect(w, h, i, 4, this.axis));
    this.allocatedFaces = 0;
    this.sourceCrop = null;
    this.backingWidth = w;
    this.backingHeight = h;
  }

  seedFrame() {
    // During playback the rVFC timestamp identifies the composed frame more
    // accurately than the moving currentTime clock. Reuse it on a face flip.
    if (this.running && this._lastFrameTime >= 0 && !this.video.seeking) {
      return this.paintAt(this._lastFrameTime);
    }
    return this.paintAt(this.video?.currentTime);
  }

  paintFrame({ force = false, mediaTime = this.video?.currentTime } = {}) {
    return this.paintAt(mediaTime, force);
  }

  paintAt(mediaTime, force = false) {
    if (!this.enabled || !this.video || !this.masterCtx || !this.faceMask) return false;
    const { readyState, videoWidth, videoHeight } = this.video;
    if (readyState < 2 || !videoWidth) return false;
    const cropChanged = this.sourceCropWidth !== videoWidth || this.sourceCropHeight !== videoHeight;
    const fresh = force || cropChanged || mediaTime !== this._lastFrameTime;
    const pending = fresh ? this.faceMask : this.faceMask & ~this.paintedFaces;
    if (!pending) return false;
    try {
      this.ensureMasterSize();
      if (fresh) {
        if (!this.sourceCrop || cropChanged) {
          this.sourceCropWidth = videoWidth;
          this.sourceCropHeight = videoHeight;
          this.sourceCrop = coverSourceRect(videoWidth, videoHeight,
            this.coverSize.width, this.coverSize.height, this.focal.x, this.focal.y);
        }
        const { sx, sy, sw, sh } = this.sourceCrop;
        this.masterCtx.drawImage(this.video, sx, sy, sw, sh, 0, 0, this.backingWidth, this.backingHeight);
        this.masterDrawCount++;
        this.paintedFaces = 0;
      }
      for (let i = 0; i < this.canvases.length; i++) {
        const bit = 1 << i;
        if (!(pending & bit)) continue;
        const canvas = this.canvases[i], ctx = this.contexts[i];
        if (!canvas || !ctx) return false;
        const src = this.slices[i];
        if (!(this.allocatedFaces & bit)) {
          if (canvas.width !== src.sw || canvas.height !== src.sh) {
            if (canvas.width !== src.sw) canvas.width = src.sw;
            if (canvas.height !== src.sh) canvas.height = src.sh;
            this.resizeCount++;
          }
          ctx.globalCompositeOperation = 'copy';
          this.allocatedFaces |= bit;
        }
        ctx.drawImage(this.master, src.sx, src.sy, src.sw, src.sh, 0, 0, src.sw, src.sh);
        this.panelDrawCount++;
      }
      // Reveal each surface only after a successful draw; never expose a blank canvas.
      const reveal = pending & ~this.revealedFaces;
      if (reveal) {
        for (let i = 0; i < this.canvases.length; i++) {
          if (!(reveal & (1 << i))) continue;
          if (this.fallbackImages[i]) this.fallbackImages[i].hidden = true;
          this.canvases[i].hidden = false;
        }
        this.revealedFaces |= reveal;
      }
      this.paintedFaces |= pending;
      this._lastFrameTime = mediaTime;
      this.drawCount++;
      return true;
    } catch { return false; }
  }

  start() {
    if (!this.enabled || this.running) return;
    this.running = true;
    this.suspendReason = '';
    this.mode = 'live';
    const onFrame = (_, metadata) => {
      // A callback from a cancelled playback run must not touch the new run.
      if (this.onFrame !== onFrame) return;
      this._rvfc = this._raf = 0;
      if (this.video.paused || document.hidden) { this.stop('paused'); return; }
      this.paintAt(metadata?.mediaTime ?? this.video.currentTime);
      this.scheduleFrame();
    };
    this.onFrame = onFrame;
    // No extra synchronous paint: the controller has already seeded the front faces.
    this.scheduleFrame();
  }

  scheduleFrame() {
    if (typeof this.video.requestVideoFrameCallback === 'function') this._rvfc = this.video.requestVideoFrameCallback(this.onFrame);
    else this._raf = requestAnimationFrame(this.onFrame);
  }

  stop(reason = 'stopped') {
    this.running = false;
    this.onFrame = null;
    this.mode = 'suspended';
    this.suspendReason = reason;
    if (this._rvfc && this.video?.cancelVideoFrameCallback) {
      try {
        this.video.cancelVideoFrameCallback(this._rvfc);
      } catch {
        /* ignore */
      }
    }
    this._rvfc = 0;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  showFallbackStills(dataUrl) {
    this.stop('fallback-still');
    this.revealedFaces = 0;
    this.canvases.forEach((canvas) => {
      if (canvas) canvas.hidden = true;
    });
    this.fallbackImages.forEach((img) => {
      if (!img) return;
      img.hidden = false;
      if (dataUrl) { img.parentElement?.querySelector('source')?.remove(); img.src = dataUrl; }
    });
  }

  getDiagnostics() {
    const size = mediaNaturalSize(this.video);
    return {
      enabled: this.enabled,
      mode: this.mode,
      running: this.running,
      suspendReason: this.suspendReason || null,
      visibleFrontFaces: this.countVisibleFrontFaces(),
      angles: this.angles.slice(),
      activeCanvases: this.canvases.filter(Boolean).length,
      activeVideoElements: this.video ? 1 : 0,
      lastFrameTime: this._lastFrameTime,
      drawCount: this.drawCount,
      masterDrawCount: this.masterDrawCount,
      panelDrawCount: this.panelDrawCount,
      resizeCount: this.resizeCount,
      backingSize: this.master ? {width: this.master.width, height: this.master.height} : null,
      stageSize: { ...this.stageSize },
      mediaSize: size,
      axis: this.axis,
      panelUVs: [0, 1, 2, 3].map((i) => panelSourceRect(this.stageSize.width, this.stageSize.height, i, 4, this.axis))
    };
  }

  destroy() {
    this.stop('destroyed');
    this.canvases.forEach((canvas) => canvas?.remove());
    this.canvases = [];
    this.contexts = [];
    this.master = null;
    this.masterCtx = null;
  }
}
