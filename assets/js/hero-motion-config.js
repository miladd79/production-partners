/**
 * Central motion parameters for the hero scroll split.
 * Defaults derived from Componentry Scroll Split Card registry source
 * (https://componentry.dev/r/scroll-split-card.json) and adapted for four panels + portfolio morph.
 *
 * Reference uses Framer Motion useScroll + useTransform only — no useSpring.
 * We therefore keep a single authoritative scroll progress with linear keyframe maps
 * (equivalent to useTransform), not stacked spring/scrub smoothers.
 */

export const HERO_MOTION = Object.freeze({
  // Sticky stage perspective — from reference sticky container `[perspective:1200px]`
  perspectivePx: 1200,

  // Reference border radius peak (px). Starts at 0 for continuous hero, then rises.
  splitRadiusPx: 16,
  // Final editorial gallery radius
  galleryRadiusPx: 12,

  // Reference separation translations for a 3-card layout used ±48 then settle ±24.
  // Four-panel adaptation: gap between cards (CSS px) at peak separation / after settle.
  splitGapPeak: 28,
  splitGapSettle: 20,
  compactSplitGapPeak: 14,
  compactSplitGapSettle: 10,

  // Taller Stage 2 cards: target final visual height, capped by safe insets.
  splitHeightFull: 0.84,
  splitHeightCompact: 0.80,
  splitHeightMobile: 0.82,

  // Reference scale during separation: 1 → 0.9
  splitScale: 0.9,

  // Reference rotateZ during flip for outer cards (±6deg). Inner cards use a lighter tilt.
  rotateZOuter: 6,
  rotateZInner: 2,

  // Reference flip is simultaneous; tiny stagger keeps four panels readable without losing cohesion.
  rotateStagger: 0.012,

  // Stage ranges (normalized scroll progress along the pin track)
  stages: Object.freeze({
    colourEnd: 0.12, // Legacy vendor adapter only; inactive in the application.
    contentFade: [0.0, 0.12],
    // Separation + radius + shadow (maps to reference 0 → 0.4)
    split: [0.12, 0.4],
    // Complete the existing intro/panel crossfade before starting visible separation.
    splitMovementStart: 0.17,
    radius: [0.17, 0.28],
    // Rotation (maps to reference 0.4 → 0.8)
    rotate: [0.4, 0.7],
    // Portfolio morph (our fifth-image editorial grid — beyond the 3-card reference)
    morph: [0.736, 1],
    fifth: [0.77, 1],
    heading: [0.736, 0.94],
    labels: [0.88, 1],
    // Reveal the current theme as the fullscreen video separates into panels.
    paper: [0.17, 0.38]
  }),

  // Scroll distance multipliers (existing responsive system)
  scrollFactorFull: 1.75,
  scrollFactorCompact: 1.35,
  scrollFactorMobileFull: 1.05,
  scrollFactorMobileCompact: 0.95,

  // Shadow opacities from reference useTransform [0,0.2] → border 0.2 / shadow 0.4
  shadowBorderPeak: 0.2,
  shadowDropPeak: 0.4
});

// Match the portfolio bottom-sheet breakpoint, without changing the separate
// hero media-source or final-gallery breakpoints.
export const HERO_ROWS_QUERY = '(max-width: 1024px), (pointer: coarse) and (max-width: 1366px)';

/** Four horizontal bands in the safe area below the floating header.
 * The renderer bakes splitScale into each rect about its centre. Reserve the
 * gaps in visual pixels, then expand the unscaled rects around their centres.
 */
export function horizontalPanelRects({ width, height, margin, gap, header, compact }) {
  const scale = HERO_MOTION.splitScale;
  const top = Math.max(0, header) + (compact ? 12 : 18);
  const bottom = compact ? 12 : 18;
  const available = Math.max(4, height - top - bottom);
  const safeGap = Math.min(gap, Math.max(0, (available - 4) / 3));
  const visualW = Math.max(1, width - 2 * margin);
  const visualH = (available - 3 * safeGap) / 4;
  const w = visualW / scale, h = visualH / scale;
  return Array.from({ length: 4 }, (_, i) => [
    (width - w) / 2, top + i * (visualH + safeGap) + (visualH - h) / 2, w, h
  ]);
}

/** Linear multi-stop mapper — Framer Motion useTransform equivalent. */
export function mapStops(progress, stops, values) {
  if (progress <= stops[0]) return values[0];
  const last = stops.length - 1;
  if (progress >= stops[last]) return values[last];
  for (let i = 0; i < last; i++) {
    if (progress <= stops[i + 1]) {
      const t = (progress - stops[i]) / (stops[i + 1] - stops[i] || 1);
      return values[i] + (values[i + 1] - values[i]) * t;
    }
  }
  return values[last];
}

/** Independent height, with a header/bottom-safe envelope and room for rotation. */
export function tallPanelRects({ width: w, height: h, margin, gap, header, mobile, compact }) {
  const pw = Math.max(1, (w - margin * 2 - gap * 3) / 4);
  const scale = HERO_MOTION.splitScale;
  const ratio = compact ? HERO_MOTION.splitHeightCompact : mobile ? HERO_MOTION.splitHeightMobile : HERO_MOTION.splitHeightFull;
  const tiltAllowance = Math.ceil(pw * Math.sin(HERO_MOTION.rotateZOuter * Math.PI / 180) / 2) + 4;
  const top = Math.max(0, header) + tiltAllowance + 8;
  const bottom = tiltAllowance + (compact ? 8 : 16);
  const available = Math.max(1, h - top - bottom);
  const visualHeight = Math.min(h * ratio, available);
  const ph = visualHeight / scale;
  const center = top + available / 2;
  return Array.from({ length: 4 }, (_, i) => [margin + i * (pw + gap), center - ph / 2, pw, ph]);
}

/** Center the whole editorial group (heading + gap + cards) in the usable
 * viewport below the floating header. Keep a symmetric minimum safe inset.
 * The stage-2 geometry and timeline are deliberately independent. */
export function centeredGalleryBand({ height, header, headingHeight, headingGap, minGap, preferred, minBand }) {
  const available = Math.max(1, height - header - headingHeight - headingGap - 2 * minGap);
  const galleryHeight = Math.min(available, Math.max(minBand, preferred));
  const free = height - header - headingHeight - headingGap - galleryHeight;
  const inset = Math.max(0, free / 2);
  const headingTop = header + inset;
  return { headingTop, cardTop: headingTop + headingHeight + headingGap, galleryHeight };
}

/** Independent native-scroll overlap. No changes to the hero stage stops. */
export function galleryStackProgress(offset, distance, overlap) {
  if (!Number.isFinite(offset) || !Number.isFinite(distance) || !Number.isFinite(overlap) || overlap <= 0 || distance <= 0) return 0;
  return Math.max(0, Math.min(1, (offset - distance) / overlap));
}
