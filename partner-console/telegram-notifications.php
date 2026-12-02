<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
require_once __DIR__.'/telegram.php';
require_once __DIR__.'/telegram-direct.php';
require_once __DIR__.'/telegram-webhook.php';

function pp_tg_notifications_migrate(PDO $db): void {
    $db->exec("ALTER TABLE telegram_integration ADD COLUMN IF NOT EXISTS notifications_enabled TINYINT NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS poll_offset BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS worker_seen_at DATETIME NULL, ADD COLUMN IF NOT EXISTS worker_state VARCHAR(32) NULL");
    $db->exec("ALTER TABLE chat_conversations ADD COLUMN IF NOT EXISTS telegram_notice TINYINT NOT NULL DEFAULT 0");
    $db->exec("CREATE TABLE IF NOT EXISTS telegram_outbox (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        conversation_id BIGINT UNSIGNED NOT NULL, message_id BIGINT UNSIGNED NULL,
        event_key VARCHAR(48) CHARACTER SET ascii NOT NULL, recipient VARCHAR(16) CHARACTER SET ascii NOT NULL,
        revision INT UNSIGNED NOT NULL, kind ENUM('new','text','image','voice') NOT NULL,
        state ENUM('queued','sending','sent','failed','uncertain','cancelled') NOT NULL DEFAULT 'queued',
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0, available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, finished_at DATETIME NULL,
        telegram_message_id VARCHAR(20) NULL, result_code VARCHAR(32) NULL,
        UNIQUE KEY tg_event_recipient(event_key,recipient,revision), INDEX tg_pending(state,available_at,id),
        INDEX tg_callback(recipient,telegram_message_id),
        FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
        FOREIGN KEY(message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.003']);
}
function pp_tg_notifications_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.3.003'])->fetchColumn();
}
function pp_tg_pref(array $cfg,string $kind): bool {
    if(empty($cfg['notifications_enabled'])||empty($cfg['token_cipher']))return false;
    return match($kind){'new'=>!empty($cfg['notify_new']),'text'=>!empty($cfg['notify_messages']),'image','voice'=>!empty($cfg['notify_media']),default=>false};
}
// Called inside the existing chat transaction. A queue fault is isolated by a savepoint.
// No Telegram request runs in the landing or chat API.
function pp_tg_enqueue(PDO $db,int $conversation,?string $message,string $kind): void {
    if(!$db->inTransaction())throw new LogicException('Notification enqueue requires chat transaction.');
    $db->exec('SAVEPOINT pp_tg_enqueue');
    try{
        if(pp_tg_notifications_ready($db)){
            $cfg=pp_tg_config($db);
            if($message!==null&&!empty($cfg['notify_new'])&&(int)pp_query($db,"SELECT COUNT(*) FROM chat_messages WHERE conversation_id=? AND sender='visitor'",[$conversation])->fetchColumn()===1)$kind='new';
            if(pp_tg_pref($cfg,$kind)&&$cfg['ids']&&(int)pp_query($db,'SELECT telegram_notice FROM chat_conversations WHERE id=?',[$conversation])->fetchColumn()===1){
                $key=$message===null?'new:'.$conversation:'message:'.$message;
                foreach($cfg['ids'] as $id)pp_query($db,'INSERT IGNORE INTO telegram_outbox(conversation_id,message_id,event_key,recipient,revision,kind) VALUES (?,?,?,?,?,?)',[$conversation,$message,$key,$id,$cfg['revision'],$kind]);
            }
        }
        $db->exec('RELEASE SAVEPOINT pp_tg_enqueue');
    }catch(Throwable $e){
        if(!$db->inTransaction())throw $e;
        $db->exec('ROLLBACK TO SAVEPOINT pp_tg_enqueue');$db->exec('RELEASE SAVEPOINT pp_tg_enqueue');
        error_log('Telegram enqueue failed: '.get_class($e));
    }
}
function pp_tg_console_url(string $reference): ?string {
    $site=require dirname(__DIR__).'/config/site.php';
    $origin=rtrim(pp_env('PP_TELEGRAM_CONSOLE_ORIGIN',(string)($site['home']??'')),'/');
    // Configured site origin or explicit deployment override; never trust request Host.
    if(!preg_match('~\Ahttps://[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::[0-9]{1,5})?\z~',$origin))return null;
    return $origin.'/partner-console/?page=chat&reference='.rawurlencode($reference);
}
function pp_tg_excerpt(string $text,int $limit=400): string {
    $text=trim($text);if(preg_match('/\A.{0,'.$limit.'}/us',$text,$m)!==1)return '';
    return $m[0].(strlen($m[0])<strlen($text)?'…':'');
}
function pp_tg_notification_payload(array $job,array $c): array {
    $ref=$c['public_id'];$name=preg_replace('/[\r\n\t]+/u',' ',pp_tg_excerpt($c['name'],120));
    $presence=pp_chat_presence($c);
    $status=$presence['online']?'🟢 Online':'⚪ Offline';
    $text="🔔 New website conversation\n\nName: ".$name."\nEmail: ".$c['email']."\nPhone: ".$c['phone']."\nStatus: ".$status;
    if(!$presence['online']&&$presence['last_seen_at'])$text.="\nLast seen: ".pp_date(gmdate('Y-m-d H:i:s',strtotime($presence['last_seen_at'])))." (Toronto)";
    $text.="\nUnread messages: ".(int)$c['unread_admin']."\nReference: ".$ref;
    $url=pp_tg_console_url($ref);
    if(!$url)throw new DomainException('Configure a valid HTTPS Partner Console origin.');
    return ['chat_id'=>$job['recipient'],'text'=>$text,'link_preview_options'=>['is_disabled'=>true],'reply_markup'=>['inline_keyboard'=>[
        [['text'=>'Reply to message','callback_data'=>'reply:'.$ref]],
        [['text'=>'View in Partner Console','url'=>$url]]
    ]]];
}
function pp_tg_finish(PDO $db,int $id,string $state,string $code,?string $messageId=null): void {
    pp_query($db,'UPDATE telegram_outbox SET state=?,result_code=?,telegram_message_id=?,finished_at=UTC_TIMESTAMP() WHERE id=? AND state=\'sending\'',[$state,$code,$messageId,$id]);
}
function pp_tg_dispatch(PDO $db,int $limit=4): array {
    $stats=['sent'=>0,'failed'=>0,'uncertain'=>0,'cancelled'=>0,'retry'=>0];
    // A previous crashed process may have sent a message: never blindly retry it.
    $db->exec("UPDATE telegram_outbox SET state='uncertain',result_code='interrupted',finished_at=UTC_TIMESTAMP() WHERE state='sending'");
    $db->exec("UPDATE telegram_outbox SET state='cancelled',result_code='stale',finished_at=UTC_TIMESTAMP() WHERE state='queued' AND created_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE)");
    // Old registration-only jobs must not send an alert before any visitor message.
    $db->exec("UPDATE telegram_outbox SET state='cancelled',result_code='registration_only',finished_at=UTC_TIMESTAMP() WHERE state='queued' AND message_id IS NULL");
    $ids=pp_query($db,"SELECT o.id FROM telegram_outbox o WHERE o.state='queued' AND o.available_at<=UTC_TIMESTAMP() AND (o.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM telegram_reply_sessions s WHERE s.recipient=o.recipient AND s.revision=o.revision AND s.conversation_id=o.conversation_id AND s.closed_at IS NULL AND s.expires_at>UTC_TIMESTAMP())) ORDER BY o.id LIMIT ".max(1,min(20,$limit)))->fetchAll(PDO::FETCH_COLUMN);
    foreach($ids as $id){
        $job=pp_query($db,'SELECT * FROM telegram_outbox WHERE id=? AND state=\'queued\'',[$id])->fetch();if(!$job)continue;
        $cfg=pp_tg_config($db);
        $c=pp_query($db,"SELECT * FROM chat_conversations WHERE id=? AND telegram_notice=1 AND status<>'resolved' AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)",[$job['conversation_id']])->fetch();
        $message=$job['message_id']===null?null:pp_query($db,"SELECT read_at FROM chat_messages WHERE id=? AND conversation_id=? AND sender='visitor'",[$job['message_id'],$job['conversation_id']])->fetch();
        if(!$c||($job['message_id']!==null&&(!$message||$message['read_at']!==null))||!pp_tg_pref($cfg,$job['kind'])||(int)$cfg['revision']!==(int)$job['revision']||!in_array($job['recipient'],$cfg['ids'],true)){
            pp_query($db,"UPDATE telegram_outbox SET state='cancelled',result_code='no_longer_eligible',finished_at=UTC_TIMESTAMP() WHERE id=? AND state='queued'",[$id]);$stats['cancelled']++;continue;
        }
        if($cfg['check_state']==='checking')continue;
        if(!pp_query($db,"UPDATE telegram_outbox SET state='sending',attempts=attempts+1 WHERE id=? AND state='queued'",[$id])->rowCount())continue;
        try{
            $token=pp_tg_decrypt($cfg['token_cipher']);
            // Revalidate revision immediately before network I/O; in-flight messages cannot be recalled.
            if((int)pp_query($db,'SELECT revision FROM telegram_integration WHERE id=1')->fetchColumn()!==(int)$job['revision']||!pp_query($db,"SELECT id FROM chat_conversations WHERE id=? AND status<>'resolved' AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)",[$job['conversation_id']])->fetchColumn()){pp_tg_finish($db,(int)$id,'cancelled','settings_changed');$stats['cancelled']++;continue;}
            $result=pp_tg_call($token,'sendMessage',pp_tg_notification_payload($job,$c));
            $delivery=pp_tg_delivery_result($job['recipient'],$result);
            if($delivery['state']==='connected'){pp_tg_finish($db,(int)$id,'sent','ok',(string)$result['result']['message_id']);$stats['sent']++;}
            elseif(($result['state']??null)==='rate_limited'&&(int)$job['attempts']<2){
                $delay=max(30,min(600,(int)($result['retry_after']??60)));
                pp_query($db,"UPDATE telegram_outbox SET state='queued',available_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL ".$delay." SECOND),result_code='rate_limited' WHERE id=? AND state='sending'",[$id]);$stats['retry']++;
                break;
            }else{
                $code=$result['state']??'invalid_response';
                $state=in_array($code,['invalid_token','not_reachable','request_rejected','rate_limited','curl_missing'],true)?'failed':'uncertain';
                pp_tg_finish($db,(int)$id,$state,$code);$stats[$state]++;
                if(in_array($code,['invalid_token','network_error','curl_missing'],true))break;
            }
        }catch(Throwable $e){pp_tg_finish($db,(int)$id,'uncertain','runtime_error');$stats['uncertain']++;break;}
    }
    return $stats;
}
// Poll only a dedicated bot, explicitly enabled by the worker command. No webhook changes.
function pp_tg_handle_update(PDO $db,string $token,array $cfg,array $update): void {
    if(!pp_tg_update_actor($cfg,$update))return;
        $cb=$update['callback_query']??null;
        if(is_array($cb)){
            $qid=$cb['id']??null;if(!is_string($qid)||strlen($qid)>128)return;
            $actor=pp_tg_authorized_actor($cfg['ids'],$cb['from']??[],$cb['message']['chat']??[]);
            $answer='Access unavailable.';
            if($actor&&is_string($cb['data']??null)&&preg_match('/\Astatus:([a-f0-9]{24})\z/',$cb['data'],$m)){
                $messageId=$cb['message']['message_id']??null;
                $row=pp_query($db,"SELECT c.status,c.visitor_last_seen_at,c.updated_at FROM telegram_outbox o JOIN chat_conversations c ON c.id=o.conversation_id WHERE o.recipient=? AND o.telegram_message_id=? AND o.revision=? AND o.state='sent' AND c.public_id=?",[$actor,(string)$messageId,$cfg['revision'],$m[1]])->fetch();
                if($row&&$row['status']!=='resolved'&&strtotime($row['updated_at'].' UTC')>time()-864000){
                    $answer=pp_chat_presence($row)['online']?'Visitor online. Open Partner Console to reply.':'Visitor offline. Open Partner Console to reply.';
                }else $answer='Conversation expired or access changed.';
            }
            if($actor&&is_string($cb['data']??null)){
                if(preg_match('/\Aback:([a-f0-9]{32})\z/',$cb['data'],$m))$answer=pp_tg_back($db,$token,$actor,(int)$cfg['revision'],$m[1],$cb['message']['message_id']??null);
                elseif(preg_match('/\Areply:([a-f0-9]{24})\z/',$cb['data'],$m))$answer=pp_tg_open_session($db,$token,$cfg,$actor,$m[1],$cb['message']['message_id']??null);
            }
            pp_tg_call($token,'answerCallbackQuery',['callback_query_id'=>$qid,'text'=>$answer,'show_alert'=>true]);
        }elseif(is_array($msg=$update['message']??null)){
            $actor=pp_tg_authorized_actor($cfg['ids'],$msg['from']??[],$msg['chat']??[]);
            if($actor&&is_int($msg['date']??null)&&$msg['date']>=time()-600){if(preg_match('/\A\/start(?:@[A-Za-z0-9_]+)?\z/',(string)($msg['text']??''))){pp_tg_exit_session($db,$token,$actor,(int)$cfg['revision'],'Support notifications are enabled. Tap Reply to message on a conversation notification.');}else pp_tg_admin_reply($db,$token,$cfg,$actor,$msg);}
        }
}
function pp_tg_poll(PDO $db): string {
    $cfg=pp_tg_config($db);
    if($cfg['transport_mode']!=='polling')return 'webhook_selected';
    if(empty($cfg['notifications_enabled'])||empty($cfg['token_cipher'])||!$cfg['ids'])return 'disabled';
    if($cfg['check_state']==='checking')return 'diagnostics_running';
    if(!empty($cfg['webhook_present']))return 'webhook_detected';
    $token=pp_tg_decrypt($cfg['token_cipher']);
    // Telegram may choose a new random update ID after a week without updates.
    if($cfg['poll_cursor_at']&&strtotime($cfg['poll_cursor_at'].' UTC')<time()-518400){
        pp_query($db,'UPDATE telegram_integration SET poll_offset=0,poll_cursor_at=NULL WHERE id=1');$cfg['poll_offset']=0;
    }
    $args=['timeout'=>2,'limit'=>10,'allowed_updates'=>['message','callback_query']];
    if((int)$cfg['poll_offset']>0)$args['offset']=(int)$cfg['poll_offset'];
    $res=pp_tg_call($token,'getUpdates',$args);
    if(!$res['ok'])return $res['state'];
    foreach($res['result'] as $update){
        if(!is_array($update)||($id=pp_tg_update_id($update))===null)continue;
        $db->beginTransaction();
        try{
            $current=pp_tg_config($db,true);
            if((int)$current['revision']!==(int)$cfg['revision']||$current['transport_mode']!=='polling'){$db->rollBack();return 'settings_changed';}
            // Commit the inbox record before advancing the acknowledgment cursor.
            if((int)$id>=(int)$current['poll_offset']){
                pp_tg_inbox_enqueue($db,$current,$update,'polling');
                $offset=(int)$id+1;
                pp_query($db,'UPDATE telegram_integration SET poll_offset=?,poll_cursor_at=UTC_TIMESTAMP() WHERE id=1 AND revision=? AND poll_offset<?',[$offset,$cfg['revision'],$offset]);
            }
            $db->commit();
        }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
    }
    return 'ok';
}
function pp_tg_worker_tick(PDO $db,bool $poll=false): array {
    if(!pp_tg_direct_ready($db)||!pp_tg_cleanup_ready($db)||!pp_tg_webhook_ready($db))throw new RuntimeException('Run Telegram migration first.');
    if((int)$db->query("SELECT GET_LOCK('pp_tg_connection_test',0)")->fetchColumn()!==1)return ['state'=>'busy'];
    try{
        pp_query($db,"UPDATE telegram_integration SET worker_seen_at=UTC_TIMESTAMP(),worker_state='running' WHERE id=1");
        $config=pp_tg_config($db);
        // Refresh remote health at most once per minute; never mutate remote transport here.
        if(!empty($config['token_cipher'])&&$config['check_state']!=='checking'&&($config['transport_mode']==='webhook'||$poll)&&(!$config['transport_checked_at']||strtotime($config['transport_checked_at'].' UTC')<time()-60)){
            try{pp_tg_transport_health($db,$config,pp_tg_decrypt($config['token_cipher']));}catch(Throwable $e){error_log('Telegram health: '.get_class($e));}
            $config=pp_tg_config($db);
        }
        // Best-effort removal on expiry/revoke under the current bot and revision.
        $receive=$poll||$config['transport_mode']==='webhook';
        $expired=$receive&&!empty($config['notifications_enabled'])&&!empty($config['token_cipher'])&&$config['check_state']!=='checking'
            ?pp_query($db,"SELECT s.recipient,s.id FROM telegram_reply_sessions s JOIN chat_conversations c ON c.id=s.conversation_id WHERE s.closed_at IS NULL AND s.revision=? AND (s.expires_at<=UTC_TIMESTAMP() OR c.status='resolved' OR c.updated_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY))",[$config['revision']])->fetchAll():[];
        $db->exec("UPDATE telegram_reply_sessions s JOIN chat_conversations c ON c.id=s.conversation_id JOIN telegram_integration t ON t.id=1 SET s.closed_at=UTC_TIMESTAMP() WHERE s.closed_at IS NULL AND (s.expires_at<=UTC_TIMESTAMP() OR s.revision<>t.revision OR t.notifications_enabled=0 OR c.status='resolved' OR c.updated_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY))");
        if($expired){
            try{
                $token=pp_tg_decrypt($config['token_cipher']);
                foreach($expired as $expiredSession)if(in_array((string)$expiredSession['recipient'],$config['ids'],true))
                    pp_tg_remove_back_keyboard($db,$token,(string)$expiredSession['recipient'],(int)$config['revision'],'Reply session ended. Open a notification to start again.',(string)$expiredSession['id']);
            }catch(Throwable $e){error_log('Telegram keyboard removal: '.get_class($e));}
        }
        // Drain durable work even when switching transports; never poll in webhook mode.
        // A full inbox or failed polling request must not starve already queued work.
        try{$state=$config['transport_mode']==='webhook'?'webhook':($poll?pp_tg_poll($db):'outbound_only');}
        catch(Throwable $e){$state='poll_ingest_error';error_log('Telegram polling ingest: '.get_class($e));}
        $stats=pp_tg_inbox_tick($db);
        if($receive)pp_tg_sync_sessions($db);
        $stats+=pp_tg_dispatch($db)+pp_tg_cleanup_tick($db);
        pp_query($db,'UPDATE telegram_integration SET worker_seen_at=UTC_TIMESTAMP(),worker_state=? WHERE id=1',[$state]);
        return ['state'=>$state]+$stats;
    }finally{$db->query("SELECT RELEASE_LOCK('pp_tg_connection_test')");}
}
