import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('remove verbose setup and reporting copy without deleting metrics or actions',()=>{
 const analytics=read('partner-console/analytics-view.php'),funnel=read('partner-console/funnel-view.php'),telegram=read('partner-console/telegram-view.php');
 for(const phrase of ['Automatic local test collection','Pseudonymous session activity','90-day retention policy','sessions with at least one split-stage reach event as their denominator','pa-intro card'])assert.ok(!analytics.includes(phrase));
 assert.ok(analytics.includes('$n/$denominator'));assert.ok(analytics.includes("$r['split_sessions']"));assert.ok(analytics.includes('Test data'));assert.ok(analytics.includes('Analytics collection disabled.'));
 assert.ok(!funnel.includes('How these numbers are calculated'));assert.ok(funnel.includes('CRM inquiries and tracked sessions are separate cohorts'));assert.ok(funnel.includes('pp_funnel_pct'));
 assert.ok(!telegram.includes('Setup checklist'));assert.ok(!telegram.includes('pp-tg-step'));assert.ok(telegram.includes('Test saved connection'));assert.ok(telegram.includes('Apply connection method'));assert.ok(telegram.includes('Verify your privacy notice'));
});
test('header hides redundant identity and sound text while keeping an accessible icon',()=>{
 const live=read('partner-console/live.php'),js=read('assets/js/chat-notification.js'),css=read('assets/css/chat-notification.css');
 assert.ok(!live.includes('<span class="account">'));assert.ok(!live.includes('data-pp-mobile-account'));
 assert.equal((live.match(/class="btn pn-audio pn-audio-icon"/g)||[]).length,2);
 assert.ok(!js.includes('Sound ready'));assert.ok(js.includes("n.setAttribute('aria-label',label)"));assert.ok(js.includes('context.resume()'));assert.ok(css.includes('.pn-audio-icon[data-ready=true]'));
});
