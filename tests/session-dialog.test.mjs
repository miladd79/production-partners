import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const live=read('partner-console/live.php'),view=read('partner-console/analytics-view.php'),record=read('partner-console/session-record.php'),js=read('partner-console/session-dialog.js'),css=read('partner-console/analytics.css');
test('read-only authorized fragment before dashboard query',()=>{
 const fragment=live.slice(live.indexOf("if(($_GET['fragment']??null)==='session')"),live.indexOf("if($fragment &&"));
 assert.match(fragment,/\!\$user\|\|\(int\)\$user\['must_change_password'\]/);
 assert.match(fragment,/\['GET','HEAD'\]/);assert.match(fragment,/pp_analytics_detail\(\$db,/);
 assert.ok(live.indexOf("require __DIR__.'/session-record.php';exit;")<live.indexOf('$visitorReport=pp_analytics_report'));
});
test('links work without JS; tabs and full-width section cards',()=>{
 assert.match(view,/data-pa-open href=/);assert.match(view,/require __DIR__.'\/session-record.php'/);
 assert.match(record,/data-pa-tabs hidden/);
 for(const key of ['overview','sections','timeline'])assert.ok(record.includes('data-pa-panel="'+key+'"'));
 assert.match(css,/width:min\(840px,calc\(100% - 28px\)\)/);
 assert.match(css,/html:has\(#pa-session-dialog\[open\]\)\{overflow:hidden\}/);
});
test('data and timeline use real existing session fields',()=>{
 for(const k of ['public_id','browser','device','country_code','source_label','source_medium','viewport','layout_version','started_at','last_seen_at','active_ms','page_views','click_count','event_count','sections','timeline'])assert.ok(record.includes("['"+k+"']"),k);
 assert.match(record,/foreach\(PP_ANALYTICS_SECTIONS/);
 assert.match(record,/Depth not measured/);
});
test('modal abort, stale response protection and keyboard navigation',()=>{
 assert.match(js,/request\?\.abort\(\)/);assert.match(js,/stamp===epoch/);assert.match(js,/opener\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(js,/ArrowLeft/);assert.match(js,/aria-selected/);assert.match(js,/searchParams\.set\('fragment','session'\)/);
 assert.match(js,/credentials:'same-origin',cache:'no-store'/);
});
