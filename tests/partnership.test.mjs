import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initPartnership } from '../assets/js/partnership.js';
const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const [index, component, css, hww, js] = await Promise.all(['index.php','components/partnership.php','assets/css/partnership.css','components/how-we-work.php','assets/js/partnership.js'].map(read));
test('partnership precedes How We Work and replaces the temporary closing section', () => {
  assert.ok(index.indexOf("components/why-partner.php") < index.indexOf("components/partnership.php"));
  assert.ok(index.indexOf("components/partnership.php") < index.indexOf("components/how-we-work.php"));
  assert.ok(index.includes('href="assets/css/partnership.css"'));
  assert.ok(index.includes('src="assets/js/partnership.js"'));
  assert.ok(!index.includes("Let's build something together."));
  assert.ok(component.includes('class="next-section pp-partnership"'));
});
test('copy addresses brand, team and scope without promising unconfirmed service availability', () => {
  for (const phrase of ['Your brand.','Your team.','Your scope.','Need one service or coordinated project support?', 'confirm the right scope']) assert.ok(component.includes(phrase));
  assert.ok(component.includes("href=\"<?= e($site['contact']) ?>\""));
  assert.ok(hww.includes('production-ready specifications'));
  assert.ok(hww.includes('your approved design'));
  assert.ok(!component.includes('#project-enquiry'));
});
test('diagram repeats only while eligible with static content and shared lifecycle guards', () => {
  assert.ok(css.includes('@media (prefers-reduced-motion:no-preference)'));
  assert.ok(css.includes('data-partnership-active'));
  assert.ok(css.includes('animation:ppp-signal 3s linear infinite;'));
  assert.ok(js.includes('document.hidden'));
  assert.ok(!js.includes('requestAnimationFrame'));
  assert.ok(!js.includes('setInterval'));
  for (const guard of ['pp-motion-change','pp-portfolio-change','dialog[open]','visibilitychange','pagehide','pageshow','IntersectionObserver']) assert.ok(js.includes(guard));
  assert.equal(initPartnership(null), undefined);
});

test('both contexts render a single vector master with namespaced gradient references', async () => {
  const [header, helper, logo, brand] = await Promise.all(['components/header.php','components/icons.php','assets/images/iasidea-brand.svg','assets/css/brand-logo.css'].map(read));
  assert.ok(header.includes("pp_brand_logo('header')"));
  assert.ok(component.includes("pp_brand_logo('partnership')"));
  assert.ok(helper.includes("id=\"brand-"));
  assert.ok(helper.includes("url(#brand-"));
  assert.ok(logo.includes('class="pp-brand-logo"'));
  assert.ok(logo.includes('pp-logo-leaf'));
  assert.ok(!/<(?:image|text)\b/.test(logo));
  assert.ok(index.includes('href="assets/css/brand-logo.css"'));
  assert.ok(brand.includes('@keyframes pp-logo-frame'));
  assert.ok(brand.includes('@keyframes pp-logo-fill'));
});
test('compact desktop panel and native responsive horizontal benefits retain the full content', async () => {
  const [wp, hwwStyle] = await Promise.all(['assets/css/why-partner.css','assets/css/how-we-work.css'].map(read));
  assert.ok(wp.includes('.wp:has(+ .pp-partnership) {padding-bottom:clamp(16px,2vw,32px);}'));
  assert.ok(hwwStyle.includes('.pp-partnership + .hww {padding-top:clamp(16px,2vw,32px);}'));
  assert.ok(css.includes('overflow-x:auto;overflow-y:hidden;scroll-snap-type:x proximity;'));
  assert.ok(css.includes('flex:0 0 max(230px,36%)'));
  assert.ok(css.includes('(max-height:800px)'));
  assert.ok(component.includes('tabindex="0" aria-label="Partnership benefits"'));
});
test('scan starts after both connection signals and preserves foreground contrast', () => {
  assert.ok(css.includes('animation:ppp-signal 3s linear infinite;'));
  assert.ok(css.includes('animation:ppp-result-scan 3s linear infinite;'));
  assert.ok(css.includes('animation:ppp-result-check 3s ease-out infinite;'));
  assert.ok(css.includes('0%,63%{transform:translateX(-110%);opacity:0}'));
  assert.ok(css.includes('0%,68%{stroke-dasharray:100;stroke-dashoffset:100}'));
  assert.ok(css.includes('.pp-partnership-result>svg,.pp-partnership-result>div {position:relative;z-index:1;}'));
});

test('header brand repeats every three seconds with shared motion guards', async () => {
  const brand = await read('assets/css/brand-logo.css');
  assert.ok(brand.includes('animation:pp-logo-frame 3s ease-out infinite;'));
  assert.ok(brand.includes('animation:pp-logo-fill 3s ease-out infinite;'));
  assert.ok(brand.includes('[data-motion=on][data-brand-active]'));
  assert.ok(js.includes('initBrandMotion'));
  assert.ok(js.includes("html.toggleAttribute('data-brand-active'"));
});
test('compact mobile header uses a centered brand and independent side controls', async () => {
  const [header, layout] = await Promise.all(['components/header.php','assets/css/layout-system.css'].map(read));
  assert.ok(header.indexOf('class="menu-toggle"') < header.indexOf('class="brand"'));
  assert.ok(layout.includes('grid-template-columns:minmax(44px,1fr) minmax(0,auto) minmax(44px,1fr)'));
  assert.ok(layout.includes('--header-height:76px'));
  assert.ok(layout.includes('.site-header .header-actions {grid-column:3;grid-row:1;justify-self:end;}'));
});
test('only the desktop photo frame is widened and the team text is concise', async () => {
  const bd = await read('assets/css/beyond-design.css');
  assert.ok(bd.includes('width:calc(100% + 32px);'));
  assert.ok(bd.includes('margin-inline:-16px;'));
  assert.ok(bd.includes('height:min(125cqi,550px,var(--bd-frame-budget,550px));'));
  assert.ok(component.includes('Add production expertise to your team while staying focused on design.'));
});
