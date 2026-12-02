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

test('A2 engineering artwork exposes four readable, correctly named callouts', () => {
  assert.equal((component.match(/class="hww-callout"/g) ?? []).length, 4);
  for (const label of ['BACKER', 'MOUNT RAIL', 'CORE PANEL', 'PRINTED FACE']) {
    assert.ok(component.includes('>' + label + '<'));
  }
  assert.ok(component.includes('width="172" height="40"'));
  assert.ok(styles.includes('font:750 18px/1 var(--font-body)'));
});

test('A2 leaders and callouts draw sequentially and leave a readable completed state', () => {
  assert.ok(styles.includes('.hww-probe > path,.hww-probe > circle:first-child {stroke-dasharray:120;stroke-dashoffset:120;}'));
  assert.ok(styles.includes('@keyframes hww-probe-draw'));
  assert.ok(styles.includes('100%{opacity:.62;transform:translateY(0) scale(1)}'));
  assert.ok(styles.includes('.hww-probe-4 {animation-delay:2.04s;}'));
});

test('A3 material captions are independently anchored to their corresponding swatches', () => {
  assert.equal((component.match(/class="hww-caption hww-caption-/g) ?? []).length, 3);
  for (const label of ['Sage', 'Paper', 'Accent']) assert.ok(component.includes('>' + label + '<'));
  assert.ok(styles.includes('.hww-caption-sage {left:33.3%;top:83.5%;}'));
  assert.ok(styles.includes('.hww-caption-paper {left:54.2%;top:83.5%;}'));
  assert.ok(styles.includes('.hww-caption-red {left:77.1%;top:75.5%;}'));
  assert.ok(styles.includes('width:max-content;min-width:0;max-width:calc(100% - 12px);'));
});

test('A3 captions connect to samples and the quality-control mark draws after production', () => {
  assert.ok(styles.includes('.hww-caption::before'));
  assert.ok(styles.includes('.hww-caption::after'));
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-qc rect {animation:hww-qc-draw'));
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-qc path {animation:hww-qc-draw'));
  assert.ok(styles.includes('@keyframes hww-lift'));
});

test('A4 contains an installation frame, moving LED sweep, level target and final installed stamp', () => {
  for (const cls of ['hww-light', 'hww-led-sweep', 'hww-delivery', 'hww-install-outline', 'hww-install-corner-4', 'hww-install-level', 'hww-install-target', 'hww-install-stamp', 'hww-install-check']) {
    assert.ok(Array.from(component.matchAll(/class="([^"]+)"/g)).some(([, classes]) => classes.split(/\s+/).includes(cls)), 'missing ' + cls);
  }
  assert.ok(component.includes('>INSTALLED</text>'));
  assert.ok(styles.includes('@keyframes hww-led-travel'));
  assert.ok(styles.includes('@keyframes hww-install-draw'));
  assert.ok(styles.includes('@keyframes hww-target-lock'));
  assert.ok(styles.includes('@keyframes hww-stamp-in'));
});

test('A4 motion is sequenced inside the four-second delivery stage', () => {
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-install-level {animation:hww-install-draw 1.05s 1.42s'));
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-install-stamp {animation:hww-stamp-in .44s 2.92s'));
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-install-check {animation:hww-install-draw .34s 3.12s'));
  assert.ok(component.includes('--hww-stage-duration:<?= (int)$duration ?>ms'));
});

test('reduced-motion and motion-off modes retain a static, readable A4 installation state', () => {
  assert.ok(styles.includes('@media (prefers-reduced-motion:reduce)'));
  assert.ok(styles.includes(':root[data-motion=off] .hww-delivery {opacity:1;}'));
  assert.ok(styles.includes(':root[data-motion=off] .hww-install-stamp {opacity:.86;transform:none;}'));
});

test('active stage state and rail progress are bound to the same stage duration', () => {
  assert.ok(styles.includes('.hww-step[data-hww-active] .hww-rail::after {animation:hww-rail-progress var(--hww-stage-duration,3000ms)'));
  assert.ok(styles.includes('.hww-step[data-hww-state=past] .hww-rail::after'));
});

test('rail halo is independently animated and fits within the rail at peak scale', () => {
  assert.ok(styles.includes('.hww-rail {position:relative;height:40px;'));
  assert.ok(styles.includes('width:8px;height:8px;'));
  assert.ok(styles.includes('box-sizing:border-box;inset:-14px;'));
  assert.ok(styles.includes('.hww-rail>span::before {animation:hww-node'));
  assert.ok(styles.includes('50%{transform:scale(1);opacity:1}'));
  assert.ok(!styles.includes('.hww-rail>span {animation:hww-node'));
  assert.ok(!styles.includes('0 0 0 12px var(--hww-pulse)'));
  assert.equal((40 - (8 + 2 * 14)) / 2, 2);
});
