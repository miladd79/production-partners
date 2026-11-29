import { initKineticText } from './kinetic-text.js';
import { initElementReveal } from './element-reveal.js';
import { initBeyondSlider } from './beyond-slider.js';

// Optional enhancement: nothing is hidden until JS runs; no animation render loop.
const section = document.querySelector('#beyond-design');
if (section && 'IntersectionObserver' in window) {
  const glass = section.querySelector('[data-bd-glass]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  function sync() {
    const enabled = !reduced.matches && document.documentElement.dataset.motion !== 'off';
    section.toggleAttribute('data-bd-ready', enabled);
    section.toggleAttribute('data-bd-running', enabled && visible && !document.hidden);
  }
  const glassObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    sync();
  }, {threshold: 0});
  glassObserver.observe(glass);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('pp-motion-change', sync);
  reduced.addEventListener?.('change', sync);
  sync();
}

if (section) {
  initElementReveal(section);
  initKineticText(section);
  const slider = section.querySelector('[data-bd-slider]');
  if (slider) initBeyondSlider(slider);
}
