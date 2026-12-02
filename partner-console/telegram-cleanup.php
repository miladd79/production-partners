<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
// This ledger deliberately survives conversation retention. It contains no message body,
// contact details, token, or media. Only proven temporary Telegram message references.
function pp_tg_cleanup_migrate(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS telegram_cleanup (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        bot_id VARCHAR(16) CHARACTER SET ascii NOT NULL,
        recipient VARCHAR(16) CHARACTER SET ascii NOT NULL,
        session_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        message_id VARCHAR(20) CHARACTER SET ascii NOT NULL,
        message_at DATETIME NOT NULL,
        state ENUM('pending','deleted','expired','failed','skipped') NOT NULL DEFAULT 'pending',
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        next_try DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        finished_at DATETIME NULL,
        result_code VARCHAR(32) NULL,
        UNIQUE KEY tg_cleanup_message(bot_id,recipient,message_id),
        INDEX tg_cleanup_due(state,next_try,id), INDEX tg_cleanup_session(session_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if(pp_tg_cleanup_ready($db))return;
    // Import only known temporary messages in the current revision, never guess old bot identity.
    $cfg=pp_tg_config($db);
    if(!empty($cfg['token_cipher'])){
        $bot=pp_tg_id(explode(':',pp_tg_decrypt($cfg['token_cipher']),2)[0]);
        if($bot)foreach($cfg['ids'] as $actor)
            pp_query($db,"INSERT IGNORE INTO telegram_cleanup(bot_id,recipient,session_id,message_id,message_at) SELECT ?,s.recipient,s.id,m.telegram_message_id,m.created_at FROM telegram_reply_sessions s JOIN telegram_reply_messages m ON m.session_id=s.id WHERE s.recipient=? AND s.revision=? AND m.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 47 HOUR)",[$bot,$actor,$cfg['revision']]);
    }
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.006']);
}
function pp_tg_cleanup_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.3.006'])->fetchColumn();
}
function pp_tg_cleanup_record(PDO $db,string $token,string $session,string $actor,string $message,int $date): void {
    $bot=pp_tg_id(explode(':',$token,2)[0]);
    if(!$bot||pp_tg_id($actor)!==$actor||!pp_tg_message_id($message)||!preg_match('/\A[a-f0-9]{32}\z/',$session))throw new InvalidArgumentException('Invalid cleanup reference.');
    if(!pp_tg_cleanup_ready($db))throw new RuntimeException('Run Telegram cleanup migration.');
    // A session must actually belong to this recipient. The ledger does not accept a
    // notification message ID from a callback or any arbitrary user-supplied ID.
    if(!pp_query($db,'SELECT id FROM telegram_reply_sessions WHERE id=? AND recipient=?',[$session,$actor])->fetchColumn())return;
    pp_query($db,"INSERT IGNORE INTO telegram_cleanup(bot_id,recipient,session_id,message_id,message_at,next_try) VALUES (?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 SECOND))",[$bot,$actor,$session,$message,gmdate('Y-m-d H:i:s',min(time(),$date))]);
}
function pp_tg_cleanup_tick(PDO $db): array {
    $stats=['cleanup_deleted'=>0,'cleanup_failed'=>0,'cleanup_retry'=>0];
    if(!pp_tg_cleanup_ready($db))return $stats;
    // Telegram's 48-hour limit; leave a five-minute safety margin.
    $db->exec("UPDATE telegram_cleanup SET state='expired',finished_at=UTC_TIMESTAMP(),result_code='time_limit' WHERE state='pending' AND message_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 2875 MINUTE)");
    $db->exec("UPDATE telegram_cleanup SET state='failed',finished_at=UTC_TIMESTAMP(),result_code='attempt_limit' WHERE state='pending' AND attempts>=6 AND next_try<=UTC_TIMESTAMP()");
    $db->exec("DELETE FROM telegram_cleanup WHERE state<>'pending' AND finished_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 7 DAY) LIMIT 500");
    $cfg=pp_tg_config($db);
    if(empty($cfg['token_cipher'])||empty($cfg['notifications_enabled'])||!$cfg['ids']||$cfg['check_state']==='checking')return $stats;
    $token=pp_tg_decrypt($cfg['token_cipher']);$bot=pp_tg_id(explode(':',$token,2)[0]);if(!$bot)return $stats;
    foreach($cfg['ids'] as $actor){
        // No API operation on a different bot, removed manager, or active session.
        $rows=pp_query($db,"SELECT q.id,q.message_id,q.attempts,q.result_code FROM telegram_cleanup q LEFT JOIN telegram_reply_sessions s ON s.id=q.session_id WHERE q.bot_id=? AND q.recipient=? AND q.state='pending' AND q.next_try<=UTC_TIMESTAMP() AND (s.id IS NULL OR s.closed_at IS NOT NULL) ORDER BY q.id LIMIT 40",[$bot,$actor])->fetchAll();
        if(!$rows)continue;
        $safe=[];
        foreach($rows as $row){
            // Second line of defense: never delete any recorded entry notification, even
            // if an old or corrupted mapping accidentally listed it as temporary.
            if(pp_query($db,"SELECT id FROM telegram_outbox WHERE recipient=? AND telegram_message_id=? AND state='sent' LIMIT 1",[$actor,$row['message_id']])->fetchColumn()){
                pp_query($db,"UPDATE telegram_cleanup SET state='skipped',finished_at=UTC_TIMESTAMP(),result_code='protected_alert' WHERE id=?",[$row['id']]);continue;
            }
            if(pp_tg_message_id($row['message_id'])&&((int)$row['message_id'])>0)$safe[]=$row;
        }
        if(!$safe)continue;
        // A rejected batch may contain one non-deletable message. Retry its members
        // individually, without blocking the other known temporary references.
        if(array_filter($safe,static fn($r)=>$r['result_code']==='batch_rejected'))$safe=[$safe[0]];
        $fresh=pp_tg_config($db);
        if((int)$fresh['revision']!==(int)$cfg['revision']||!in_array($actor,$fresh['ids'],true)||empty($fresh['notifications_enabled']))break;
        // deleteMessages skips missing messages; repeating an uncertain deletion is safe.
        // Persist retry scheduling BEFORE the API call so a crash cannot cause a hot loop.
        $ids=array_column($safe,'id');$marks=implode(',',array_fill(0,count($ids),'?'));
        pp_query($db,"UPDATE telegram_cleanup SET attempts=attempts+1,next_try=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 SECOND) WHERE id IN ($marks)",$ids);
        try{$result=pp_tg_call($token,'deleteMessages',['chat_id'=>$actor,'message_ids'=>array_map(static fn($r)=>(int)$r['message_id'],$safe)]);}
        catch(Throwable $e){$result=['ok'=>false,'state'=>'runtime_error'];}
        if(($result['ok']??false)&&($result['result']??null)===true){
            pp_query($db,"UPDATE telegram_cleanup SET state='deleted',finished_at=UTC_TIMESTAMP(),result_code='ok' WHERE id IN ($marks)",$ids);
            $stats['cleanup_deleted']+=count($ids);continue;
        }
        $code=$result['state']??'api_error';
        foreach($safe as $row){
            $attempt=(int)$row['attempts']+1;
            // Do not repeatedly hit a hard rejection. Individual messages may remain.
            if($code==='request_rejected'&&count($safe)>1&&$attempt<6){
                pp_query($db,"UPDATE telegram_cleanup SET next_try=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 SECOND),result_code='batch_rejected' WHERE id=?",[$row['id']]);$stats['cleanup_retry']++;
            }elseif(in_array($code,['request_rejected','not_reachable','invalid_token'],true)||$attempt>=6){
                pp_query($db,"UPDATE telegram_cleanup SET state='failed',finished_at=UTC_TIMESTAMP(),result_code=? WHERE id=?",[$code,$row['id']]);$stats['cleanup_failed']++;
            }else{
                $delay=max(30,min(3600,max(30*(2**min($attempt,6)),(int)($result['retry_after']??0))));
                pp_query($db,"UPDATE telegram_cleanup SET next_try=DATE_ADD(UTC_TIMESTAMP(),INTERVAL ".$delay." SECOND),result_code=? WHERE id=?",[$code,$row['id']]);$stats['cleanup_retry']++;
            }
        }
        if($code==='rate_limited'||$code==='invalid_token')break;
    }
    return $stats;
}
