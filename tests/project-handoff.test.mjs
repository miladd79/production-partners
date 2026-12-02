import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const markup=read('components/project-handoff.php'),css=read('assets/css/project-handoff.css'),js=read('assets/js/project-handoff.js');
test('approved paper is clipped and hidden until feed',()=>{assert.match(markup,/clip-path="url\(#pp-ph-paper-window103\)"/);assert.match(css,/\.pp-ph-paper-feed103\{transform:translateY\(-32px\)/);assert.match(css,/pp-ph-paper103 6s/);});
test('project stage is in step two only',()=>{assert.ok(!markup.split('data-step="2"')[0].includes('name="stage"'));assert.match(markup,/data-step="2"[\s\S]*name="stage"/);});
test('artwork starts after visibility and coordinated entrance',()=>{assert.match(js,/entered&&entranceComplete&&sectionVisible&&artVisible/);assert.match(js,/animateKineticUnit/);assert.match(js,/pp-motion-change/);assert.match(js,/intersectionRatio>=\.12/);});
test('scoped SVG IDs and real submission workflow',()=>{const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);assert.ok(ids.every(id=>id==='project-handoff'||id.startsWith('pp-ph-')));assert.match(markup,/Send project inquiry/);assert.match(markup,/action="\/api\/inquiries\/index\.php"/);assert.match(js,/fetch\(form\.getAttribute\('action'\)/);assert.match(js,/request_key:requestKey/);assert.match(js,/result\?\.ok!==true/);assert.match(js,/setStep\(4\)/);});

test('success dialog opens only after confirmed receipt; native close releases CSS lock',()=>{
  assert.match(markup,/<dialog[^>]+id="pp-ph-success-dialog"/);
  assert.match(js,/received=true;receiptReference=result.reference/);
  assert.match(js,/if\(received\)\{[\s\S]*?setStep\(4\);\s*openReceipt\(\)/);
  assert.match(js,/receiptDialog\.showModal\(\)/);
  assert.match(js,/receiptDialog\.addEventListener\('cancel'/);
  assert.match(js,/receiptDialog\.addEventListener\('close'/);
  assert.match(css,/html:has\(#pp-ph-success-dialog\[open\]\)\{overflow:hidden\}/);
  assert.match(css,/pp-ph-receipt-check/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});

test('short receipt, copy toast and four second motion cycle',()=>{
  assert.match(markup,/id="pp-ph-copy-reference"/);
  assert.match(js,/navigator\.clipboard\.writeText\(receiptReference\)/);
  assert.match(js,/Reference copied\./);
  assert.match(js,/captureInquirySource/);
  assert.match(css,/pp-ph-loop-document 4s infinite/);
  assert.match(css,/pp-ph-loop-check 4s infinite/);
});

test('inquiry details are fetched on demand with existing auth and CSRF path',()=>{
  const admin=read('partner-console/live.php'),view=read('partner-console/inquiry-view.php'),dialog=read('partner-console/inquiry-dialog.js');
  assert.match(admin,/if\(\$fragment && \(!\$user \|\| \(int\)\$user\['must_change_password'\]\)\)/);
  assert.match(admin,/pp_csrf_ok\(\$_POST\['csrf'\]/);
  assert.match(view,/data-crm-open/);
  assert.match(view,/id="crm-inquiry-dialog"/);
  assert.match(view,/source_label/);
  assert.match(dialog,/detailURL\.searchParams\.set\('fragment','inquiry'\)/);
  assert.match(dialog,/new URLSearchParams\(new FormData\(form\)\)/);
  assert.match(dialog,/await load\(detailURL,\{method:'POST',body:data\}\)/);
});
