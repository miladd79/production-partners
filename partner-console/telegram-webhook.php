<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}

function pp_tg_webhook_migrate(PDO $db): void {
    $db->exec("ALTER TABLE telegram_integration
        ADD COLUMN IF NOT EXISTS transport_mode ENUM('polling','webhook') NOT NULL DEFAULT 'polling',
        ADD COLUMN IF NOT EXISTS webhook_url VARCHAR(512) NULL,
        ADD COLUMN IF NOT EXISTS webhook_secret_cipher TEXT NULL,
        ADD COLUMN IF NOT EXISTS webhook_secret_hash CHAR(64) CHARACTER SET ascii NULL,
        ADD COLUMN IF NOT EXISTS transport_state VARCHAR(32) NULL,
        ADD COLUMN IF NOT EXISTS transport_checked_at DATETIME NULL,
        ADD COLUMN IF NOT EXISTS transport_error_at DATETIME NULL,
        ADD COLUMN IF NOT EXISTS inbound_seen_at DATETIME NULL,
        ADD COLUMN IF NOT EXISTS webhook_seen_at DATETIME NULL,
        ADD COLUMN IF NOT EXISTS poll_cursor_at DATETIME NULL");
    $db->exec("CREATE TABLE IF NOT EXISTS telegram_inbox (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        bot_id VARCHAR(16) CHARACTER SET ascii NOT NULL,
        update_id BIGINT UNSIGNED NOT NULL,
        revision INT UNSIGNED NOT NULL,
        recipient VARCHAR(16) CHARACTER SET ascii NOT NULL,
        source ENUM('polling','webhook') NOT NULL,
        payload_cipher MEDIUMTEXT NULL,
        state ENUM('queued','processing','processed','failed','uncertain','discarded') NOT NULL DEFAULT 'queued',
        result_code VARCHAR(32) NULL,
        received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        finished_at DATETIME NULL,
        UNIQUE KEY tg_inbox_update(bot_id,update_id),
        INDEX tg_inbox_pending(state,id),INDEX tg_inbox_retention(finished_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if(!pp_tg_webhook_ready($db))$db->exec("UPDATE telegram_integration SET poll_cursor_at=UTC_TIMESTAMP() WHERE poll_offset>0 AND poll_cursor_at IS NULL");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.007']);
}
function pp_tg_webhook_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.3.007'])->fetchColumn();
}
function pp_tg_webhook_url(): ?string {
    // Explicit deployment opt-in only. Do not derive URL from request Host or site defaults.
    $origin=rtrim(pp_env('PP_TELEGRAM_WEBHOOK_ORIGIN',''),'/');
    if(!preg_match('~\Ahttps://([a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?)(?::(443|8443|88|80))?\z~',$origin,$m))return null;
    $host=strtolower($m[1]);
    if(!str_contains($host,'.')||filter_var($host,FILTER_VALIDATE_IP)||!filter_var($host,FILTER_VALIDATE_DOMAIN,FILTER_FLAG_HOSTNAME)||preg_match('/(?:^|\.)(localhost|local|test|invalid|example|internal)\z/',$host))return null;
    return $origin.'/api/telegram/webhook.php';
}
function pp_tg_private_key(string $purpose): string {
    return hash_hkdf('sha256',pp_tg_key(),32,'production-partners/telegram/'.$purpose.'/v1');
}
function pp_tg_private_seal(string $plain,string $purpose,string $aad): string {
    $nonce=random_bytes(12);$tag='';
    $cipher=openssl_encrypt($plain,'aes-256-gcm',pp_tg_private_key($purpose),OPENSSL_RAW_DATA,$nonce,$tag,$aad,16);
    if($cipher===false||strlen($tag)!==16)throw new RuntimeException('Telegram private storage unavailable.');
    return 'v1:'.base64_encode($nonce.$tag.$cipher);
}
function pp_tg_private_open(string $sealed,string $purpose,string $aad): string {
    $raw=str_starts_with($sealed,'v1:')?base64_decode(substr($sealed,3),true):false;
    if($raw===false||strlen($raw)<29)throw new RuntimeException('Invalid Telegram private record.');
    $plain=openssl_decrypt(substr($raw,28),'aes-256-gcm',pp_tg_private_key($purpose),OPENSSL_RAW_DATA,substr($raw,0,12),substr($raw,12,16),$aad);
    if($plain===false)throw new RuntimeException('Telegram private record unavailable.');
    return $plain;
}
function pp_tg_webhook_secret_ok(array $cfg,mixed $provided): bool {
    return ($cfg['transport_mode']??null)==='webhook'&&is_string($provided)&&preg_match('/\A[A-Za-z0-9_-]{64}\z/',$provided)
        &&is_string($cfg['webhook_secret_hash']??null)&&hash_equals($cfg['webhook_secret_hash'],hash('sha256',$provided));
}
function pp_tg_update_id(array $update): ?string {
    $id=$update['update_id']??null;
    if(is_int($id))$id=(string)$id;
    return is_string($id)&&preg_match('/\A(?:0|[1-9][0-9]{0,15})\z/',$id)&&(int)$id<=4503599627370495?$id:null;
}
function pp_tg_update_actor(array $cfg,array $update): ?string {
    if(is_array($cb=$update['callback_query']??null)){
        $from=$cb['from']??null;$chat=$cb['message']['chat']??null;
        if(!is_string($cb['id']??null)||strlen($cb['id'])>128||!is_string($cb['data']??null)||strlen($cb['data'])>64)return null;
    }elseif(is_array($msg=$update['message']??null)){
        $from=$msg['from']??null;$chat=$msg['chat']??null;
        if(!pp_tg_message_id($msg['message_id']??null)||!is_int($msg['date']??null))return null;
    }else return null;
    return is_array($from)&&is_array($chat)?pp_tg_authorized_actor($cfg['ids'],$from,$chat):null;
}
function pp_tg_update_payload(array $u): array {
    // Keep only fields consumed by our handler. Never retain entire nested reply messages.
    $id=pp_tg_update_id($u);if($id===null)throw new InvalidArgumentException('Invalid update ID.');
    $actor=static fn(array $a):array=>array_intersect_key($a,array_flip(['id','is_bot']));
    $chat=static fn(array $a):array=>array_intersect_key($a,array_flip(['id','type']));
    if(is_array($u['callback_query']??null)){
        $c=$u['callback_query'];$m=$c['message'];
        return ['update_id'=>(int)$id,'callback_query'=>['id'=>$c['id'],'data'=>$c['data'],'from'=>$actor($c['from']),'message'=>['message_id'=>$m['message_id']??null,'chat'=>$chat($m['chat'])]]];
    }
    $m=$u['message'];$out=array_intersect_key($m,array_flip(['message_id','date','text','caption']));
    $out['from']=$actor($m['from']);$out['chat']=$chat($m['chat']);
    if(is_array($m['reply_to_message']??null))$out['reply_to_message']=['message_id'=>$m['reply_to_message']['message_id']??null];
    $file=static fn(array $a):array=>array_intersect_key($a,array_flip(['file_id','file_size','mime_type','duration']));
    foreach(['voice','document'] as $k)if(is_array($m[$k]??null))$out[$k]=$file($m[$k]);
    if(is_array($m['photo']??null))$out['photo']=array_map($file,array_values(array_filter($m['photo'],'is_array')));
    foreach(['audio','video','sticker','animation'] as $k)if(isset($m[$k]))$out[$k]=true;
    return ['update_id'=>(int)$id,'message'=>$out];
}
function pp_tg_inbox_aad(string $bot,string $id,int $revision,string $actor): string {
    return 'pp-tg-inbox-v1:'.$bot.':'.$id.':'.$revision.':'.$actor;
}
// Caller holds the singleton configuration row lock. Return accepted even for duplicates
// and irrelevant updates. No external API or canonical chat operations on ingestion.
function pp_tg_inbox_enqueue(PDO $db,array $cfg,array $update,string $source): bool {
    $id=pp_tg_update_id($update);
    if($id===null)return false;
    if(empty($cfg['notifications_enabled'])||empty($cfg['token_cipher']))return true;
    $actor=pp_tg_update_actor($cfg,$update);if(!$actor)return true;
    $bot=pp_tg_id(explode(':',pp_tg_decrypt($cfg['token_cipher']),2)[0]);if(!$bot)throw new RuntimeException('Bot identity unavailable.');
    if(pp_query($db,'SELECT id FROM telegram_inbox WHERE bot_id=? AND update_id=?',[$bot,$id])->fetchColumn())return true;
    $body=json_encode(pp_tg_update_payload($update),JSON_THROW_ON_ERROR);
    if(strlen($body)>32768)return true;
    if((int)pp_query($db,"SELECT COUNT(*) FROM telegram_inbox WHERE state='queued'")->fetchColumn()>=1000)throw new RuntimeException('Telegram inbox capacity reached.');
    $sealed=pp_tg_private_seal($body,'inbox',pp_tg_inbox_aad($bot,$id,(int)$cfg['revision'],$actor));
    pp_query($db,'INSERT INTO telegram_inbox(bot_id,update_id,revision,recipient,source,payload_cipher) VALUES (?,?,?,?,?,?)',[$bot,$id,$cfg['revision'],$actor,$source,$sealed]);
    pp_query($db,'UPDATE telegram_integration SET inbound_seen_at=UTC_TIMESTAMP()'.($source==='webhook'?',webhook_seen_at=UTC_TIMESTAMP()':'').' WHERE id=1');
    return true;
}
function pp_tg_webhook_accept(PDO $db,array $update,string $secret): int {
    $db->beginTransaction();
    try{
        $cfg=pp_tg_config($db,true);
        if(!pp_tg_webhook_secret_ok($cfg,$secret)){$db->rollBack();return 403;}
        $ok=pp_tg_inbox_enqueue($db,$cfg,$update,'webhook');
        $db->commit();return $ok?200:400;
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_tg_inbox_tick(PDO $db,int $limit=4): array {
    $stats=['inbox_processed'=>0,'inbox_failed'=>0,'inbox_discarded'=>0];
    // Side effects may already have occurred before a crash; do not blindly replay a
    // processing row. The canonical reply path also has its existing request-id guard.
    $db->exec("UPDATE telegram_inbox SET state='uncertain',payload_cipher=NULL,result_code='interrupted',finished_at=UTC_TIMESTAMP() WHERE state='processing'");
    $db->exec("UPDATE telegram_inbox SET state='discarded',payload_cipher=NULL,result_code='stale',finished_at=UTC_TIMESTAMP() WHERE state='queued' AND received_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE)");
    $db->exec("DELETE FROM telegram_inbox WHERE finished_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 7 DAY) LIMIT 500");
    $rows=pp_query($db,"SELECT * FROM telegram_inbox WHERE state='queued' ORDER BY id LIMIT ".max(1,min(10,$limit)))->fetchAll();
    foreach($rows as $row){
        $cfg=pp_tg_config($db);
        if($cfg['check_state']==='checking')break;
        $token=empty($cfg['token_cipher'])?null:pp_tg_decrypt($cfg['token_cipher']);
        $bot=$token?pp_tg_id(explode(':',$token,2)[0]):null;
        if(!$bot||$bot!==$row['bot_id']||empty($cfg['notifications_enabled'])||(int)$cfg['revision']!==(int)$row['revision']||!in_array($row['recipient'],$cfg['ids'],true)){
            pp_query($db,"UPDATE telegram_inbox SET state='discarded',payload_cipher=NULL,result_code='authorization_changed',finished_at=UTC_TIMESTAMP() WHERE id=? AND state='queued'",[$row['id']]);$stats['inbox_discarded']++;continue;
        }
        if(!pp_query($db,"UPDATE telegram_inbox SET state='processing' WHERE id=? AND state='queued'",[$row['id']])->rowCount())continue;
        try{
            $u=json_decode(pp_tg_private_open($row['payload_cipher'],'inbox',pp_tg_inbox_aad($bot,(string)$row['update_id'],(int)$row['revision'],$row['recipient'])),true,32,JSON_THROW_ON_ERROR);
            if(!is_array($u)||pp_tg_update_actor($cfg,$u)!==$row['recipient'])throw new DomainException('Invalid queued actor.');
            pp_tg_handle_update($db,$token,$cfg,$u);
            $state='processed';$code='handled';$stats['inbox_processed']++;
        }catch(Throwable $e){$state='failed';$code='handler_error';$stats['inbox_failed']++;error_log('Telegram inbox: '.get_class($e));}
        pp_query($db,"UPDATE telegram_inbox SET state=?,payload_cipher=NULL,result_code=?,finished_at=UTC_TIMESTAMP() WHERE id=? AND state='processing'",[$state,$code,$row['id']]);
    }
    return $stats;
}
function pp_tg_transport_health(PDO $db,array $cfg,string $token): array {
    $info=pp_tg_call($token,'getWebhookInfo');
    $r=$info['result']??[];
    $url=$r['url']??null;
    $valid=$info['ok']&&is_string($url);
    $mode=$cfg['transport_mode'];
    $state=!$valid?($info['state']??'api_error'):($url===''?($mode==='polling'?'polling_ready':'webhook_missing'):($mode==='webhook'&&$url===$cfg['webhook_url']?'registered':'external_webhook'));
    $err=is_int($r['last_error_date']??null)&&$r['last_error_date']>0&&$r['last_error_date']<=time()?gmdate('Y-m-d H:i:s',$r['last_error_date']):null;
    pp_query($db,'UPDATE telegram_integration SET transport_state=?,transport_checked_at=UTC_TIMESTAMP(),transport_error_at=?,webhook_present=?,pending_updates=? WHERE id=1',[$state,$err,$valid?(int)($url!==''):null,$valid?max(0,min(4294967295,(int)($r['pending_update_count']??0))):null]);
    return ['valid'=>$valid,'url'=>$valid?$url:null,'state'=>$state];
}
function pp_tg_transport_change(PDO $db,int $admin,int $revision,string $action): string {
    if(!pp_tg_webhook_ready($db))throw new DomainException('Run the Telegram migration first.');
    if((int)$db->query("SELECT GET_LOCK('pp_tg_connection_test',2)")->fetchColumn()!==1)throw new DomainException('Telegram worker is busy. Retry shortly or stop it temporarily.');
    try{
        $cfg=pp_tg_config($db);
        if((int)$cfg['revision']!==$revision||empty($cfg['token_cipher']))throw new DomainException('Save the bot token and reload settings.');
        $token=pp_tg_decrypt($cfg['token_cipher']);
        if($action==='health'){
            if($cfg['transport_checked_at']&&strtotime($cfg['transport_checked_at'].' UTC')>time()-10)throw new DomainException('Wait ten seconds before refreshing health.');
            $health=pp_tg_transport_health($db,$cfg,$token);return 'Transport health: '.$health['state'].'.';
        }
        if(!in_array($action,['webhook','polling'],true))throw new InvalidArgumentException('Invalid transport.');
        $url=$action==='webhook'?pp_tg_webhook_url():null;
        if($action==='webhook'&&(!pp_https()||pp_local()||!$url||$cfg['check_state']!=='ok'||empty($cfg['notifications_enabled'])))throw new DomainException('Configure the explicit production HTTPS origin, verify the bot and enable notifications first.');
        $health=pp_tg_transport_health($db,$cfg,$token);
        if(!$health['valid'])throw new DomainException('Could not verify the remote transport. No switch made.');
        $owned=$cfg['transport_mode']==='webhook'&&!empty($cfg['webhook_secret_cipher'])&&$health['url']===$cfg['webhook_url'];
        if($health['url']!==''&&!$owned)throw new DomainException('An external webhook is registered. Remove it in its original integration first; it was not changed.');
        if($action==='webhook'){
            if($owned&&$cfg['webhook_url']!==$url)throw new DomainException('Switch to polling before changing the production webhook origin.');
            // Persist the independent secret BEFORE registration. Reuse on uncertain API
            // result so a retry never invalidates legitimate in-flight webhook requests.
            $secret=!empty($cfg['webhook_secret_cipher'])?pp_tg_private_open($cfg['webhook_secret_cipher'],'webhook-secret','pp-tg-webhook-v1'):bin2hex(random_bytes(32));
            $cipher=pp_tg_private_seal($secret,'webhook-secret','pp-tg-webhook-v1');
            pp_query($db,"UPDATE telegram_integration SET transport_mode='webhook',webhook_url=?,webhook_secret_cipher=?,webhook_secret_hash=?,transport_state='activating',transport_checked_at=UTC_TIMESTAMP(),poll_offset=0,poll_cursor_at=NULL".($owned?'':',webhook_seen_at=NULL')." WHERE id=1",[$url,$cipher,hash('sha256',$secret)]);
            $result=pp_tg_call($token,'setWebhook',['url'=>$url,'secret_token'=>$secret,'max_connections'=>1,'allowed_updates'=>['message','callback_query'],'drop_pending_updates'=>false]);
            $fresh=pp_tg_config($db);$after=pp_tg_transport_health($db,$fresh,$token);
            $ok=($result['ok']??false)&&$after['valid']&&$after['url']===$url;
            if(!$ok)pp_query($db,"UPDATE telegram_integration SET transport_state='activation_unconfirmed' WHERE id=1");
            pp_audit($db,$admin,'telegram_webhook_activate',$ok?'success':'denied');
            return $ok?'Webhook registered. Send a test update to verify actual endpoint delivery.':'Activation not confirmed. Polling remains stopped. Refresh health or retry activation with the same secret.';
        }
        // No destructive remote reset; retain Telegram and local queued updates.
        if($health['url']!==''){
            $result=pp_tg_call($token,'deleteWebhook',['drop_pending_updates'=>false]);
            $after=pp_tg_transport_health($db,$cfg,$token);
            if(!$after['valid']||$after['url']!==''){
                pp_query($db,"UPDATE telegram_integration SET transport_state='disconnect_unconfirmed' WHERE id=1");
                pp_audit($db,$admin,'telegram_webhook_disconnect','denied');return 'Webhook removal not confirmed. Polling remains stopped. Retry or refresh health.';
            }
        }
        $reset=$cfg['transport_mode']==='webhook'||$health['url']!=='';
        pp_query($db,"UPDATE telegram_integration SET transport_mode='polling',webhook_url=NULL,webhook_secret_cipher=NULL,webhook_secret_hash=NULL,transport_state='polling_ready',transport_checked_at=UTC_TIMESTAMP(),transport_error_at=NULL,webhook_present=0".($reset?',poll_offset=0,poll_cursor_at=NULL':'')." WHERE id=1");
        pp_audit($db,$admin,'telegram_webhook_disconnect');
        return 'Long Polling selected. Pending updates were not dropped. Run the polling-enabled worker.';
    }finally{$db->query("SELECT RELEASE_LOCK('pp_tg_connection_test')");}
}
