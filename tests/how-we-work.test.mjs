import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nextVisibleStep, HWW_DURATIONS, HWW_REST } from '../assets/js/how-we-work.js';

const component = await readFile(new URL('../components/how-we-work.php', import.meta.url), 'utf8');
const styles = await readFile(new URL('../assets/css/how-we-work.css', import.meta.url), 'utf8');

test('full blueprint sequence is 16 seconds with an explicit rest slot', () => {
  assert.equal(HWW_DURATIONS.reduce((a, b) => a + b, HWW_REST), 16000);
  const visible = new Set([0, 1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3, 4].map(i => nextVisibleStep(visible, i)), [0, 1, 2, 3, -1]);
});

test('mobile scheduling skips all offscreen stages', () => {
  const visible = new Set([1, 3]);
  assert.deepEqual([0, 1, 2, 3, 4].map(i => nextVisibleStep(visible, i)), [1, 1, 3, 3, -1]);
  assert.equal(nextVisibleStep(new Set(), 0), -1);
});

test('A2 engineering artwork exposes four correctly named technical callouts', () => {
  assert.equal((component.match(/class="hww-callout"/g) ?? []).length, 4);
  for (const label of ['Backer', 'Mount rail', 'Core panel', 'Printed face']) {
    assert.ok(component.includes('>' + label + '<'));
  }
});

test('A3 material captions are independently anchored to their corresponding swatches', () => {
  assert.equal((component.match(/class="hww-caption hww-caption-/g) ?? []).length, 3);
  for (const label of ['Sage', 'Paper', 'Accent']) assert.ok(component.includes('>' + label + '<'));
  assert.ok(styles.includes('.hww-caption-sage {left:33.3%;top:83.5%;}'));
  assert.ok(styles.includes('.hww-caption-paper {left:54.2%;top:83.5%;}'));
  assert.ok(styles.includes('.hww-caption-red {left:77.1%;top:75.5%;}'));
});

test('A4 highlights the existing rendered sign with a blueprint frame, not duplicate lettering', () => {
  assert.ok(component.includes('class="hww-sign"'));
  assert.ok(component.includes('stroke-dasharray="4 5"'));
  assert.ok(!component.includes('iasidea.</text>'));
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-sign {animation:hww-signage'));
});

test('active stage state and rail progress are bound to the same stage duration', () => {
  assert.ok(component.includes('--hww-stage-duration:<?= (int)$duration ?>ms'));
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-rail::after {animation:hww-rail-progress var(--hww-stage-duration,3000ms)'));
  assert.ok(styles.includes('.hww-step[data-hww-state=past] .hww-rail::after'));
});
