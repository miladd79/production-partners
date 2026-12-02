import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const api=read('api/inquiries/index.php'),server=read('partner-console/funnel.php'),collector=read('assets/js/analytics.js'),form=read('assets/js/project-handoff.js'),live=read('partner-console/live.php'),view=read('partner-console/funnel-view.php'),router=read('partner-console/workspace.js'),workspace=read('partner-console/workspace-view.php'),analytics=read('partner-console/analytics.php');
test('server confirmation only after new successful inquiry; analytics failure isolated',()=>{
 assert.ok(api.indexOf('$result=pp_inquiry_create')<api.indexOf("if($result['created']&&isset($input['analytics_context']))"));
 assert.match(api,/try\{pp_funnel_record/);assert.match(api,/catch\(Throwable \$analyticsError\)/);
 assert.match(server,/event_type='page_view' AND e\.page_key=\?/);
 assert.match(server,/withdrawn_at IS NULL AND expires_at>UTC_TIMESTAMP\(\) FOR UPDATE/);
 assert.match(server,/HTTP_SEC_GPC/);assert.match(server,/event_count'\]>=10000/);
 assert.match(server,/'conversion','project-handoff','step4'/);
 assert.ok(!analytics.match(/const PP_ANALYTICS_TYPES=.*'conversion'/));
});
test('no additional raw form data, preview or new tracking stream',()=>{
 assert.match(form,/window\.PPInquiryAnalytics\?\.context\(\)/);
 assert.match(form,/if\(html\.dataset\.heatmapPreview!=='1'\)window\.PPInquiryAnalytics\?\.step\(step\)/);
 assert.match(collector,/active&&enabled&&!optedOut&&token&&page\?\{token,page\}:null/);
 assert.match(collector,/enqueue\('state',el\)/);
 assert.ok(!server.includes('CREATE TABLE')&&!server.includes('ALTER TABLE')&&!server.includes('request_key')&&!server.includes('public_reference'));
});
test('cohort dedup, nested milestones, independent CRM count',()=>{
 assert.match(server,/GROUP BY s\.id,s\.device,s\.source_label/);
 assert.match(server,/SUM\(GREATEST\(q\.reached,q\.started,q\.reviewed,q\.completed\)\)/);
 assert.match(server,/SUM\(CASE WHEN q\.verified>0 THEN 1 ELSE 0 END\)/);
 assert.match(server,/FROM project_inquiries"\.\$crmWhere/);
 assert.match(view,/CRM inquiries and tracked sessions are separate cohorts/);
});
test('existing authenticated AJAX workspace and automatic filters',()=>{
 assert.match(live,/\$user && \$page==='funnel' && !\(int\)\$user\['must_change_password'\]/);
 assert.match(workspace,/require __DIR__\.'\/funnel-view\.php'/);
 assert.match(router,/\.crm-filters,\.fn-filter/);
 assert.ok(!view.includes('<iframe'));
});

test('active consent and actual state transitions; no repeated event for same observed state',()=>{
 const code=collector.slice(collector.indexOf(' window.PPInquiryAnalytics=Object.freeze('),collector.indexOf(' function geometryKey('));
 const window={},el={id:'project-handoff'},events=[],states=new Map(),reached=new Set();
 let current='step2';
 const build=new Function('window','document','reached','states','enqueue','flush','state', 'let active=true,enabled=true,optedOut=false,token="token",page="page";const visible=()=>true,viewport=()=>"desktop",theme=()=>"dark";'+code+'\nreturn {disable(){active=false},optout(){optedOut=true}};');
 const control=build(window,{getElementById:()=>el},reached,states,(type)=>events.push(type),()=>{},()=>current);
 assert.deepEqual(window.PPInquiryAnalytics.context(),{token:'token',page:'page'});
 window.PPInquiryAnalytics.step(2);window.PPInquiryAnalytics.step(2);
 assert.deepEqual(events,['reach','state']);
 current='step3';window.PPInquiryAnalytics.step(3);assert.deepEqual(events,['reach','state','state']);
 window.PPInquiryAnalytics.step(4);assert.equal(events.length,3);
 control.optout();assert.equal(window.PPInquiryAnalytics.context(),null);current='step4';window.PPInquiryAnalytics.step(4);assert.equal(events.length,3);
 control.disable();assert.equal(window.PPInquiryAnalytics.context(),null);
});
