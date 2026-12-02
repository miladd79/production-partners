import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const d=read('partner-console/telegram-direct.php'),n=read('partner-console/telegram-notifications.php');
test('native persistent back keyboard coexists with inline callback on separate message',()=>{
 assert.ok(d.includes("'keyboard'=>[[['text'=>'← Back to notifications']]]"));
 assert.ok(d.includes("'resize_keyboard'=>true"));assert.ok(d.includes("'is_persistent'=>true"));
 assert.ok(d.includes("'one_time_keyboard'=>false"));assert.ok(d.includes("'reply_markup'=>pp_tg_back_keyboard()"));
 assert.ok(d.includes("'inline_keyboard'=>[[['text'=>'Back to notifications','callback_data'=>'back:'.$sessionId]]]]"));
 assert.ok(d.includes('pp_tg_show_back_keyboard($db,$token,$existing)'));
 assert.ok(d.includes('pp_tg_show_back_keyboard($db,$token,$session)'));
});
test('back keyboard is intercepted before reply checks and canonical message append',()=>{
 const handler=d.slice(d.indexOf('function pp_tg_admin_reply'),d.indexOf('function pp_tg_sync_sessions'));
 assert.ok(handler.includes('if(pp_tg_is_back_command($msg))'));
 assert.ok(handler.indexOf('if(pp_tg_is_back_command($msg))')<handler.indexOf('pp_tg_reply_matches'));
 assert.ok(handler.indexOf('if(pp_tg_is_back_command($msg))')<handler.indexOf('pp_chat_append'));
 assert.ok(handler.includes('pp_tg_exit_session($db,$token,$actor,(int)$cfg[\'revision\']);return;'));
 assert.ok(d.includes("['← Back to notifications','/back']"));
 assert.ok(handler.includes('$date<time()-600'));
});
test('explicit exits and stale session closure remove keyboard only for authorized actor',()=>{
 const remove=d.slice(d.indexOf('function pp_tg_remove_back_keyboard'),d.indexOf('function pp_tg_open_session'));
 assert.ok(remove.includes("in_array($actor,$cfg['ids'],true)"));
 assert.ok(remove.includes('pp_tg_active_session($db,$actor,$revision)'));
 assert.ok(remove.includes("'remove_keyboard'=>true"));
 assert.ok(remove.includes('pp_tg_close_session($db,$actor)'));
 assert.ok(n.includes('pp_tg_back($db,$token,$actor'));
 assert.ok(n.includes('pp_tg_exit_session($db,$token,$actor'));
 assert.ok(n.includes('pp_tg_remove_back_keyboard($db,$token,(string)$expiredSession[\'recipient\']'));
 assert.ok(!d.includes('DELETE FROM chat_messages'));assert.ok(!d.includes("'deleteMessage'"));
});
