/**
 * Landing-page adapter around the vendor Flip Tiles WebGL runtime.
 * Keeps package options intact; only overrides media, entrance, and touch.
 * Supports image textures and a shared live HTMLVideoElement / VideoTexture path.
 */
import { mountFlipTiles } from '../vendor/flip-tiles/src/flip-tiles.js';
import vendorOptions from '../vendor/flip-tiles/flip-tiles.options.js';
import { HERO_GRAYSCALE } from './hero-media-geometry.js';
import { HERO_MOTION } from './hero-motion-config.js';

function absoluteUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return new URL(path.replace(/^\//, ''), `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`).href;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      try {
        if (new URL(src, document.baseURI).origin !== document.location.origin) image.crossOrigin = 'anonymous';
      } catch {
        /* ignore */
      }
    }
    image.onload = async () => {
      try {
        await image.decode?.();
      } catch {
        /* decode optional */
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Could not load image: ${src}`));
    image.src = src;
  });
}

async function grayscaleBlobUrl(colorUrl) {
  const image = await loadImage(colorUrl);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, image.naturalWidth || image.width);
  canvas.height = Math.max(1, image.naturalHeight || image.height);
  const ctx = canvas.getContext('2d');
  ctx.filter = 'grayscale(1)';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    return canvas.toDataURL('image/png');
  }
  return URL.createObjectURL(blob);
}

function focal01(percentPair) {
  const raw = String(percentPair || '50% 50%').trim().split(/\s+/);
  const x = Number.parseFloat(raw[0]);
  const y = Number.parseFloat(raw[1] ?? raw[0]);
  return {
    x: Number.isFinite(x) ? Math.min(1, Math.max(0, x / 100)) : 0.5,
    y: Number.isFinite(y) ? Math.min(1, Math.max(0, y / 100)) : 0.5
  };
}

export class HeroFlipTilesAdapter {
  constructor({
    host,
    photo,
    colorUrl,
    monoUrl = null,
    focal = '50% 50%',
    reducedMotion,
    video = null,
    mediaMode = 'image',
    grayscale = 1,
    allowTiles = true
  }) {
    this.host = host;
    this.photo = photo;
    this.colorUrl = absoluteUrl(colorUrl);
    this.monoUrl = monoUrl ? absoluteUrl(monoUrl) : null;
    this.focal = focal01(focal);
    this.reducedMotion = reducedMotion;
    this.video = video && typeof video === 'object' && video.nodeName === 'VIDEO' ? video : null;
    this.mediaMode = mediaMode === 'video' && this.video ? 'video' : 'image';
    this.grayscale = Number.isFinite(Number(grayscale)) ? Math.min(1, Math.max(0, Number(grayscale))) : HERO_GRAYSCALE;
    this.colourEnd = HERO_MOTION.stages.colourEnd;
    this.allowTiles = allowTiles !== false;
    this.controller = null;
    this.status = 'idle';
    this.handoff = 'idle';
    this.interactionEnabled = false;
    this.monoObjectUrl = null;
    this._completing = false;
    this.fallbackReason = '';
    this.scrollProgress = 0;
    this.surfaceReady = false;
    this.surfaceFrame = 0;
    this.surfaceAttempts = 0;
    this.version = vendorOptions?.assetVersion || '0.1.0-prototype.2';
    this.videoTexture = false;
    this.coverageSnapshot = 0;
  }

  async init() {
    if (!this.host || this.reducedMotion?.matches || !this.allowTiles) {
      this.status = 'skipped';
      this.fallbackReason = this.reducedMotion?.matches
        ? 'prefers-reduced-motion'
        : !this.allowTiles
          ? 'tiles-disabled'
          : 'missing host';
      this.showPhotoFallback();
      return this;
    }

    this.host.hidden = false;
    this.host.style.opacity = '0';
    this.setInteractionEnabled(false);
    this.status = 'loading';
    try {
      let media;
      if (this.mediaMode === 'video' && this.video) {
        media = {
          ...vendorOptions.media,
          foreground: this.video,
          background: this.video,
          foregroundAlt: 'Monochrome live hero video',
          backgroundAlt: 'Colour live hero video',
          fit: 'cover',
          foregroundFocalX: this.focal.x,
          foregroundFocalY: this.focal.y,
          backgroundFocalX: this.focal.x,
          backgroundFocalY: this.focal.y,
          grayscale: this.grayscale
        };
        this.videoTexture = true;
      } else {
        const background = this.colorUrl;
        let foreground = this.monoUrl;
        if (!foreground) {
          foreground = await grayscaleBlobUrl(background);
          this.monoObjectUrl = foreground.startsWith('blob:') ? foreground : null;
        }
        media = {
          ...vendorOptions.media,
          foreground,
          background,
          foregroundAlt: 'Monochrome hero photograph',
          backgroundAlt: 'Colour hero photograph',
          fit: 'cover',
          foregroundFocalX: this.focal.x,
          foregroundFocalY: this.focal.y,
          backgroundFocalX: this.focal.x,
          backgroundFocalY: this.focal.y,
          grayscale: 0
        };
        this.videoTexture = false;
      }

      const options = {
        ...vendorOptions,
        entrance: false,
        backdropColor: 'transparent',
        touchMode: 'page',
        media
      };

      this.controller = mountFlipTiles(this.host, options);
      await this.controller.ready();
      this.controller.finishEntrance?.();
      this.status = 'running';
      this.onScrollProgress(this.scrollProgress);
    } catch (error) {
      this.status = 'error';
      this.fallbackReason = error instanceof Error ? error.message : String(error);
      this.destroyController();
      this.showPhotoFallback();
      console.warn('Flip Tiles unavailable; using static hero media.', error);
    }
    return this;
  }

  checkFirstFrame() {
    if (this.surfaceReady || this.surfaceFrame || this.status !== 'running' ||
        this.scrollProgress >= this.colourEnd || this.surfaceAttempts >= 120) return;
    this.surfaceFrame = requestAnimationFrame(() => {
      this.surfaceFrame = 0;
      if (this.status !== 'running' || this.scrollProgress >= this.colourEnd) return;
      const state = this.controller?.getState?.();
      const videoOk = !this.videoTexture || (this.video && this.video.readyState >= 2 && this.video.videoWidth > 0);
      this.surfaceReady = Boolean(
        videoOk &&
        state?.status === 'running' &&
        state.images?.ready &&
        state.frameCount > 0 &&
        state.modeDiagnostics?.drawCalls > 0 &&
        !state.modeDiagnostics?.contextLost
      );
      if (this.surfaceReady) {
        this.onScrollProgress(this.scrollProgress);
      } else {
        this.surfaceAttempts++;
        this.checkFirstFrame();
      }
    });
  }

  showPhotoFallback() {
    if (this.host) {
      this.host.hidden = true;
      this.host.style.opacity = '0';
      this.host.style.pointerEvents = 'none';
    }
    if (this.photo) {
      this.photo.style.opacity = '1';
      const colour = Math.min(1, Math.max(0, this.scrollProgress / 0.115));
      this.photo.style.filter = this.reducedMotion?.matches ? 'none' : `grayscale(${this.grayscale * (1 - colour)})`;
    }
  }

  setInteractionEnabled(enabled) {
    this.interactionEnabled = Boolean(enabled && this.controller && this.status === 'running');
    if (!this.host) return;
    this.host.style.pointerEvents = this.interactionEnabled ? 'auto' : 'none';
    this.host.inert = !this.interactionEnabled;
  }

  getState() {
    const state = this.controller?.getState?.() || null;
    this.coverageSnapshot = state?.coverage ?? this.coverageSnapshot;
    return {
      status: this.status,
      handoff: this.handoff,
      interactionEnabled: this.interactionEnabled,
      fallbackReason: this.fallbackReason,
      version: this.version,
      engine: state?.context || null,
      coverage: state?.coverage ?? 0,
      modeDiagnostics: state?.modeDiagnostics || null,
      imagesReady: state?.images?.ready ?? false,
      surfaceReady: this.surfaceReady,
      webglLost: state?.modeDiagnostics?.contextLost ?? false,
      error: state?.error || this.fallbackReason || null,
      mediaMode: this.mediaMode,
      videoTexture: this.videoTexture || Boolean(state?.videoTexture),
      tileCount: state?.modeDiagnostics?.tiles ?? null
    };
  }

  completeReveal() {
    if (!this.controller || this.status !== 'running' || this._completing) return;
    this._completing = true;
    const cols = 14;
    const rows = 10;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) / cols;
        const y = (j + 0.5) / rows;
        try {
          this.controller.revealAt(x, y);
        } catch {
          /* destroyed */
        }
      }
    }
    try {
      this.controller.centerReveal();
    } catch {
      /* ignore */
    }
  }

  /**
   * Scroll handoff: stop new hover deposits, finish remaining tiles, crossfade to colour layer.
   * Fast scroll does not wait for every tile animation — the colour layer underneath stays opaque.
   */
  onScrollProgress(p) {
    this.scrollProgress = p;
    if (this.status !== 'running' || !this.surfaceReady) {
      if (this.photo && this.status !== 'skipped') {
        const colour = Math.min(1, Math.max(0, p / this.colourEnd));
        this.photo.style.filter = `grayscale(${this.grayscale * (1 - colour)})`;
        this.photo.style.opacity = '1';
      }
      if (this.status === 'running') {
        if (p >= this.colourEnd) this.surfaceAttempts = 0;
        this.checkFirstFrame();
      }
      return;
    }

    if (p < 0.003) {
      this.handoff = 'interactive';
      this.setInteractionEnabled(true);
      this.host.hidden = false;
      this.host.style.opacity = '1';
      this.photo.style.opacity = '1';
      this.photo.style.filter = `grayscale(${this.grayscale})`;
      this._completing = false;
      return;
    }

    if (p < this.colourEnd) {
      this.handoff = 'completing';
      this.setInteractionEnabled(false);
      this.completeReveal();
      const t = Math.min(1, Math.max(0, (p - 0.003) / Math.max(0.001, this.colourEnd - 0.003)));
      this.photo.style.opacity = '1';
      this.photo.style.filter = 'none';
      this.host.style.opacity = String(1 - t);
      return;
    }

    this.handoff = 'suspended';
    this.setInteractionEnabled(false);
    this.host.style.opacity = '0';
    this.host.hidden = false;
    this.photo.style.opacity = '1';
    this.photo.style.filter = 'none';
  }

  destroyController() {
    if (this.surfaceFrame) cancelAnimationFrame(this.surfaceFrame);
    this.surfaceFrame = 0;
    this.surfaceReady = false;
    try {
      this.controller?.destroy?.();
    } catch {
      /* ignore */
    }
    this.controller = null;
  }

  destroy() {
    this.destroyController();
    if (this.monoObjectUrl) {
      URL.revokeObjectURL(this.monoObjectUrl);
      this.monoObjectUrl = null;
    }
  }
}
