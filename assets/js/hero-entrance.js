/**
 * First-paint CSS owns the one-shot entrance. Deferred JS may only finish it;
 * it must never hide already-rendered content or restart the animation.
 */
export function releaseHeroEntrance() {
  document.documentElement.setAttribute('data-entrance-state', 'complete');
  window.__PP_ENTRANCE__ = 'complete';
  window.__PP_BOOT_SCROLL__?.releaseEntrance?.();
}

export function playHeroEntrance(hero) {
  const reduce = hero?.reduce?.matches ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || window.scrollY >= 5 || (hero?.progress || 0) > 0.01) {
    releaseHeroEntrance();
  }
  // Never arm or restart here: boot-scroll runs before the body is parsed.
  return null;
}
