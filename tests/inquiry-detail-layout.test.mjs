import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const view=read('partner-console/inquiry-view.php'),css=read('partner-console/inquiry.css'),js=read('partner-console/inquiry-dialog.js');
test('record retains all submitted fields and existing actions',()=>{
 for(const k of ['public_reference','name','company','email','phone','brief','services','stage','timeline','browser','device','created_at','updated_at','source_label','source_host','source_medium']) assert.ok(view.includes("['"+k+"']"),k);
 assert.match(view,/pp_fields\('inquiry_status'\)/);assert.match(view,/pp_fields\('inquiry_note'\)/);
});
test('progressive tabs retain readable fallback and keyboard control',()=>{
 assert.match(view,/data-crm-tabs hidden/);assert.match(view,/data-crm-panel="overview"/);assert.match(view,/data-crm-panel="activity"/);
 assert.match(js,/aria-selected/);assert.match(js,/ArrowLeft/);assert.match(js,/aria-controls/);assert.match(js,/panel\.hidden=panel\.dataset\.crmPanel!==key/);
 assert.match(css,/\.crm-record \[hidden\]\{display:none!important\}/);
});
test('updates retain selection and note draft, existing fragment requests',()=>{
 assert.match(js,/const tab=activeTab,action=form\.dataset\.crmAction,draft=/);
 assert.match(js,/renderDetail\(record,action==='note'\?'activity':tab/);
 assert.match(js,/message==='Internal note saved\.'\?'':draft/);
 assert.match(js,/await load\(detailURL,\{method:'POST',body:data\}\)/);
});
test('mobile stacking and no changes to scroll lock',()=>{
 assert.match(css,/\.crm-record-layout,\.crm-record-activity\{grid-template-columns:1fr\}/);
 assert.match(css,/html:has\(#crm-inquiry-dialog\[open\]\)\{overflow:hidden\}/);
 assert.match(js,/controller\?\.abort\(\)/);
});
