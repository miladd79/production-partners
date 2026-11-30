import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initPartnership } from '../assets/js/partnership.js';
const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const [index, component, css, hww, js] = await Promise.all(['index.php','components/partnership.php','assets/css/partnership.css','components/how-we-work.php','assets/js/partnership.js'].map(read));
test('partnership follows How We Work and replaces the temporary closing section', () => {
  assert.ok(index.indexOf("components/how-we-work.php") < index.indexOf("components/partnership.php"));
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
test('diagram has finite motion with static content and the shared lifecycle guards', () => {
  assert.ok(css.includes('@media (prefers-reduced-motion:no-preference)'));
  assert.ok(css.includes('data-partnership-active'));
  assert.ok(!css.includes('infinite'));
  assert.ok(!js.includes('requestAnimationFrame'));
  assert.ok(!js.includes('setInterval'));
  for (const guard of ['pp-motion-change','pp-portfolio-change','dialog[open]','visibilitychange','pagehide','pageshow','IntersectionObserver']) assert.ok(js.includes(guard));
  assert.equal(initPartnership(null), undefined);
});
