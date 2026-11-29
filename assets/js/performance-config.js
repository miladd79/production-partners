export const ORIGINAL_RENDERING_PROFILE = 'ultra';

export const RENDERING_PROFILES = Object.freeze({
  ultra: Object.freeze({ label: 'Ultra', canvasScale: 1, galleryDesktop: 8, galleryMobile: 4, entryDesktop: 8, entryMobile: 3 }),
  balanced: Object.freeze({ label: 'Balanced', canvasScale: .85, galleryDesktop: 5, galleryMobile: 2, entryDesktop: 5, entryMobile: 2 }),
  performance: Object.freeze({ label: 'Performance', canvasScale: .70, galleryDesktop: 2, galleryMobile: 1, entryDesktop: 2, entryMobile: 1 })
});
