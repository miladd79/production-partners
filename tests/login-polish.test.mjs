import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const live=read('partner-console/live.php'),css=read('partner-console/login.css'),shared=read('assets/css/brand-logo.css'),workspace=read('partner-console/workspace-view.php'),header=read('components/header.php'),main=read('assets/css/main.css'),logo=read('partner-console/brand.svg');
test('login retains native POST, CSRF fields, autocomplete and flash',()=>{
 const login=live.slice(live.indexOf('<main class="login">'),live.indexOf('</main>',live.indexOf('<main class="login">')));
 assert.match(login,/form method="post" action="\/partner-console\//);
 assert.ok(login.includes("pp_fields('login')"));
 assert.ok(login.includes('autocomplete="username"')&&login.includes('autocomplete="current-password"'));
 assert.ok(login.includes('role="status"')&&login.includes('pp_e($flash)'));
 assert.ok(!login.includes('blueprint.svg')&&!login.includes('/ 01'));
 assert.ok(login.includes("readfile(__DIR__.'/brand.svg')"));
});
test('login uses shared header keyframes, respects reduced motion and natural overflow',()=>{
 assert.match(live,/href="\/assets\/css\/brand-logo.css\?v=13.7.3"/);
 for(const key of ['pp-logo-frame','pp-logo-fill']){assert.ok(css.includes(key+' 3s ease-out infinite'));assert.ok(shared.includes('@keyframes '+key));assert.ok(logo.includes(key==='pp-logo-frame'?'pp-logo-frame':'pp-logo-draw'));}
 assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(css,/min-height:100dvh/);
 assert.ok(!/overflow\s*:\s*hidden|height\s*:\s*540px/.test(css));
 assert.match(css,/max-width:850px/);
});
test('workspace no longer presents implementation phase labels',()=>{
 assert.doesNotMatch(workspace,/Phase\s+\d/);
 assert.ok(workspace.includes('<h2>Quick access</h2>'));
});
test('reviews link and expanded responsive desktop spacing',()=>{
 assert.ok(header.includes('<a href="#testimonials">Google Reviews</a>'));
 assert.ok(main.includes('gap:clamp(18px,2.1vw,34px)'));
});
