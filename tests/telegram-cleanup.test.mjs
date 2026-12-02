import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const d=read('partner-console/telegram-direct.php'),n=read('partner-console/telegram-notifications.php'),q=read('partner-console/telegram-cleanup.php'),t=read('partner-console/telegram.php'),live=read('partner-console/live.php'),v=read('partner-console/telegram-view.php'),cli=read('dev/console-admin.php');
test('durable deletion ledger has no canonical message cascade or customer payload',()=>{
 assert.ok(q.includes('UNIQUE KEY tg_cleanup_message(bot_id,recipient,message_id)'));assert.ok(!q.includes('FOREIGN KEY'));
 assert.ok(!q.includes('token_cipher TEXT'));assert.ok(q.includes('14.3.006'));assert.ok(cli.includes('pp_tg_cleanup_migrate($db)'));
 assert.ok(q.includes('s.revision=?'));assert.ok(q.includes('m.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 47 HOUR)'));
 assert.ok(d.includes("pp_tg_cleanup_record($db,$token,$session['id'],$session['recipient'],$id"));
 assert.ok(d.includes("pp_tg_cleanup_record($db,$token,$s['id'],$actor,$mid,$msg['date'])"));
});
test('close or expiry releases only authorized bot chat temporary messages; notifications protected',()=>{
 assert.ok(q.includes('q.bot_id=? AND q.recipient=?'));assert.ok(q.includes('(s.id IS NULL OR s.closed_at IS NOT NULL)'));
 assert.ok(q.includes("state='sent' LIMIT 1"));assert.ok(q.includes('protected_alert'));
 assert.ok(q.includes("in_array($actor,$fresh['ids'],true)"));assert.ok(q.includes("pp_tg_call($token,'deleteMessages',['chat_id'=>$actor"));
 assert.ok(t.includes("['answerCallbackQuery','deleteMessages','setWebhook','deleteWebhook']"));
 assert.ok(!q.includes('DELETE FROM chat_messages'));assert.ok(!q.includes('DELETE FROM chat_conversations'));assert.ok(!q.includes('DELETE FROM telegram_outbox'));
 assert.ok(n.includes('pp_tg_cleanup_tick($db)'));assert.ok(d.includes('pp_tg_exit_session'));assert.ok(d.includes('pp_tg_close_session($db,$actor)'));
});
test('bounded retry, expiry and recovery after worker restart; dashboard reports limits',()=>{
 assert.ok(q.includes('INTERVAL 2875 MINUTE'));assert.ok(q.includes('attempts>=6'));
 assert.ok(q.includes('batch_rejected'));assert.ok(q.includes('retry_after'));assert.ok(q.includes('INTERVAL 7 DAY'));
 assert.ok(q.indexOf('attempts=attempts+1')<q.indexOf("pp_tg_call($token,'deleteMessages'"));
 assert.ok(n.includes('!pp_tg_cleanup_ready($db)'));assert.ok(live.includes('cleanupQueue'));
 assert.ok(v.includes('Pending cleanup'));assert.ok(v.includes('Deleted / already absent'));
});
