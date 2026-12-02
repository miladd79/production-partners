import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const n=read('partner-console/telegram-notifications.php'),d=read('partner-console/telegram-direct.php'),chat=read('partner-console/chat.php'),api=read('api/chat/index.php'),admin=read('partner-console/chat-api.php'),js=read('assets/js/chat-notification.js'),widget=read('assets/js/live-chat.js'),index=read('index.php'),live=read('partner-console/live.php');
test('notification contains no text, captions or files; two buttons and presence at delivery',()=>{
 const payload=n.slice(n.indexOf('function pp_tg_notification_payload'),n.indexOf('function pp_tg_finish'));
 assert.ok(payload.includes('🔔 New website conversation'));assert.ok(payload.includes('pp_chat_presence($c)'));
 assert.ok(payload.includes('Last seen: '));assert.ok(payload.includes('Unread messages: '));
 assert.ok(!payload.includes('$message'));assert.ok(!payload.includes('caption'));
 assert.equal((payload.match(/'text'=>'(?:Reply to message|View in Partner Console)'/g)||[]).length,2);
 assert.ok(!payload.includes('Conversation status'));assert.ok(n.includes("SELECT read_at FROM chat_messages"));
 assert.ok(n.includes("config/site.php"));assert.ok(n.includes('PP_TELEGRAM_CONSOLE_ORIGIN'));
 assert.ok(n.includes("reference='.rawurlencode($reference)"));
});
test('registration does not send an alert; first visitor message can trigger new-conversation preference',()=>{
 assert.ok(!chat.includes('if($inserted)pp_tg_enqueue'));assert.ok(chat.includes("if($sender==='visitor')pp_tg_enqueue"));
 assert.ok(n.includes("sender='visitor'"));assert.ok(n.includes("$kind='new'"));assert.ok(n.includes("result_code='registration_only'"));
 assert.ok(d.includes("pp_tg_excerpt($s['name'],120)"));assert.ok(!d.includes("'visitor'=>'Visitor'"));
});
test('new-message watermark is scoped, authenticated, and independent of read receipts',()=>{
 assert.ok(chat.includes("sender IN ('admin','system')"));assert.ok(chat.includes("m.sender='visitor'"));
 assert.ok(api.includes("pp_chat_latest_incoming($db,(int)$c['id'])"));
 assert.ok(admin.indexOf('if(!$user)')<admin.indexOf("==='notification'"));
 assert.ok(admin.includes("['latest_incoming'=>pp_chat_latest_incoming($db),'unread'"));
 assert.ok(widget.includes('incoming(c.latest_incoming)'));assert.ok(widget.includes('incoming(data.latest_incoming)'));
 assert.ok(index.includes('chat-notification.js?v=14.3.6.1'));assert.ok(live.includes('chat-notification.js?v=14.3.6.1'));
});
test('tracker suppresses initial history, duplicates, regressions and invalid IDs without integer precision loss',()=>{
 const w={addEventListener(){}};w.top=w;w.self=w;
 const doc={title:'Test',documentElement:{dataset:{}},addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];}};
 new Function('window','document','location','navigator','fetch',js)(w,doc,{pathname:'/'},{},async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}));
 let sounds=0;const observe=w.PPChatNotification.tracker(()=>sounds++);
 assert.equal(observe('50'),false);assert.equal(observe('50'),false);assert.equal(observe('49'),false);assert.equal(observe(null),false);
 assert.equal(observe('51'),true);assert.equal(observe('51'),false);assert.equal(observe('0'),false);
 assert.equal(observe('9007199254740993'),true);assert.equal(observe('9007199254740994'),true);assert.equal(sounds,3);
 assert.ok(js.includes('context.resume()'));assert.ok(js.includes('gain.gain.value=.65'));assert.ok(js.includes('mode=notification'));
 assert.ok(js.includes('document.hidden'));new Function(widget);
});
