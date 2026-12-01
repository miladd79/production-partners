import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('White-label Partnership uses the shared kinetic text entrance system', async () => {
  const [markup, module] = await Promise.all([read('components/partnership.php'), read('assets/js/partnership.js')]);
  assert.match(markup, /id="pp-partnership-title"><span data-kinetic="line-stack"/);
  assert.ok((markup.match(/data-kinetic="subtle"/g) || []).length >= 12);
  assert.match(module, /import \{ initKineticText \} from '\.\/kinetic-text\.js'/);
  assert.match(module, /initKineticText\(root\)/);
});

test('How We Work animates each process-stage label and description', async () => {
  const [markup, module] = await Promise.all([read('components/how-we-work.php'), read('assets/js/how-we-work.js')]);
  assert.match(markup, /class="hww-stage-id"[^>]*data-kinetic=/);
  assert.match(markup, /<h3 data-kinetic=/);
  assert.match(markup, /<p data-kinetic="simple" data-kinetic-priority="early"[^>]*>\<\?= e\(\$copy\)/);
  assert.match(module, /initKineticText\(root\)/);
});

test('Testimonials animates its intro and staggers visible review-card copy', async () => {
  const [markup, module, styles] = await Promise.all([read('components/testimonials.php'), read('assets/js/testimonials.js'), read('assets/css/testimonials.css')]);
  assert.match(markup, /id="pp-ts-title" data-kinetic="simple"/);
  assert.ok((markup.match(/data-kinetic="(?:subtle|simple)"/g) || []).length >= 5);
  assert.equal((markup.match(/data-ts-text/g) || []).length, 3);
  assert.match(module, /import \{ initKineticText \} from '\.\/kinetic-text\.js'/);
  assert.match(module, /initKineticText\(root\)/);
  assert.match(module, /data-ts-cards-enter/);
  assert.match(module, /cardsObserver\.observe\(cards\[0\]\)/);
  assert.match(styles, /pp-ts-copy-enter/);
  assert.match(styles, /prefers-reduced-motion:no-preference/);
});
