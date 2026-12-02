import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const w=read('partner-console/telegram-webhook.php'),ep=read('api/telegram/webhook.php'),n=read('partner-console/telegram-notifications.php'),tg=read('partner-console/telegram.php'),live=read('partner-console/live.php'),v=read('partner-console/telegram-view.php'),cli=read('dev/console-admin.php');
test('explicit HTTPS and secret gate before bounded input and durable acknowledgment',()=>{
 assert.ok(ep.includes('!pp_https()||!pp_tg_webhook_url()'));assert.ok(ep.includes('HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'));
 assert.ok(ep.includes('262145'));assert.ok(ep.includes('JSON_THROW_ON_ERROR|JSON_BIGINT_AS_STRING'));
 assert.ok(ep.indexOf('pp_tg_webhook_secret_ok')<ep.indexOf("file_get_contents('php://input'"));
 assert.ok(w.includes('hash_equals'));assert.ok(w.includes('hash(\'sha256\',$provided)'));
 assert.ok(w.includes('$db->commit();return $ok?200:400'));
 assert.ok(!ep.includes('pp_session_start('));assert.ok(!ep.includes('pp_tg_call('));
});
test('durable encrypted inbox across both transports, dedup and cursor commit order',()=>{
 assert.ok(w.includes('UNIQUE KEY tg_inbox_update(bot_id,update_id)'));assert.ok(w.includes('aes-256-gcm'));assert.ok(w.includes('pp_tg_inbox_aad'));
 assert.ok(w.includes('payload_cipher=NULL'));assert.ok(w.includes('INTERVAL 7 DAY'));assert.ok(w.includes('INTERVAL 10 MINUTE'));
 assert.ok(w.includes("state='uncertain'"));assert.ok(w.includes("state='processing'"));
 assert.ok(n.indexOf("pp_tg_inbox_enqueue($db,$current,$update,'polling')")<n.indexOf('SET poll_offset=?,poll_cursor_at'));
 assert.ok(n.includes("pp_tg_handle_update(PDO $db"));assert.ok(w.includes('pp_tg_handle_update($db,$token,$cfg,$u)'));
 assert.ok(w.includes('pp_tg_update_actor($cfg,$u)!==$row'));assert.ok(w.includes('authorization_changed'));
 assert.ok(w.includes("['message_id'=>$m['reply_to_message']['message_id']??null]"));
});
test('controlled switching uses same lock, verifies remote, preserves updates, avoids unrelated webhook',()=>{
 assert.ok(w.includes("GET_LOCK('pp_tg_connection_test',2)"));
 assert.ok(w.includes('An external webhook is registered'));
 assert.ok(w.indexOf("transport_mode='webhook',webhook_url=?")<w.indexOf("'setWebhook',['url'"));
 assert.ok(w.includes("'max_connections'=>1"));assert.equal((w.match(/'drop_pending_updates'=>false/g)||[]).length,2);
 assert.ok(w.includes('activation_unconfirmed'));assert.ok(w.includes('disconnect_unconfirmed'));
 assert.ok(tg.includes('Switch to Long Polling successfully'));assert.ok(tg.includes('pp_tg_save_locked'));
 assert.ok(n.includes("if($cfg['transport_mode']!=='polling')return 'webhook_selected'"));
 assert.ok(n.includes("$config['transport_mode']==='webhook'?'webhook':"));
 assert.ok(n.includes("$state='poll_ingest_error'"));assert.ok(n.indexOf("$state='poll_ingest_error'")<n.indexOf('$stats=pp_tg_inbox_tick($db)'));assert.ok(n.includes('pp_tg_inbox_tick($db)'));assert.ok(n.includes('pp_tg_cleanup_tick($db)'));
 assert.ok(n.includes('if($receive)pp_tg_sync_sessions($db)'));
});
test('admin security, safe status, migration and Linux worker',()=>{
 assert.ok(live.indexOf('pp_csrf_ok')<live.indexOf("case 'telegram_transport'"));
 assert.ok(live.indexOf("password_verify(pp_post('current')")<live.indexOf("pp_tg_transport_change($db,(int)$user['id'],pp_tg_revision($_POST['revision']??null),pp_post('transport'))"));
 const projection=tg.slice(tg.indexOf('function pp_tg_public'),tg.indexOf('function pp_tg_authorized_actor'));
 assert.ok(!projection.includes('webhook_secret'));assert.ok(!v.includes('webhook_secret_cipher'));
 assert.ok(v.includes('Production Webhook'));assert.ok(v.includes('Refresh transport health'));assert.ok(v.includes('Last accepted webhook'));
 assert.ok(cli.includes('pp_tg_webhook_migrate($db)'));assert.ok(cli.includes('14.3.007'));
 assert.match(read('dev/production/telegram-worker.service'), /^ExecStart=.*console-admin\.php telegram-worker\r?$/m);
 assert.ok(read('dev/production/telegram-tick.sh').includes('telegram-tick "$@"'));
});
