import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('all non-hero section headings use the shared editorial scale', async () => {
  const [tokens, main, layout, beyond, why, partnership, process, testimonials] = await Promise.all([
    read('assets/css/design-tokens.css'), read('assets/css/main.css'), read('assets/css/layout-system.css'),
    read('assets/css/beyond-design.css'), read('assets/css/why-partner.css'), read('assets/css/partnership.css'),
    read('assets/css/how-we-work.css'), read('assets/css/testimonials.css')
  ]);
  assert.match(tokens, /--type-section:clamp\(32px,3\.8vw,54px\)/);
  assert.match(tokens, /--type-section-compact:/);
  for (const css of [main,layout,beyond,why,partnership,process,testimonials]) assert.ok(css.includes('var(--type-section)'), 'missing shared section heading token');
  assert.ok(main.includes('font-size:var(--hero-title-size)'), 'Hero retains its independent title scale');
});

test('lead, body and eyebrow typography share reusable project tokens', async () => {
  const [tokens, beyond, why, partnership, process, testimonials, layout] = await Promise.all([
    read('assets/css/design-tokens.css'), read('assets/css/beyond-design.css'), read('assets/css/why-partner.css'),
    read('assets/css/partnership.css'), read('assets/css/how-we-work.css'), read('assets/css/testimonials.css'),
    read('assets/css/layout-system.css')
  ]);
  assert.match(tokens, /--type-lead:clamp\(15px,1\.15vw,17px\)/);
  assert.match(tokens, /--type-body:clamp\(14px,1\.05vw,16px\)/);
  assert.match(tokens, /--type-eyebrow:11px/);
  for (const css of [beyond,why,partnership,process,testimonials]) assert.ok(css.includes('var(--type-lead)'), 'missing shared lead token');
  for (const css of [beyond,why,partnership,process,testimonials]) assert.ok(css.includes('var(--type-eyebrow)'), 'missing shared eyebrow token');
  assert.ok(layout.includes('font-size:var(--type-eyebrow)'));
});

test('Beyond the Design section labels follow the red-dot eyebrow signature', async () => {
  const [markup, styles] = await Promise.all([read('components/beyond-design.php'), read('assets/css/beyond-design.css')]);
  assert.equal((markup.match(/class="bd-dot"/g) || []).length, 3);
  assert.ok(styles.includes('.bd-kicker,.bd-story-kicker {display:flex;gap:10px;align-items:center;}'));
});

test('Testimonials removes editorial source note and exposes an accessible draggable carousel', async () => {
  const [markup, styles, module] = await Promise.all([read('components/testimonials.php'), read('assets/css/testimonials.css'), read('assets/js/testimonials.js')]);
  assert.ok(!markup.includes('Selected excerpts from Google reviews. Topics are editorial.'));
  assert.ok(markup.includes('aria-roledescription="carousel"'));
  assert.ok(styles.includes('width:48px;height:48px;min-width:48px'));
  assert.ok(styles.includes('align-items:stretch'));
  assert.ok(styles.includes('cursor:grabbing'));
  assert.ok(module.includes("board.addEventListener('pointerdown'"));
  assert.ok(module.includes("board.addEventListener('pointerup'"));
  assert.ok(module.includes('dragDirection(dx,dy)'));
});
