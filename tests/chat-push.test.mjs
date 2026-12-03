import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=read('partner-console/chat-push.php'),visitor=read('api/chat/index.php'),admin=read('partner-console/chat-api.php'),js=read('assets/js/chat-notification.js'),widget=read('assets/js/live-chat.js'),sw=read('chat-push-sw.js'),settings=read('partner-console/settings-view.php'),controls=read('components/chat-notification-preferences.php'),cli=read('dev/console-admin.php'),ps=read('dev/console-local.ps1');
test('hidden landing uses summary only, no false presence or read receipts',()=>{
 assert.ok(widget.includes('const summary=!opened||document.hidden'));assert.ok(widget.includes('document.hidden?10000:opened?3500'));
 assert.ok(widget.includes("if(!document.hidden)options.headers['X-PP-Chat-Presence']='1'"));
 assert.ok(widget.includes('||document.hidden||!document.hasFocus()'));
 assert.ok(js.includes('document.hidden?10000:4000'));assert.ok(js.includes('setUnread(data.unread)'));
 assert.ok(!js.includes("context.state!=='running'||!buffer||document.hidden"));
 new Function(js);new Function(widget);
});
test('subscription endpoints bind to cookie conversation or live authenticated admin session',()=>{
 assert.ok(visitor.includes("pp_push_manage($db,'visitor',(int)$c['id'],pp_chat_input())"));
 assert.ok(admin.includes("pp_push_manage($db,'admin',(int)$user['session_id'],$in)"));
 assert.ok(admin.indexOf('pp_csrf_ok')<admin.indexOf('pp_push_manage'));
 assert.ok(core.includes("scope=? AND $column=?"));assert.ok(core.includes('hash_equals'));
 assert.ok(core.includes('s.last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE)'));
 assert.ok(core.includes('FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE'));
 assert.ok(core.includes("if($action==='check')"));
});
test('private VAPID runtime, strict endpoint allowlist, short TTL and no PII',()=>{
 assert.ok(core.includes('PP_PUSH_RUNTIME'));assert.ok(core.includes('realpath(dirname(__DIR__))'));assert.ok(core.includes("'/vapid.json'"));
 assert.ok(core.includes('fcm.googleapis.com'));assert.ok(core.includes('updates.push.services.mozilla.com'));assert.ok(core.includes('web.push.apple.com'));
 assert.ok(core.includes("'allow_redirects'=>false"));assert.ok(core.includes("'TTL'=>60"));assert.ok(core.includes('sendOneNotification'));
 const payload=core.slice(core.indexOf('$payload=json_encode'),core.indexOf('$report=$sender'));for(const field of ['body','name','email','phone','content'])assert.ok(!payload.includes(field));
 assert.ok(sw.includes('You have a new chat message.'));assert.ok(!sw.includes("addEventListener('fetch'"));
 assert.ok(sw.includes('notificationclick'));assert.ok(sw.includes('self.clients.openWindow'));assert.ok(core.includes('isSubscriptionExpired'));
 assert.ok(ps.includes('production-partners-push-runtime'));assert.ok(ps.includes('PushSetup'));assert.ok(cli.includes('pp_push_migrate($db)'));
});
test('settings controls, gesture permissions, cross-tab deduplication and scoped worker',()=>{
 assert.ok(settings.includes('tab=notifications'));for(const key of ['sound','background','title'])assert.ok(controls.includes('data-pn-pref="'+key+'"'));
 assert.ok(js.includes('Notification.requestPermission()'));assert.ok(js.includes('userVisibleOnly:true'));assert.ok(js.includes('sub.unsubscribe()'));
 assert.ok(js.includes("workerScope=admin?'/partner-console/':'/'"));assert.ok(js.includes('Another service worker already owns this scope'));
 assert.ok(js.includes('navigator.locks.request'));assert.ok(js.includes("source!=='push'"));assert.ok(js.includes('localStorage.setItem(key,id)'));
 assert.ok(js.includes('baseTitle'));assert.ok(js.includes("action:'check'"));
});

test('visitor defaults ignore saved opt-outs and provision push after permission and registration',async()=>{
 const markup=read('components/live-chat.php');
 assert.doesNotMatch(markup,/data-pn-|chat-notification-preferences\.php/);
 const document={title:'Landing',hidden:false,documentElement:{dataset:{}},addEventListener(){}};
 const window={isSecureContext:true,PushManager:class {},addEventListener(){}};window.top=window;window.self=window;
 let prompts=0,resolvePermission,subscription=null,worker=null,shown=0;
 class Notification {
  static permission='default';
  static requestPermission(){prompts++;return new Promise(resolve=>{resolvePermission=resolve;});}
 }
 const calls=[];
 const serviceWorker={
  addEventListener(){},
  getRegistration:async()=>worker,
  register:async(path,{scope})=>{
   assert.equal(path,'/chat-push-sw.js');assert.equal(scope,'/');
   worker={active:{},pushManager:{
    getSubscription:async()=>subscription,
    subscribe:async options=>{
     assert.equal(options.userVisibleOnly,true);
     subscription={options,toJSON:()=>({endpoint:'https://example.invalid/fixture'})};
     return subscription;
    }
   },showNotification:async()=>{shown++;}};
   return worker;
  }
 };
 const fetch=async(url,options)=>{
  if(url.includes('.mp3'))return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};
  calls.push(options.method==='POST'?JSON.parse(options.body).action:'status');
  return {ok:true,json:async()=>({available:true,public_key:'AQ'})};
 };
 const storage={getItem:()=>JSON.stringify({sound:false,background:false,title:false,desktop:false}),setItem(){}};
 new Function('window','document','location','navigator','localStorage','fetch','Notification',js)(
  window,document,{pathname:'/'},{serviceWorker},storage,fetch,Notification);
 const controller=window.PPChatNotification;
 assert.equal(controller.background(),true);
 controller.setUnread(2);
 assert.equal(document.title,'(2) Landing');
 assert.equal(prompts,0);
 controller.requestVisitorDesktop();
 controller.requestVisitorDesktop();
 assert.equal(prompts,1);
 Notification.permission='granted';
 resolvePermission('granted');
 await new Promise(setImmediate);
 assert.deepEqual(calls,[]);
 controller.setActive(true);
 await new Promise(setImmediate);
 assert.deepEqual(calls,['status','subscribe']);
 document.hidden=true;
 controller.observe('10');controller.observe('11');
 assert.equal(shown,0,'polling does not duplicate working Web Push');
});
