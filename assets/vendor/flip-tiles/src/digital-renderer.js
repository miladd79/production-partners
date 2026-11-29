import * as THREE from "./vendor/three.module.min.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const random = i => { let n = Math.imul(i + 17, 73856093); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };

// One instanced box, one material and two cropped textures for the entire grid.
// Front and reverse UVs are computed before rotation, so either X or Y flips
// settle into the same continuous, correctly oriented background photograph.
const vertexShader = `
attribute vec2 tileCenter;
attribute vec2 tileUv;
attribute vec2 tileScale;
attribute float tileAngle;
attribute float tileAxis;
attribute float tileVariation;
uniform vec2 tileSize;
uniform float depth;
uniform float variation;
uniform float arrival;
varying vec2 imageUv;
varying vec2 cellIndex;
varying float face;
varying float shade;
varying float settled;
void main() {
  // A finite diagonal fold assembles the foreground without revealing the back.
  float delay = (tileUv.x + 1. - tileUv.y) * .2;
  float unfold = smoothstep(0., .6, clamp(arrival - delay, 0., 1.));
  float angle = tileAngle + (1. - unfold) * 1.48;
  vec2 faceSize = tileSize + vec2(abs(sin(angle)) < .00001 ? 2. : .65 * (1. - abs(sin(angle))));
  vec3 p = position * vec3(faceSize, depth);
  vec3 n = normal;
  face = normal.z;
  settled = abs(sin(angle)) < .00001 ? 1. : 0.;
  vec2 localUv = p.xy / tileSize + .5;
  if (face < -.5) {
    if (tileAxis < .5) localUv.y = 1. - localUv.y;
    else localUv.x = 1. - localUv.x;
  }
  imageUv = tileUv + localUv * tileScale;
  cellIndex = floor(tileUv / tileScale + .5);
  float c = cos(angle), s = sin(angle);
  if (tileAxis < .5) {
    p.yz = mat2(c, s, -s, c) * p.yz;
    n.yz = mat2(c, s, -s, c) * n.yz;
  } else {
    p.xz = mat2(c, -s, s, c) * p.xz;
    n.xz = mat2(c, -s, s, c) * n.xz;
  }
  float tilt = sin(angle) * (tileVariation - .5) * variation * .16;
  p.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p.xy;
  p.xy += tileCenter;
  p.z -= depth * .5;
  shade = 1. - abs(s) * (.14 + .22 * (1. - abs(dot(n, normalize(vec3(-.4, .7, 1.))))));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const fragmentShader = `
uniform sampler2D foreground;
uniform sampler2D background;
uniform float grayscale;
uniform vec2 resolution;
uniform vec2 grid;
varying vec2 imageUv;
varying vec2 cellIndex;
varying float face;
varying float shade;
varying float settled;
void main() {
  // Screen registration at rest removes subpixel seams between instances.
  // Rotating faces use their own perspective-correct interpolated image UVs.
  // Settled side faces are hidden by the neighboring tile. Discard them to
  // prevent MSAA edge samples from drawing dark seams on the shared plane.
  if (abs(face) < .5 && settled > .5) discard;
  vec2 uv = settled > .5 ? gl_FragCoord.xy / resolution : imageUv;
  // Expanded faces close opaque MSAA seams. At rest only one instance may
  // shade each screen pixel, including half-alpha pixels on tile boundaries.
  if (settled > .5 && any(greaterThan(abs(floor(uv * grid) - cellIndex), vec2(.25)))) discard;
  vec4 color;
  if (face > .5) color = texture2D(foreground, uv);
  else if (face < -.5) color = texture2D(background, uv);
  else color = texture2D(foreground, imageUv);
  // Runtime grayscale for live video (and optional image) front faces.
  // Reverse faces stay full colour so both sides sample the same decoded frame.
  if (face > .5 && grayscale > 0.001) {
    float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
    color.rgb = mix(color.rgb, vec3(luma), clamp(grayscale, 0., 1.));
  }
  if (color.a < .001) discard;
  gl_FragColor = vec4(color.rgb * shade, color.a);
  #include <colorspace_fragment>
}`;

export class DigitalRenderer {
  constructor(owner) {
    this.owner = owner;
    this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    this.canvas = this.gl.domElement;
    this.gl.setClearColor(0, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, .1, 10000);
    this.coverage = 0;
    this.elapsed = 0;
    this.dirty = true;
    this.textures = [];
    this.hasVideoTexture = false;
    this.lost = false;
    this.onLost = event => {
      event.preventDefault(); this.lost = true;
      owner.readyRevision += 1;
      owner.endPointer();
      cancelAnimationFrame(owner.animationFrame); owner.animationFrame = 0;
      owner.error = "WebGL context was lost. Waiting for recovery.";
      owner.status = owner.root.dataset.status = "error";
      owner.statusLabel.textContent = owner.error;
      owner.readyPromise = Promise.reject(new Error(owner.error));
      owner.readyPromise.catch(() => {});
    };
    this.onRestored = () => {
      this.lost = false; this.dirty = true;
      // Three restores its buffers/textures; wait for any outstanding media too.
      if (owner.status !== "destroyed") owner.prepare();
    };
    this.canvas.addEventListener("webglcontextlost", this.onLost);
    this.canvas.addEventListener("webglcontextrestored", this.onRestored);
  }

  resize() {
    const { width, height, pixelRatio, options } = this.owner;
    this.gl.setPixelRatio(pixelRatio);
    this.gl.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = options.flipPerspective;
    this.camera.position.z = height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.camera.far = this.camera.position.z * 4 + 2000;
    this.camera.updateProjectionMatrix();
    this.buildGrid();
    this.setMedia(false);
  }

  axisForTile(index) {
    const direction = this.owner.options.flipDirection;
    return direction === "side" ? 1 : direction === "top" ? 0 : random(index) > .5 ? 1 : 0;
  }

  buildGrid() {
    const previous = this.starts ? {
      columns: this.columns, rows: this.rows, starts: this.starts,
      progress: this.progress, angles: this.angles, axes: this.axes, variations: this.variations,
    } : null;
    this.disposeGrid();
    const { width, height, options } = this.owner;
    const budget = width < 600 ? 240 : width < 1000 ? 480 : 840;
    const size = Math.max(options.pixelSize, Math.sqrt(width * height / budget));
    let columns = Math.max(1, Math.round(width / size)), rows = Math.max(1, Math.round(height / size));
    while (columns * rows > budget) { if (columns / rows > width / height) columns--; else rows--; }
    this.columns = columns; this.rows = rows;
    this.tileWidth = width / columns; this.tileHeight = height / rows;
    const count = columns * rows;
    this.starts = new Float64Array(count).fill(Infinity);
    this.progress = new Float32Array(count);
    this.angles = new Float32Array(count);
    this.axes = new Float32Array(count);
    this.variations = new Float32Array(count);
    const centers = new Float32Array(count * 2), uv = new Float32Array(count * 2), scales = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = i % columns, y = Math.floor(i / columns);
      centers[i * 2] = (x + .5) * this.tileWidth - width / 2;
      centers[i * 2 + 1] = height / 2 - (y + .5) * this.tileHeight;
      uv[i * 2] = x / columns; uv[i * 2 + 1] = 1 - (y + 1) / rows;
      scales[i * 2] = 1 / columns; scales[i * 2 + 1] = 1 / rows;
      this.axes[i] = this.axisForTile(i);
      this.variations[i] = random(i + 579);
      if (previous) {
        // Preserve the revealed surface and in-flight rotations when Example,
        // Asset only or a customer size change rebuilds the physical grid.
        const column = Math.min(previous.columns - 1, Math.floor((x + .5) / columns * previous.columns));
        const row = Math.min(previous.rows - 1, Math.floor((y + .5) / rows * previous.rows));
        const old = row * previous.columns + column;
        this.starts[i] = previous.starts[old];
        this.progress[i] = previous.progress[old];
        this.angles[i] = previous.angles[old];
        this.axes[i] = this.progress[i] > 0 && this.progress[i] < 1 ? previous.axes[old] : this.axisForTile(i);
        this.variations[i] = previous.variations[old];
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.index = box.index;
    for (const [name, attribute] of Object.entries(box.attributes)) this.geometry.setAttribute(name, attribute);
    box.dispose();
    for (const [name, array, size] of [["tileCenter", centers, 2], ["tileUv", uv, 2], ["tileScale", scales, 2], ["tileAngle", this.angles, 1], ["tileAxis", this.axes, 1], ["tileVariation", this.variations, 1]]) {
      const attribute = new THREE.InstancedBufferAttribute(array, size);
      if (name === "tileAngle") attribute.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, attribute);
    }
    this.geometry.instanceCount = count;
    this.material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true,
      uniforms: {
        arrival: { value: this.owner.entranceProgress },
        grid: { value: new THREE.Vector2(columns, rows) },
        resolution: { value: this.gl.getDrawingBufferSize(new THREE.Vector2()) },
        foreground: { value: this.textures[0] || null },
        background: { value: this.textures[1] || null },
        grayscale: { value: Number(this.owner.options?.media?.grayscale) || 0 },
        tileSize: { value: new THREE.Vector2(this.tileWidth, this.tileHeight) },
        depth: { value: options.tileDepth },
        variation: { value: options.flipVariation },
      },
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.coverage = this.progress.reduce((count, value) => count + (value >= 1 ? 1 : 0), 0) / count;
    this.dirty = true;
  }

  applyVideoCover(texture, video) {
    const media = this.owner.options.media;
    const viewW = Math.max(1, this.owner.width);
    const viewH = Math.max(1, this.owner.height);
    const videoW = Math.max(1, video.videoWidth || video.width || 1);
    const videoH = Math.max(1, video.videoHeight || video.height || 1);
    const fit = media.fit || "cover";
    const focalX = clamp(Number(media.backgroundFocalX ?? media.foregroundFocalX ?? 0.5), 0, 1);
    const focalY = clamp(Number(media.backgroundFocalY ?? media.foregroundFocalY ?? 0.5), 0, 1);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.center.set(0, 0);
    texture.rotation = 0;
    if (fit !== "cover") {
      texture.repeat.set(1, 1);
      texture.offset.set(0, 0);
      texture.needsUpdate = true;
      return;
    }
    // Match Canvas/CSS coverSourceRect (top-left origin) with flipY texture space.
    const targetRatio = viewW / viewH;
    const videoRatio = videoW / videoH;
    if (videoRatio > targetRatio) {
      const repeatX = targetRatio / videoRatio;
      texture.repeat.set(repeatX, 1);
      texture.offset.set((1 - repeatX) * focalX, 0);
    } else {
      const repeatY = videoRatio / targetRatio;
      // Canvas/CSS: sy = (mediaH - sh) * focalY  →  GL flipY offset = (1 - repeatY) * focalY
      // (Previously used 1-focalY, which shifted framing vs the poster.)
      texture.repeat.set(1, repeatY);
      texture.offset.set(0, (1 - repeatY) * focalY);
    }
    texture.needsUpdate = true;
  }

  createLayerTexture(source, layer) {
    if (source instanceof HTMLVideoElement) {
      const texture = new THREE.VideoTexture(source);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      this.applyVideoCover(texture, source);
      return texture;
    }
    const canvas = this.owner.createMediaSurface(source, layer);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }

  setMedia(reset = true) {
    if (!this.owner.images.foreground || !this.owner.images.background) return;
    this.disposeTextures();
    const fg = this.owner.images.foreground;
    const bg = this.owner.images.background;
    const grayscale = Number(this.owner.options?.media?.grayscale);
    if (this.material?.uniforms?.grayscale) {
      this.material.uniforms.grayscale.value = Number.isFinite(grayscale) ? clamp(grayscale, 0, 1) : 0;
    }

    // One shared live video texture for both faces — synchronized decoded frames.
    if (fg instanceof HTMLVideoElement && fg === bg) {
      const texture = this.createLayerTexture(fg, "background");
      this.textures.push(texture);
      this.material.uniforms.foreground.value = texture;
      this.material.uniforms.background.value = texture;
      if (!Number.isFinite(grayscale) && this.material?.uniforms?.grayscale) {
        this.material.uniforms.grayscale.value = 1;
      }
      this.hasVideoTexture = true;
    } else {
      for (const layer of ["foreground", "background"]) {
        const texture = this.createLayerTexture(this.owner.images[layer], layer);
        this.textures.push(texture);
        this.material.uniforms[layer].value = texture;
      }
      this.hasVideoTexture = this.textures.some((texture) => texture.isVideoTexture);
      if (!Number.isFinite(grayscale) && this.material?.uniforms?.grayscale) {
        this.material.uniforms.grayscale.value = 0;
      }
    }
    if (reset) this.clear();
    this.dirty = true;
  }

  deposit(x0, y0, x1, y1) {
    const { options, reducedMotion } = this.owner;
    const scale = options.responsiveSize ? clamp(Math.min(this.owner.width, this.owner.height) / 620, .58, 1.18) : 1;
    // Legacy radius influences both hit reach and the delay's inner core.
    const radius = options.flipReach == null ? this.owner.effectiveRevealSize() * .5 : options.flipReach * scale * .5;
    const outerRadius = options.flipReach == null ? radius * options.flipRadius : radius;
    const dx = x1 - x0, dy = y1 - y0, lengthSq = dx * dx + dy * dy;
    for (let i = 0; i < this.starts.length; i++) {
      if (this.progress[i] >= 1) continue;
      const x = (i % this.columns + .5) * this.tileWidth, y = (Math.floor(i / this.columns) + .5) * this.tileHeight;
      const t = lengthSq ? clamp(((x - x0) * dx + (y - y0) * dy) / lengthSq) : 0;
      const distance = Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
      if (distance > Math.max(outerRadius, Math.hypot(this.tileWidth, this.tileHeight) * .51)) continue;
      const delay = reducedMotion.matches ? 0 : Math.max(0, distance - Math.min(radius * .22, this.tileWidth)) / options.flipPropagation * 1000 + this.variations[i] * options.flipVariation * 85;
      this.starts[i] = Math.min(this.starts[i], this.elapsed + delay);
    }
    this.dirty = true;
  }

  clear() {
    this.starts.fill(Infinity); this.progress.fill(0); this.angles.fill(0);
    for (let i = 0; i < this.axes.length; i++) this.axes[i] = this.axisForTile(i);
    this.geometry.attributes.tileAxis.needsUpdate = true;
    this.geometry.attributes.tileAngle.needsUpdate = true;
    this.coverage = 0; this.dirty = true;
  }

  update(previous) {
    const options = this.owner.options;
    if (previous.pixelSize !== options.pixelSize) this.buildGrid();
    if (previous.flipDirection !== options.flipDirection) {
      for (let i = 0; i < this.axes.length; i++) {
        if (this.progress[i] === 0 || this.progress[i] >= 1) this.axes[i] = this.axisForTile(i);
      }
      this.geometry.attributes.tileAxis.needsUpdate = true;
    }
    if (previous.flipPerspective !== options.flipPerspective) {
      this.camera.fov = options.flipPerspective;
      this.camera.position.z = this.owner.height / (2 * Math.tan(THREE.MathUtils.degToRad(options.flipPerspective / 2)));
      this.camera.updateProjectionMatrix();
    }
    this.material.uniforms.depth.value = options.tileDepth;
    this.material.uniforms.variation.value = options.flipVariation;
    this.dirty = true;
  }
  motionChanged() {
    if (this.owner.reducedMotion.matches) for (let i = 0; i < this.starts.length; i++) if (Number.isFinite(this.starts[i])) this.starts[i] = Math.min(this.starts[i], this.elapsed);
    this.dirty = true;
  }

  render(now, delta) {
    if (this.lost) return false;
    this.elapsed += delta;
    if (this.owner.entranceState === "entering") {
      this.owner.entranceProgress = Math.min(1, this.owner.entranceProgress + delta / 1300);
      if (this.owner.entranceProgress === 1) this.owner.entranceState = "settled";
      this.dirty = true;
    }
    this.material.uniforms.arrival.value = this.owner.entranceProgress;
    const video = this.owner.images?.background;
    const videoLive = this.hasVideoTexture && video instanceof HTMLVideoElement && !video.paused && !video.ended && video.readyState >= 2;
    if (videoLive) this.dirty = true;
    const { options, reducedMotion } = this.owner;
    let active = this.owner.entranceState === "entering" || videoLive, revealed = 0;
    for (let i = 0; i < this.starts.length; i++) {
      if (Number.isFinite(this.starts[i]) && this.progress[i] < 1) {
        const duration = reducedMotion.matches ? 140 : options.flipSpeed * (1 + (this.variations[i] - .5) * options.flipVariation * .5);
        const p = clamp((this.elapsed - this.starts[i]) / duration);
        this.progress[i] = Math.max(this.progress[i], p);
        const eased = this.progress[i] ** 2 * (3 - 2 * this.progress[i]);
        // Exactly 0 / PI at rest: no spring residuals or ambiguous half flips.
        this.angles[i] = eased * Math.PI;
        this.dirty = true;
        active ||= this.progress[i] < 1;
      }
      if (this.progress[i] >= 1) {
        revealed++;
        const axis = this.axisForTile(i);
        if (this.axes[i] !== axis) { this.axes[i] = axis; this.geometry.attributes.tileAxis.needsUpdate = true; this.dirty = true; }
      }
    }
    this.coverage = revealed / this.starts.length;
    const textureReady = this.textures.length >= 1 && this.material?.uniforms?.foreground?.value;
    if (this.dirty && textureReady) {
      this.geometry.attributes.tileAngle.needsUpdate = true;
      this.gl.render(this.scene, this.camera);
      this.dirty = false;
    }
    return active;
  }

  getState() {
    let flipping = 0, queued = 0, settled = 0;
    for (let i = 0; i < this.starts.length; i++) {
      if (this.progress[i] >= 1) settled++;
      else if (this.progress[i] > 0) flipping++;
      else if (Number.isFinite(this.starts[i])) queued++;
    }
    return {
      renderer: "three-instanced-tiles",
      tiles: this.starts.length,
      grid: [this.columns, this.rows],
      flipping,
      queued,
      settled,
      contextLost: this.lost,
      resources: { geometries: 1, materials: 1, textures: new Set(this.textures).size },
      perspective: this.camera.fov,
      drawCalls: this.gl.info.render.calls,
      videoTexture: this.hasVideoTexture,
      grayscale: this.material?.uniforms?.grayscale?.value ?? 0,
    };
  }
  disposeGrid() { if (this.mesh) this.scene.remove(this.mesh); this.geometry?.dispose(); this.material?.dispose(); this.mesh = this.geometry = this.material = null; }
  disposeTextures() {
    const unique = new Set(this.textures);
    for (const texture of unique) {
      const image = texture.image;
      texture.dispose();
      if (image instanceof HTMLCanvasElement) {
        image.width = 1;
        image.height = 1;
      }
    }
    this.textures.length = 0;
    this.hasVideoTexture = false;
  }
  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.disposeGrid(); this.disposeTextures();
    this.gl.dispose(); this.gl.forceContextLoss();
    this.starts = this.progress = this.angles = this.axes = this.variations = null;
  }
}
