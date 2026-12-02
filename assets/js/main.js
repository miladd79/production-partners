import { initHeader } from './header.js';
import { playHeroEntrance, releaseHeroEntrance } from './hero-entrance.js';
import { HeroController } from './hero-controller.js?v=13.7.2';
import { initPortfolio } from './portfolio.js';
import { initAnchorNavigation } from './anchor-navigation.js?v=13.7.2';

const header = initHeader();
document.body.classList.add('js');

// First-paint CSS already owns entrance; this call can only finish it.
const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
try {
  playHeroEntrance({
    reduce: reduceMq,
    get progress() {
      return window.__PP_HERO__?.progress || 0;
    }
  });
} catch (error) {
  console.warn('Optional hero entrance skipped.', error);
  releaseHeroEntrance();
}

const hero = new HeroController(header);

// Coordinate with early boot-scroll.js: land on hero progress 0 after controller/geometry init.
hero.resetInitialView({ force: false });
requestAnimationFrame(() => {
  if (!window.__PP_BOOT_SCROLL__?.userInteracted && window.scrollY > 0) {
    hero.resetInitialView({ force: false });
  }
  window.__PP_BOOT_SCROLL__?.complete?.();
});

initAnchorNavigation(hero, header);

// The explorer owns its native dialog and scroll lock; the hero keeps its timeline.
initPortfolio(hero);

if (document.documentElement.dataset.performanceDebug === '1') {
  import('./performance-inspector.js')
    .then((mod) => mod.initPerformanceInspector(hero))
    .catch((error) => console.warn('Performance Inspector failed to load.', error));
} else if (document.documentElement.dataset.debug === '1') {
  import('./debug-overlay.js')
    .then((mod) => mod.initDebugOverlay(hero))
    .catch((error) => console.warn('Debug overlay failed to load.', error));
}
