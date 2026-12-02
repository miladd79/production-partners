import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const router=read('partner-console/workspace.js'),server=read('partner-console/live.php'),view=read('partner-console/workspace-view.php'),crm=read('partner-console/inquiry-dialog.js'),session=read('partner-console/session-dialog.js'),heat=read('partner-console/heatmap-live.js'),theme=read('partner-console/settings.js');
test('same shared authenticated workspace view, no private caching',()=>{
 assert.match(server,/HTTP_X_PP_WORKSPACE/);
 assert.match(server,/if\(\$workspaceRequest\)\{\s*if\(!\$user\)\{http_response_code\(401\)/);
 assert.match(server,/header\('Cache-Control: no-store'\)/);
 assert.match(server,/header\('Vary: X-PP-Workspace'\)/);
 assert.equal(server.split("require __DIR__.'/workspace-view.php'").length-1,2);
 for(const part of ['settings-view.php','inquiry-view.php','analytics-view.php','heatmap-view.php'])assert.ok(view.includes(part));
 assert.match(server,/session_write_close\(\);\s*header\('Content-Type: application\/json/);
});
test('persistent sidebar and top bar, authenticated partial GET and latest request wins',()=>{
 assert.match(router,/root\.replaceWith\(next\)/);
 assert.ok(!router.includes('shell.replaceWith')&&!crm.includes("'.live-side']"));
 assert.match(router,/'X-PP-Workspace':'1'/);
 assert.match(router,/credentials:'same-origin',cache:'no-store'/);
 assert.match(router,/request\.abort\(\)/);
 assert.match(router,/stamp!==epoch/);
 assert.match(router,/controller\.signal\.aborted/);
 assert.match(router,/response\.status===401\|\|response\.status===403/);
});
test('history contains URL and scroll only; no replay of writes',()=>{
 assert.match(router,/history\.pushState\(\{ppWorkspace:true,y\}/);
 assert.match(router,/history\.replaceState\(\{ppWorkspace:true,y\}/);
 assert.match(router,/mutation\?'replace':kind/);
 assert.match(router,/addEventListener\('popstate'/);
 assert.ok(!router.includes('localStorage')&&!router.includes('sessionStorage'));
});
test('filters and search update automatically with same-origin form actions',()=>{
 assert.match(router,/addEventListener\('change'/);
 assert.match(router,/field\.tagName!=='SELECT'/);
 assert.match(router,/350\)/);
 assert.match(router,/e\.isComposing/);
 assert.match(router,/new FormData\(form\)/);
 assert.match(router,/form\.getAttribute\('action'\)/);
 assert.ok(!router.includes('form.action'));
 assert.match(theme,/form\.getAttribute\('action'\)/);
});
test('mutation allowlist, native security actions, no automatic write retries',()=>{
 const safe=router.match(/const safeWrites=new Set\((.*?)\);/)[1];
 for(const action of ['profile','profile_confirm','profile_cancel','revoke','inquiry_status','inquiry_note'])assert.ok(safe.includes("'"+action+"'"));
 for(const action of ['logout','login','password','inquiry_export','theme'])assert.ok(!safe.includes("'"+action+"'"));
 assert.match(server,/pp_csrf_ok\(\$_POST\['csrf'\]/);
 assert.match(server,/\$workspaceRequest&&!in_array\(\$action/);
 assert.match(router,/mutation\?\(\)=>navigate\(committed,\{kind:'replace'\}\)/);
});
test('page-scoped controller cleanup and no duplicate document listeners',()=>{
 assert.match(crm,/window\.PPConsoleInquiry=function/);
 assert.match(session,/window\.PPConsoleSession=function/);
 assert.match(heat,/window\.PPConsoleHeatmap=function/);
 assert.match(crm,/refreshController\.abort\(\)/);
 assert.match(crm,/disposed\|\|!dialog\.isConnected/);
 assert.match(session,/return \(\)=>\{epoch\+\+;request\?\.abort/);
 assert.match(heat,/observer\?\.disconnect\(\)/);
 assert.match(heat,/disposed\|\|!root\.isConnected/);
 assert.match(router,/dispose\?\.\(\);dispose=null;root\.replaceWith/);
 assert.ok(!crm.includes("document.addEventListener('click'")&&!session.includes("document.addEventListener('click'"));
});
