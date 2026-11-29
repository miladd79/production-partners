import {
  flipTilesConfigurationDefaults,
  flipTilesRuntimeOptions,
} from "./configuration.js";

import { DigitalRenderer } from "./digital-renderer.js";

const mountedRoots = new WeakMap();
const imageCache = new Map();
// Keep at most four recent image pairs, including in-flight loads. Eviction only
// drops the cache reference; active consumers still own their images/promises.
const imageCacheLimit = 8;

export const flipTilesDefaults = Object.freeze(
  flipTilesRuntimeOptions(flipTilesConfigurationDefaults),
);

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeOptions(options) {
  return flipTilesRuntimeOptions(options);
}

function isVideoSource(source) {
  return Boolean(source && typeof source === "object" && source.nodeName === "VIDEO");
}

async function loadVideoElement(video) {
  if (!(video instanceof HTMLVideoElement)) throw new TypeError("Expected HTMLVideoElement");
  if (video.readyState >= 2 && video.videoWidth > 0) return video;
  await new Promise((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve(video);
    };
    const onError = () => {
      cleanup();
      reject(new Error("Flip Tiles could not load local video media."));
    };
    const cleanup = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadeddata", onReady);
    video.addEventListener("canplay", onReady);
    video.addEventListener("error", onError);
    if (video.readyState >= 2 && video.videoWidth > 0) onReady();
  });
  return video;
}

async function loadImage(source) {
  if (isVideoSource(source)) return loadVideoElement(source);
  const cacheable = typeof source === "string" && !source.startsWith("data:");
  if (cacheable && imageCache.has(source)) {
    const cached = imageCache.get(source);
    imageCache.delete(source);
    imageCache.set(source, cached);
    return cached;
  }
  const pending = new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = async () => {
      try {
        await image.decode?.();
      } catch {
        // The load event already proves the image is available to Canvas.
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Flip Tiles could not load local media: ${source}`));
    // Cross-origin custom images need CORS for upload to a WebGL texture.
    if (!source.startsWith("data:") && new URL(source, document.baseURI).origin !== new URL(document.baseURI).origin) image.crossOrigin = "anonymous";
    image.src = source;
  });
  if (cacheable) {
    imageCache.set(source, pending);
    while (imageCache.size > imageCacheLimit) imageCache.delete(imageCache.keys().next().value);
  }
  try {
    return await pending;
  } catch (error) {
    // An evicted pending request must not remove a newer load of the same URL.
    if (cacheable && imageCache.get(source) === pending) imageCache.delete(source);
    throw error;
  }
}

function imageGeometry(image, width, height, fit, focalX, focalY) {
  const imageWidth = Math.max(1, image.videoWidth || image.naturalWidth || image.width);
  const imageHeight = Math.max(1, image.videoHeight || image.naturalHeight || image.height);
  if (fit === "contain") {
    const scale = Math.min(width / imageWidth, height / imageHeight);
    const drawWidth = imageWidth * scale;
    const drawHeight = imageHeight * scale;
    return {
      dx: (width - drawWidth) * 0.5,
      dy: (height - drawHeight) * 0.5,
      dw: drawWidth,
      dh: drawHeight,
      sx: 0,
      sy: 0,
      sw: imageWidth,
      sh: imageHeight,
    };
  }

  const targetRatio = width / Math.max(1, height);
  const imageRatio = imageWidth / imageHeight;
  if (imageRatio > targetRatio) {
    const sourceWidth = imageHeight * targetRatio;
    return {
      dx: 0,
      dy: 0,
      dw: width,
      dh: height,
      sx: (imageWidth - sourceWidth) * clamp(focalX, 0, 1),
      sy: 0,
      sw: sourceWidth,
      sh: imageHeight,
    };
  }

  const sourceHeight = imageWidth / targetRatio;
  return {
    dx: 0,
    dy: 0,
    dw: width,
    dh: height,
    sx: 0,
    sy: (imageHeight - sourceHeight) * clamp(focalY, 0, 1),
    sw: imageWidth,
    sh: sourceHeight,
  };
}

function drawFittedImage(context, image, width, height, fit, focalX, focalY) {
  const geometry = imageGeometry(image, width, height, fit, focalX, focalY);
  context.drawImage(
    image,
    geometry.sx,
    geometry.sy,
    geometry.sw,
    geometry.sh,
    geometry.dx,
    geometry.dy,
    geometry.dw,
    geometry.dh,
  );
  return geometry;
}

export class NTFlipTiles {
  constructor(root, options = {}) {
    if (!(root instanceof HTMLElement)) throw new TypeError("NTFlipTiles requires an HTMLElement mount.");
    if (mountedRoots.has(root)) throw new Error("This Flip Tiles mount is already active.");
    this.root = root;
    this.options = normalizeOptions(options);
    this.originalMarkup = root.innerHTML;
    this.originalAttributes = Object.fromEntries(["class", "role", "aria-label", "aria-description", "tabindex", "style", "data-mode", "data-status"].map(key => [key, root.getAttribute(key)]));
    this.originalWidth = root.style.width;
    this.originalHeight = root.style.height;
    this.originalMinHeight = root.style.minHeight;
    this.originalMaxWidth = root.style.maxWidth;
    this.originalMaxHeight = root.style.maxHeight;
    this.canvas = this.context = this.renderer = null;
    this.width = this.height = this.pixelRatio = 1;
    this.images = { foreground: null, background: null };
    this.mediaRevision = this.rendererRevision = this.readyRevision = 0;
    this.mediaPromise = this.rendererPromise = this.readyPromise = Promise.resolve(this);
    this.error = null;
    this.animationFrame = this.frameCount = this.coverage = 0;
    this.lastFrameAt = this.startedAt = performance.now();
    this.status = "idle";
    this.lastInput = null;
    this.visible = true;
    this.entranceState = "pending";
    this.entranceProgress = 0;
    this.pointer = { active: false, currentX: 0, currentY: 0, strength: 1, targetX: 0, targetY: 0 };
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    for (const name of ["render", "onResize", "onPointerMove", "onPointerEnter", "onPointerLeave", "onPointerDown", "onPointerUp", "onKeyDown", "onMotionPreference", "onVisibility", "onLostPointerCapture"]) this[name] = this[name].bind(this);
  }

  mount() {
    mountedRoots.set(this.root, this);
    this.root.replaceChildren();
    this.root.classList.add("flip-tiles");
    this.root.dataset.mode = this.options.mode;
    this.applyDimensions();
    this.root.setAttribute("role", "application");
    this.root.tabIndex = 0;
    this.updateDescription();
    this.statusLabel = document.createElement("span");
    this.statusLabel.className = "flip-tiles__status";
    this.statusLabel.dataset.previewSr = "";
    this.statusLabel.setAttribute("role", "status");
    this.statusLabel.textContent = "LOADING LOCAL IMAGES";
    this.root.append(this.statusLabel);
    for (const [event, listener] of this.inputListeners()) this.root.addEventListener(event, listener);
    this.reducedMotion.addEventListener("change", this.onMotionPreference);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.resizeObserver = new ResizeObserver(this.onResize);
    this.resizeObserver.observe(this.root);
    if (typeof IntersectionObserver !== "undefined") {
      this.intersectionObserver = new IntersectionObserver(entries => {
        this.visible = entries[0].isIntersecting;
        this.onVisibility();
      });
      this.intersectionObserver.observe(this.root);
    }
    this.onResize();
    this.prepare({ media: true, renderer: true });
    return this;
  }

  inputListeners() {
    return [["pointermove", this.onPointerMove], ["pointerenter", this.onPointerEnter], ["pointerleave", this.onPointerLeave], ["pointerdown", this.onPointerDown], ["pointerup", this.onPointerUp], ["pointercancel", this.onPointerUp], ["lostpointercapture", this.onLostPointerCapture], ["keydown", this.onKeyDown]];
  }

  updateDescription() {
    const { foregroundAlt, backgroundAlt } = this.options.media;
    const action = "Flip image tiles";
    const currentName = this.root.getAttribute("aria-label");
    if (!this.root.getAttribute("aria-labelledby") && (!currentName || currentName === this.generatedName)) {
      this.generatedName = this.options.strings.name;
      this.root.setAttribute("aria-label", this.generatedName);
    }
    const currentDescription = this.root.getAttribute("aria-description");
    if (!currentDescription || currentDescription === this.generatedDescription) {
      this.generatedDescription = `${action}. ${foregroundAlt}. Reveals: ${backgroundAlt}. Move or drag the pointer, or use arrow keys. Enter acts at the center. C resets the surface.`;
      this.root.setAttribute("aria-description", this.generatedDescription);
    }
  }

  async loadMedia() {
    const revision = ++this.mediaRevision;
    const foregroundSource = this.options.media.foreground;
    const backgroundSource = this.options.media.background;
    // Shared live video element for both faces — one decoder, synchronized frames.
    if (isVideoSource(foregroundSource) && foregroundSource === backgroundSource) {
      const video = await loadVideoElement(foregroundSource);
      if (this.status !== "destroyed" && revision === this.mediaRevision) this.images = { foreground: video, background: video };
      return;
    }
    const [foreground, background] = await Promise.all([loadImage(foregroundSource), loadImage(backgroundSource)]);
    if (this.status !== "destroyed" && revision === this.mediaRevision) this.images = { foreground, background };
  }

  async initializeRenderer() {
    this.disposeRenderer();
    this.lastInput = null;
    this.coverage = 0;
    this.pointer.active = false;
    this.pointer.strength = 0;
    try { this.renderer = new DigitalRenderer(this); }
    catch (error) { throw new Error("Flip Tiles needs WebGL. Try a browser with WebGL enabled.", { cause: error }); }
    this.canvas = this.renderer.canvas;
    this.canvas.className = "flip-tiles__canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.root.prepend(this.canvas);
    this.resizeRenderer();
  }

  disposeRenderer() {
    this.renderer?.destroy();
    this.renderer = null;
    this.canvas?.remove();
    if (this.canvas) { this.canvas.width = 1; this.canvas.height = 1; }
    this.canvas = this.context = null;
  }

  prepare({ media = false, renderer = false } = {}) {
    const revision = ++this.readyRevision;
    this.status = this.root.dataset.status = "loading";
    this.error = null;
    const loadingVideo = isVideoSource(this.options.media.foreground) || isVideoSource(this.options.media.background);
    this.statusLabel.textContent = loadingVideo ? "LOADING LOCAL VIDEO" : "LOADING LOCAL IMAGES";
    if (media) this.mediaPromise = this.loadMedia();
    if (renderer) this.rendererPromise = this.initializeRenderer();
    this.readyPromise = Promise.all([this.mediaPromise, this.rendererPromise]).then(() => {
      if (this.status === "destroyed" || revision !== this.readyRevision) return this;
      if (this.renderer?.lost) throw new Error("WebGL context is unavailable. Waiting for recovery.");
      this.renderer?.setMedia();
      this.status = this.root.dataset.status = "running";
      if (this.entranceState === "pending") this.startEntrance();
      this.wake();
      this.root.dispatchEvent(new CustomEvent("ntfliptiles:ready", { detail: this.getState() }));
      return this;
    }).catch(error => {
      if (this.status === "destroyed" || revision !== this.readyRevision) return this;
      this.error = error instanceof Error ? error.message : String(error);
      this.status = this.root.dataset.status = "error";
      this.statusLabel.textContent = this.renderer?.lost ? this.error : this.options.mode === "pixel" && !this.renderer ? "Flip Tiles needs WebGL. Try a browser with WebGL enabled." : "Media could not load. Check the selected image or video sources.";
      throw error;
    });
    // Public ready() still rejects; updates made through event handlers must not leak unhandled rejections.
    this.readyPromise.catch(() => {});
    return this;
  }

  startEntrance() {
    if (this.status === "destroyed") return this;
    this.finishEntrance();
    if (!this.options.entrance || this.reducedMotion.matches) return this;
    this.entranceProgress = 0;
    this.entranceState = this.status !== "running" || !this.visible || document.hidden ? "pending" : "entering";
    if (this.renderer) this.renderer.dirty = true;
    this.wake();
    return this;
  }

  finishEntrance() {
    this.entranceProgress = 1;
    this.entranceState = "settled";
    if (this.renderer) {
      this.renderer.dirty = true;
      if (this.renderer.material) this.renderer.material.uniforms.arrival.value = 1;
    }
  }

  async ready() {
    let pending;
    do { pending = this.readyPromise; await pending; } while (pending !== this.readyPromise);
    return this;
  }

  createMediaSurface(image, layer) {
    const canvas = document.createElement("canvas");
    const ratio = Math.min(this.pixelRatio, 2048 / Math.max(this.width, this.height));
    canvas.width = Math.max(1, Math.round(this.width * ratio));
    canvas.height = Math.max(1, Math.round(this.height * ratio));
    const context = canvas.getContext("2d");
    drawFittedImage(context, image, canvas.width, canvas.height, this.options.media.fit, this.options.media[`${layer}FocalX`], this.options.media[`${layer}FocalY`]);
    return canvas;
  }

  localPoint(event) {
    const rect = this.root.getBoundingClientRect();
    // CSS transforms in the storefront scale the iframe's surface independently of its layout.
    return { x: clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1) * this.width, y: clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1) * this.height };
  }

  inputAt(x, y, immediate = false) {
    this.finishEntrance();
    const now = performance.now();
    this.pointer.active = true;
    this.pointer.targetX = x;
    this.pointer.targetY = y;
    this.pointer.currentX = x; this.pointer.currentY = y; this.pointer.strength = 1;
    if (this.status === "running" && this.renderer) {
      const previous = this.lastInput || { x, y, time: now };
      this.renderer.deposit(previous.x, previous.y, x, y, now, Math.max(8, now - previous.time));
    }
    this.lastInput = { x, y, time: now };
    this.wake();
  }

  onPointerMove(event) {
    if (event.isPrimary === false || (this.capturedPointer != null && event.pointerId !== this.capturedPointer) || (event.pointerType === "touch" && (this.options.touchMode === "page" || event.pointerId !== this.capturedPointer))) return;
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      const point = this.localPoint(sample);
      this.inputAt(point.x, point.y);
    }
    this.root.dispatchEvent(new CustomEvent("ntfliptiles:pointer", { detail: { x: this.pointer.targetX / this.width, y: this.pointer.targetY / this.height } }));
  }

  onPointerEnter(event) {
    if (event.pointerType === "touch" || event.isPrimary === false || (this.capturedPointer != null && event.pointerId !== this.capturedPointer)) return;
    this.lastInput = null;
    const point = this.localPoint(event);
    this.inputAt(point.x, point.y);
  }

  onPointerLeave() {
    if (this.capturedPointer != null) return;
    this.pointer.active = false;
    this.pointer.strength = 0;
    this.lastInput = null;
    this.wake();
  }

  onPointerDown(event) {
    if (event.isPrimary === false) { this.endPointer(); return; }
    if (this.capturedPointer != null && event.pointerId !== this.capturedPointer) return;
    if (event.button !== 0 || (event.pointerType === "touch" && this.options.touchMode === "page")) return;
    this.capturedPointer = event.pointerId;
    this.onPointerMove(event);
    this.root.setPointerCapture?.(event.pointerId);
    this.capturedPointer = event.pointerId;
    this.root.focus({ preventScroll: true });
    event.preventDefault();
  }

  onPointerUp(event) {
    if (event.pointerId !== this.capturedPointer) return;
    this.capturedPointer = null;
    if (this.root.hasPointerCapture?.(event.pointerId)) this.root.releasePointerCapture(event.pointerId);
    this.capturedPointer = null;
    if (event.pointerType !== "mouse") this.onPointerLeave();
  }

  onLostPointerCapture(event) {
    if (event.pointerId === this.capturedPointer) this.endPointer();
  }

  endPointer() {
    const captured = this.capturedPointer;
    this.capturedPointer = null;
    if (captured != null && this.root.hasPointerCapture?.(captured)) this.root.releasePointerCapture(captured);
    this.onPointerLeave();
  }

  onKeyDown(event) {
    const steps = { ArrowLeft: [-.06, 0], ArrowRight: [.06, 0], ArrowUp: [0, -.06], ArrowDown: [0, .06] };
    if (steps[event.key]) {
      const [x, y] = steps[event.key];
      this.inputAt(clamp(this.pointer.targetX + x * this.width, 0, this.width), clamp(this.pointer.targetY + y * this.height, 0, this.height));
    } else if (event.key === "Enter" || event.key === " ") this.centerReveal();
    else if (event.key.toLowerCase() === "c") this.reset();
    else return;
    event.preventDefault();
  }

  onMotionPreference() { if (this.reducedMotion.matches) this.finishEntrance(); this.startedAt = performance.now(); this.renderer?.motionChanged?.(); this.wake(); }
  onVisibility() {
    if (!this.visible || document.hidden) { if (this.entranceState === "entering") this.finishEntrance(); cancelAnimationFrame(this.animationFrame); this.animationFrame = 0; }
    else { if (this.entranceState === "pending" && this.status === "running") this.startEntrance(); this.wake(); }
  }
  wake() {
    if (this.status !== "destroyed" && this.visible && !document.hidden && !this.animationFrame) {
      this.lastFrameAt = performance.now();
      this.animationFrame = requestAnimationFrame(this.render);
    }
  }

  onResize() {
    if (this.status === "destroyed") return;
    const oldWidth = this.width, oldHeight = this.height;
    const width = Math.max(1, this.root.clientWidth || this.root.getBoundingClientRect().width);
    const height = Math.max(1, this.root.clientHeight || this.root.getBoundingClientRect().height);
    const ratio = Math.min(this.options.dprCap, Math.max(1, window.devicePixelRatio || 1));
    if (width === this.width && height === this.height && ratio === this.pixelRatio) return;
    for (const axis of ["current", "target"]) {
      this.pointer[`${axis}X`] = (oldWidth > 1 ? this.pointer[`${axis}X`] / oldWidth : .68) * width;
      this.pointer[`${axis}Y`] = (oldHeight > 1 ? this.pointer[`${axis}Y`] / oldHeight : .43) * height;
    }
    this.width = width; this.height = height; this.pixelRatio = ratio;
    this.lastInput = null;
    this.resizeRenderer();
    this.wake();
  }

  resizeRenderer() {
    if (!this.canvas) return;
    if (this.options.mode !== "pixel") {
      this.canvas.width = Math.max(1, Math.round(this.width * this.pixelRatio));
      this.canvas.height = Math.max(1, Math.round(this.height * this.pixelRatio));
      this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    }
    this.renderer?.resize();
  }

  render(now) {
    this.animationFrame = 0;
    if (this.status !== "running" || !this.visible || document.hidden) return;
    const delta = clamp(now - this.lastFrameAt, 0, 50);
    this.lastFrameAt = now;
    const active = this.renderer.render(now, delta);
    this.coverage = this.renderer.coverage;
    this.frameCount += 1;
    if (active) this.animationFrame = requestAnimationFrame(this.render);
  }

  revealAt(x = .5, y = .5, { immediate = false } = {}) {
    if (this.status === "destroyed") throw new Error("Cannot move a destroyed Flip Tiles.");
    this.inputAt(clamp(finiteNumber(x, .5), 0, 1) * this.width, clamp(finiteNumber(y, .5), 0, 1) * this.height, immediate);
    return this;
  }
  centerReveal() { return this.revealAt(.5, .5, { immediate: true }); }
  reset() {
    if (this.status === "destroyed") return this;
    this.finishEntrance();
    this.coverage = 0;
    this.lastInput = null;
    this.renderer?.clear();
    this.pointer.active = false; this.pointer.strength = 0;
    this.wake();
    this.root.dispatchEvent(new CustomEvent("ntfliptiles:clear", { detail: this.getState() }));
    return this;
  }

  applyDimensions() {
    this.root.style.background = this.options.backdropColor;
    this.root.style.touchAction = this.options.touchMode === "page" ? "pan-y pinch-zoom" : "none";
    this.root.style.borderRadius = `${this.options.cornerRadius}px`;
    this.root.style.minHeight = this.options.sizeMode === "fit" || this.options.frameHeight == null ? this.originalMinHeight : "0";
    this.root.style.width = this.options.sizeMode === "fit" || this.options.frameWidth == null ? this.originalWidth : `${this.options.frameWidth}px`;
    this.root.style.maxWidth = this.options.sizeMode === "fit" || this.options.frameWidth == null ? this.originalMaxWidth : "100%";
    this.root.style.height = this.options.sizeMode === "fit" || this.options.frameHeight == null ? this.originalHeight : `${this.options.frameHeight}px`;
    this.root.style.maxHeight = this.options.sizeMode === "fit" || this.options.frameHeight == null ? this.originalMaxHeight : "100%";
  }

  update(nextOptions = {}) {
    if (this.status === "destroyed") throw new Error("Cannot update a destroyed Flip Tiles.");
    const previous = this.options;
    const media = nextOptions.media ? { ...previous.media, ...nextOptions.media } : previous.media;
    // Legacy partial updates must not be shadowed by a normalized customer value.
    const legacyReach = !Object.hasOwn(nextOptions, "flipReach") && ["revealSize", "flipRadius", "responsiveSize"].some(key => Object.hasOwn(nextOptions, key));
    const legacyDepth = !Object.hasOwn(nextOptions, "depthStyle") && Object.hasOwn(nextOptions, "flipPerspective");
    const legacySize = !Object.hasOwn(nextOptions, "sizeMode") && ["frameWidth", "frameHeight"].some(key => Object.hasOwn(nextOptions, key));
    const merged = { ...previous, ...nextOptions, media };
    this.options = normalizeOptions({ ...merged, ...(legacyReach ? { flipReach: null } : {}), ...(legacyDepth ? { depthStyle: null } : {}), ...(legacySize ? { sizeMode: merged.frameWidth != null || merged.frameHeight != null ? "custom" : "fit" } : {}) });
    if (!this.options.entrance) this.finishEntrance();
    if (previous.touchMode !== this.options.touchMode) this.endPointer();
    this.root.dataset.mode = this.options.mode;
    this.applyDimensions();
    this.updateDescription();
    const mediaChanged = previous.media.foreground !== this.options.media.foreground || previous.media.background !== this.options.media.background;
    const cropChanged = ["fit", "foregroundFocalX", "foregroundFocalY", "backgroundFocalX", "backgroundFocalY", "grayscale"].some(key => previous.media[key] !== this.options.media[key]);
    this.renderer?.update(previous);
    if (mediaChanged || cropChanged) this.prepare({ media: mediaChanged });
    else if (this.renderer?.hasVideoTexture) this.renderer.setMedia(false);
    this.onResize();
    this.wake();
    this.root.dispatchEvent(new CustomEvent("ntfliptiles:update", { detail: this.getState() }));
    return this;
  }

  getState() {
    const imageState = layer => {
      const media = this.images[layer];
      if (!media) return null;
      const natural = media instanceof HTMLVideoElement
        ? [media.videoWidth, media.videoHeight]
        : [media.naturalWidth, media.naturalHeight];
      return { natural, source: media instanceof HTMLVideoElement ? "video-element" : this.options.media[layer], video: media instanceof HTMLVideoElement };
    };
    return {
      canvas: this.canvas ? { buffer: [this.canvas.width, this.canvas.height], css: [this.width, this.height] } : null,
      context: this.options.mode === "pixel" ? "webgl2" : "2d",
      coverage: this.renderer?.coverage ?? this.coverage,
      frameCount: this.frameCount,
      entranceProgress: this.entranceProgress,
      entranceState: this.entranceState,
      images: { background: imageState("background"), foreground: imageState("foreground"), ready: Boolean(this.images.foreground && this.images.background) },
      mode: this.options.mode,
      modeDiagnostics: this.renderer?.getState() ?? null,
      mounted: this.status !== "destroyed",
      options: structuredClone({
        ...this.options,
        media: {
          ...this.options.media,
          foreground: isVideoSource(this.options.media.foreground) ? "video-element" : this.options.media.foreground,
          background: isVideoSource(this.options.media.background) ? "video-element" : this.options.media.background,
        },
      }),
      pointer: { active: this.pointer.active, rendered: [this.pointer.currentX / this.width, this.pointer.currentY / this.height], strength: this.pointer.strength, target: [this.pointer.targetX / this.width, this.pointer.targetY / this.height] },
      reducedMotion: this.reducedMotion.matches,
      status: this.status,
      error: this.error,
      videoTexture: Boolean(this.renderer?.hasVideoTexture),
    };
  }

  destroy() {
    if (this.status === "destroyed") return;
    this.finishEntrance();
    this.status = "destroyed";
    this.mediaRevision += 1; this.rendererRevision += 1; this.readyRevision += 1;
    cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.reducedMotion.removeEventListener("change", this.onMotionPreference);
    document.removeEventListener("visibilitychange", this.onVisibility);
    for (const [event, listener] of this.inputListeners()) this.root.removeEventListener(event, listener);
    if (this.capturedPointer != null && this.root.hasPointerCapture?.(this.capturedPointer)) this.root.releasePointerCapture(this.capturedPointer);
    this.disposeRenderer();
    this.images = { foreground: null, background: null };
    this.root.innerHTML = this.originalMarkup;
    for (const [key, value] of Object.entries(this.originalAttributes)) {
      if (value === null) this.root.removeAttribute(key); else this.root.setAttribute(key, value);
    }
    mountedRoots.delete(this.root);
  }

  effectiveRevealSize() {
    if (!this.options.responsiveSize) return this.options.revealSize;
    const scale = clamp(Math.min(this.width, this.height) / 620, 0.58, 1.18);
    return this.options.revealSize * scale;
  }

}

export function mountFlipTiles(root, options) {
  return new NTFlipTiles(root, options).mount();
}
