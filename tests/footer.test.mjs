import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {footerProgress} from '../assets/js/footer.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const markup=read('components/footer.php'),css=read('assets/css/footer.css'),js=read('assets/js/footer.js');
test('approved contact routes and unlinked original logo',()=>{
  assert.match(markup,/pp_brand_logo\('footer'\)/);
  assert.match(markup,/<div[^>]*class="pp-ft-logo"[^>]*>/);
  assert.doesNotMatch(markup,/<a[^>]*class="pp-ft-logo"/);
  assert.ok(markup.includes("$ftReviews['source_url']"));
  assert.ok(markup.includes("'tel:+' . $ftPhoneDigits"));
  assert.ok(markup.includes("'https://wa.me/' . $ftPhoneDigits"));
  assert.ok(markup.includes("'https://t.me/+' . $ftPhoneDigits"));
  assert.doesNotMatch(markup,/Pause motion|motion-preference|preview-top/);
});
test('logo loops every four seconds only when visible and motion is allowed',()=>{
  assert.match(css,/data-ft-logo-active[^{}]*\{animation:pp-ft-logo-frame 4s ease-out infinite/);
  assert.match(css,/data-ft-logo-active[^{}]*\{animation:pp-ft-logo-fill 4s ease-out infinite/);
  assert.match(js,/logoVisible && motion\(\) && !document.hidden/);
  assert.match(js,/pp-motion-change/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
test('smaller progress ring retains a 44px touch target',()=>{
  assert.match(css,/\.pp-ft-top-ring\{[^}]*width:36px;height:36px/);
  assert.match(css,/\.pp-ft-top\{[^}]*min-height:44px/);
  assert.equal(footerProgress(0,1000,500),0);
  assert.equal(footerProgress(250,1000,500),.5);
  assert.equal(footerProgress(700,1000,500),1);
  assert.equal(footerProgress(-10,1000,500),0);
  assert.equal(footerProgress(0,500,500),1);
});
test('footer entrance and native navigation fallback',()=>{
  assert.match(css,/data-ft-entering/);
  assert.match(js,/observe\(footer\)/);
  assert.match(js,/observe\(logo\)/);
  assert.match(markup,/href="#page-top"/);
  for(const id of ['selected-work','beyond-design','why-partner','how-we-work','white-label-partnership','testimonials','faq','project-handoff']) assert.ok(markup.includes('href="#'+id+'"'));
  assert.doesNotMatch(js,/ft-context|ft-replay|preview-top/);
});

test('minimal footer trace has no distorted SVG nodes and loops only in view',()=>{
  assert.match(markup,/<span aria-hidden="true" class="pp-ft-trace"><\/span>/);
  assert.doesNotMatch(markup,/pp-ft-nodes|pp-ft-trace-line/);
  assert.match(css,/\.pp-ft-trace\{[^}]*height:1px/);
  assert.match(css,/data-ft-trace-active[^{}]*\{animation:pp-ft-trace-sweep 6s ease-in-out infinite/);
  assert.match(js,/traceVisible && motion\(\) && !document.hidden/);
  assert.match(js,/observe\(trace\)/);
});
