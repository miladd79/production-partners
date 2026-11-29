/**
 * Authoritative cover-crop geometry for poster, video, WebGL and live panel slices.
 * All hero media layers must derive crops from these helpers — no divergent math.
 */

export const HERO_GRAYSCALE = 0.93;

export function clamp01(value, fallback = 0.5) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

export function focalFromPair(pair, fallback = [50, 50]) {
  if (Array.isArray(pair) && pair.length >= 2) {
    return { x: clamp01(Number(pair[0]) / 100), y: clamp01(Number(pair[1]) / 100) };
  }
  const raw = String(pair || `${fallback[0]}% ${fallback[1]}%`).trim().split(/\s+/);
  const x = Number.parseFloat(raw[0]);
  const y = Number.parseFloat(raw[1] ?? raw[0]);
  return {
    x: Number.isFinite(x) ? clamp01(x / 100) : clamp01(fallback[0] / 100),
    y: Number.isFinite(y) ? clamp01(y / 100) : clamp01(fallback[1] / 100)
  };
}

/**
 * Source rectangle inside a media frame for CSS/Canvas object-fit:cover + focal (0–1).
 * Origin is top-left of the media, matching Canvas2D / CSS object-position.
 */
export function coverSourceRect(mediaW, mediaH, viewW, viewH, focalX = 0.5, focalY = 0.5) {
  const mw = Math.max(1, mediaW);
  const mh = Math.max(1, mediaH);
  const vw = Math.max(1, viewW);
  const vh = Math.max(1, viewH);
  const fx = clamp01(focalX);
  const fy = clamp01(focalY);
  const targetRatio = vw / vh;
  const mediaRatio = mw / mh;
  if (mediaRatio > targetRatio) {
    const sw = mh * targetRatio;
    return {
      sx: (mw - sw) * fx,
      sy: 0,
      sw,
      sh: mh,
      mediaW: mw,
      mediaH: mh,
      viewW: vw,
      viewH: vh,
      focalX: fx,
      focalY: fy
    };
  }
  const sh = mw / targetRatio;
  return {
    sx: 0,
    sy: (mh - sh) * fy,
    sw: mw,
    sh,
    mediaW: mw,
    mediaH: mh,
    viewW: vw,
    viewH: vh,
    focalX: fx,
    focalY: fy
  };
}

/**
 * Three.js VideoTexture repeat/offset for the same cover crop.
 * Assumes default flipY = true (video / image textures).
 */
export function coverTextureTransform(mediaW, mediaH, viewW, viewH, focalX = 0.5, focalY = 0.5) {
  const rect = coverSourceRect(mediaW, mediaH, viewW, viewH, focalX, focalY);
  const repeatX = rect.sw / rect.mediaW;
  const repeatY = rect.sh / rect.mediaH;
  const offsetX = rect.sx / rect.mediaW;
  // With flipY, OpenGL V grows upward; CSS/canvas Y grows downward.
  const offsetY = 1 - repeatY - rect.sy / rect.mediaH;
  return { repeatX, repeatY, offsetX, offsetY, rect };
}

export function mediaNaturalSize(source) {
  if (!source) return { width: 1, height: 1 };
  return {
    width: Math.max(1, source.videoWidth || source.naturalWidth || source.width || 1),
    height: Math.max(1, source.videoHeight || source.naturalHeight || source.height || 1)
  };
}

export function drawCoverFrame(ctx, source, width, height, focalX = 0.5, focalY = 0.5, viewWidth = width, viewHeight = height) {
  const { width: mw, height: mh } = mediaNaturalSize(source);
  const rect = coverSourceRect(mw, mh, viewWidth, viewHeight, focalX, focalY);
  ctx.drawImage(source, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, width, height);
  return rect;
}

/** Panel UV within a fullscreen cover composition (columns or rows). */
export function panelSourceRect(stageW, stageH, index, columns = 4, axis = 'columns') {
  const w = Math.max(1, stageW);
  const h = Math.max(1, stageH);
  const col = Math.min(columns - 1, Math.max(0, index));
  if (axis === 'rows') {
    const slice = h / columns;
    return { sx: 0, sy: col * slice, sw: w, sh: slice };
  }
  const slice = w / columns;
  return { sx: col * slice, sy: 0, sw: slice, sh: h };
}

/** Place the full poster behind one row, using the same stage cover crop and
 * per-panel cover scaling as the live canvas. No layout reads are needed. */
export function rowPosterPlacement(mediaW, mediaH, stageW, stageH, panelW, panelH, index, focalX, focalY) {
  const crop = coverSourceRect(mediaW, mediaH, stageW, stageH, focalX, focalY);
  const slice = panelSourceRect(crop.sw, crop.sh, index, 4, 'rows');
  const scale = Math.max(panelW / slice.sw, panelH / slice.sh);
  return {
    width: mediaW * scale, height: mediaH * scale,
    left: (panelW - slice.sw * scale) / 2 - crop.sx * scale,
    top: (panelH - slice.sh * scale) / 2 - (crop.sy + slice.sy) * scale
  };
}
