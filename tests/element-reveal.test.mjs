import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENT_TRIGGER_FRACTION, elementBottomInset, ELEMENT_PRESETS } from '../assets/js/element-reveal.js';
import { KINETIC_TRIGGER_FRACTION } from '../assets/js/kinetic-text.js';
test('elements enter before text, with height-relative pixel insets', () => {
  assert.equal(ELEMENT_TRIGGER_FRACTION, .85);
  assert.ok(ELEMENT_TRIGGER_FRACTION > KINETIC_TRIGGER_FRACTION);
  assert.deepEqual([900,705,1024,844,640].map(elementBottomInset), [135,106,154,127,96]);
});
test('panel and logo have opacity-only motion; glass and line have bounded transforms', () => {
  assert.deepEqual(ELEMENT_PRESETS.panel.from,{opacity:0});
  assert.deepEqual(ELEMENT_PRESETS.logo.from,{opacity:0});
  assert.equal(ELEMENT_PRESETS.glass.from.transform,'translateY(14px)');
  assert.equal(ELEMENT_PRESETS.line.from.transform,'scaleX(0)');
});
