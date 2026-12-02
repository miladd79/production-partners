<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}

// Phase 14.3.1: configuration and explicitly requested diagnostics only.
function pp_tg_migrate(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS telegram_integration (
        id TINYINT UNSIGNED PRIMARY KEY, revision INT UNSIGNED NOT NULL DEFAULT 1,
        token_cipher TEXT NULL, admin_ids VARCHAR(80) NOT NULL DEFAULT '[]',
        notify_new TINYINT NOT NULL DEFAULT 1, notify_messages TINYINT NOT NULL DEFAULT 1,
        notify_media TINYINT NOT NULL DEFAULT 1,
        bot_id VARCHAR(16) NULL, bot_username VARCHAR(64) NULL,
        checked_at DATETIME NULL, check_state VARCHAR(24) NULL,
        webhook_present TINYINT NULL, pending_updates INT UNSIGNED NULL,
        updated_by BIGINT UNSIGNED NULL, updated_at DATETIME NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    pp_query($db,'INSERT IGNORE INTO telegram_integration(id) VALUES (1)');
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.001']);
}
function pp_tg_delivery_migrate(PDO $db): void {
    $db->exec("ALTER TABLE telegram_integration ADD COLUMN IF NOT EXISTS admin_results TEXT NULL");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.002']);
}
function pp_tg_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.3.007'])->fetchColumn();
}
function pp_tg_id(mixed $value): ?string {
    if(is_int($value))$value=(string)$value;
    if(!is_string($value)||!preg_match('/\A[1-9][0-9]{0,15}\z/',$value))return null;
    if(strlen($value)===16&&strcmp($value,'4503599627370495')>0)return null;
    return $value;
}
function pp_tg_admin_ids(mixed $input): array {
    if(!is_array($input)||!array_is_list($input)||count($input)>4)throw new InvalidArgumentException('Enter up to four Telegram user IDs.');
    $ids=[];
    foreach($input as $value){
        if(!is_string($value))throw new InvalidArgumentException('Use numeric personal Telegram user IDs.');
        $value=trim($value);if($value==='')continue;
        $id=pp_tg_id($value);
        if($id===null)throw new InvalidArgumentException('Use positive numeric personal Telegram user IDs, not usernames or group IDs.');
        if(in_array($id,$ids,true))throw new InvalidArgumentException('Each Telegram administrator ID must be unique.');
        $ids[]=$id;
    }
    return $ids;
}
function pp_tg_token(mixed $value): ?string {
    return is_string($value)&&preg_match('/\A[1-9][0-9]{4,15}:[A-Za-z0-9_-]{20,100}\z/',$value)?$value:null;
}
function pp_tg_key(): string {
    $secret=pp_env('PP_CONSOLE_KEY');if(strlen($secret)<32)throw new RuntimeException('Private key is not configured.');
    return hash_hkdf('sha256',$secret,32,'production-partners/telegram/token/v1');
}
function pp_tg_encrypt(string $token): string {
    if(!pp_tg_token($token)||!function_exists('openssl_encrypt'))throw new RuntimeException('Token encryption unavailable.');
    $nonce=random_bytes(12);$tag='';
    $cipher=openssl_encrypt($token,'aes-256-gcm',pp_tg_key(),OPENSSL_RAW_DATA,$nonce,$tag,'pp-telegram-v1',16);
    if($cipher===false||strlen($tag)!==16)throw new RuntimeException('Token encryption failed.');
    return 'v1:'.base64_encode($nonce.$tag.$cipher);
}
function pp_tg_decrypt(string $stored): string {
    if(!str_starts_with($stored,'v1:')||!function_exists('openssl_decrypt'))throw new RuntimeException('Saved token unavailable.');
    $raw=base64_decode(substr($stored,3),true);
    if($raw===false||strlen($raw)<29)throw new RuntimeException('Saved token unavailable.');
    $token=openssl_decrypt(substr($raw,28),'aes-256-gcm',pp_tg_key(),OPENSSL_RAW_DATA,substr($raw,0,12),substr($raw,12,16),'pp-telegram-v1');
    if(!pp_tg_token($token))throw new RuntimeException('Saved token could not be decrypted. Replace the token.');
    return $token;
}
function pp_tg_config(PDO $db,bool $lock=false): array {
    $row=pp_query($db,'SELECT * FROM telegram_integration WHERE id=1'.($lock?' FOR UPDATE':''))->fetch();
    if(!$row)throw new RuntimeException('Telegram configuration missing.');
    $row['ids']=pp_tg_admin_ids(json_decode($row['admin_ids'],true,8,JSON_THROW_ON_ERROR));
    return $row;
}
// The view receives only this projection. Never serialize ciphertext or plaintext tokens.
function pp_tg_public(array $row): array {
    $keys=['revision','ids','notify_new','notify_messages','notify_media','bot_id','bot_username','checked_at','check_state','webhook_present','pending_updates','updated_at','notifications_enabled','worker_seen_at','worker_state','transport_mode','webhook_url','transport_state','transport_checked_at','transport_error_at','inbound_seen_at','webhook_seen_at'];
    $results=[];
    foreach(json_decode($row['admin_results']??'[]',true)??[] as $result){
        if(is_array($result)&&in_array($result['id']??null,$row['ids']??[],true)&&in_array($result['state']??null,['connected','failed','unknown'],true))$results[]=$result;
    }
    return array_intersect_key($row,array_flip($keys))+['has_token'=>!empty($row['token_cipher']),'admin_results'=>$results];
}
function pp_tg_authorized_actor(array $ids,array $from,array $chat): ?string {
    // Future update handlers must re-read the current allowlist, and call this after
    // authenticating Telegram transport. A private chat must belong to that user.
    $id=pp_tg_id($from['id']??null);
    return $id!==null&&($from['is_bot']??null)===false&&($chat['type']??null)==='private'
        &&pp_tg_id($chat['id']??null)===$id&&in_array($id,$ids,true)?$id:null;
}
function pp_tg_revision(mixed $value): int {
    if(!is_string($value)||!ctype_digit($value)||strlen($value)>10||(int)$value<1||(int)$value>4294967294)throw new InvalidArgumentException('Reload the Telegram settings.');
    return (int)$value;
}
function pp_tg_save(PDO $db,array $input,int $admin,bool $disconnect=false): void {
    if((int)$db->query("SELECT GET_LOCK('pp_tg_connection_test',2)")->fetchColumn()!==1)throw new DomainException('Telegram worker is busy. Retry shortly.');
    try{pp_tg_save_locked($db,$input,$admin,$disconnect);}
    finally{$db->query("SELECT RELEASE_LOCK('pp_tg_connection_test')");}
}
function pp_tg_save_locked(PDO $db,array $input,int $admin,bool $disconnect=false): void {
    $revision=pp_tg_revision($input['revision']??null);
    $ids=$disconnect?[]:pp_tg_admin_ids($input['admin_ids']??[]);
    $token=$input['bot_token']??'';if(!is_string($token))throw new InvalidArgumentException('Check the bot token.');
    $token=trim($token);
    if(!$disconnect&&$token!==''&&!pp_tg_token($token))throw new InvalidArgumentException('Enter a valid BotFather token.');
    $db->beginTransaction();
    try{
        $old=pp_tg_config($db,true);
        if((int)$old['revision']!==$revision)throw new DomainException('Settings changed elsewhere. Reload and try again.');
        $replace=$disconnect||$token!=='';
        if($replace&&($old['transport_mode']??'polling')==='webhook')throw new DomainException('Switch to Long Polling successfully before replacing or disconnecting the bot.');
        $cipher=$disconnect?null:($token!==''?pp_tg_encrypt($token):$old['token_cipher']);
        if(!$disconnect&&$cipher===null&&$ids)throw new InvalidArgumentException('Add a bot token before saving administrators.');
        $flags=array_map(static fn($key)=>!$disconnect&&($input[$key]??null)==='1'?1:0,['notify_new','notify_messages','notify_media']);
        $enabled=!$disconnect&&($input['notifications_enabled']??null)==='1';
        if($enabled&&(!$cipher||!$ids||$replace||$ids!==$old['ids']||$old['check_state']!=='ok'||!array_filter(pp_tg_public($old)['admin_results'],static fn($r)=>$r['state']==='connected')))throw new DomainException('Save the token and administrator IDs, then test successfully before enabling notifications.');
        $clearResults=$replace||$ids!==$old['ids']||$old['check_state']==='checking';
        $reset=($replace||$old['check_state']==='checking')?',bot_id=NULL,bot_username=NULL,checked_at=NULL,check_state=NULL,webhook_present=NULL,pending_updates=NULL':'';
        pp_query($db,'UPDATE telegram_integration SET token_cipher=?,admin_ids=?,notify_new=?,notify_messages=?,notify_media=?,notifications_enabled=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP()'.$reset.($replace?',poll_offset=0,poll_cursor_at=NULL,transport_state=NULL,transport_checked_at=NULL,transport_error_at=NULL,inbound_seen_at=NULL,webhook_seen_at=NULL':'').($clearResults?',admin_results=NULL':'').' WHERE id=1',array_merge([$cipher,json_encode($ids,JSON_THROW_ON_ERROR)],$flags,[$enabled?1:0,$admin]));
        pp_audit($db,$admin,$disconnect?'telegram_disconnected':'telegram_settings_saved');
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
// Fixed HTTPS destination and method allowlist. Never log URLs, tokens, response bodies or cURL errors.
function pp_tg_call(string $token,string $method,array $data=[],bool $multipart=false): array {
    if(!pp_tg_token($token)||!in_array($method,['getMe','getWebhookInfo','sendMessage','getUpdates','answerCallbackQuery','getFile','sendPhoto','sendVoice','sendDocument','deleteMessages','setWebhook','deleteWebhook'],true))throw new InvalidArgumentException('Unsupported Telegram request.');
    if(!function_exists('curl_init'))return ['ok'=>false,'state'=>'curl_missing'];
    $ch=curl_init('https://api.telegram.org/bot'.$token.'/'.$method);
    if($ch===false)return ['ok'=>false,'state'=>'network_error'];
    $body='';$maxResponse=$method==='getUpdates'?524288:65536;
    try{
        curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>$multipart?$data:json_encode((object)$data,JSON_THROW_ON_ERROR),
            CURLOPT_HTTPHEADER=>$multipart?['Accept: application/json']:['Content-Type: application/json','Accept: application/json'],
            CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>$multipart?20:8,CURLOPT_FOLLOWLOCATION=>false,
            CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
            CURLOPT_WRITEFUNCTION=>static function($ch,string $chunk)use(&$body,$maxResponse): int {if(strlen($body)+strlen($chunk)>$maxResponse)return 0;$body.=$chunk;return strlen($chunk);}]);
        $success=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
        if($success===false)return ['ok'=>false,'state'=>'network_error'];
        $json=json_decode($body,true,32,JSON_BIGINT_AS_STRING);
        if(!is_array($json))return ['ok'=>false,'state'=>'api_error'];
        if($status===200&&($json['ok']??null)===true&&(is_array($json['result']??null)||(in_array($method,['answerCallbackQuery','deleteMessages','setWebhook','deleteWebhook'],true)&&($json['result']??null)===true)))return ['ok'=>true,'result'=>$json['result']];
        return ['ok'=>false,'retry_after'=>max(0,(int)($json['parameters']['retry_after']??0)),'state'=>match($status){401,404=>'invalid_token',403=>'not_reachable',429=>'rate_limited',400=>'request_rejected',default=>'api_error'}];
    }finally{curl_close($ch);}
}
function pp_tg_state_label(?string $state): string {
    return match($state){'ok'=>'Connection verified','invalid_token'=>'Token rejected','network_error'=>'Telegram unreachable','curl_missing'=>'PHP cURL required','rate_limited'=>'Telegram rate limit','not_reachable'=>'Recipient unavailable','request_rejected'=>'Request rejected','api_error'=>'Telegram API error','secret_error'=>'Saved token unavailable','checking'=>'Check in progress',default=>'Not tested'};
}
function pp_tg_delivery_result(string $id,array $response): array {
    $chat=$response['result']['chat']??[];
    if(($response['ok']??false)===true&&($chat['type']??null)==='private'&&pp_tg_id($chat['id']??null)===$id&&!empty($response['result']['message_id']))return ['id'=>$id,'state'=>'connected','label'=>'Test message accepted'];
    $state=$response['state']??'api_error';
    return ['id'=>$id,'state'=>in_array($state,['request_rejected','not_reachable'],true)?'failed':'unknown','label'=>match($state){
        'request_rejected'=>'Chat unavailable. Check ID and press Start.',
        'not_reachable'=>'Bot blocked or chat unavailable.',
        'rate_limited'=>'Telegram rate limit. Retry later.',
        'network_error'=>'Network error. Delivery not confirmed.',
        'invalid_token'=>'Token rejected. Delivery not confirmed.',
        default=>'Delivery not confirmed.'
    }];
}
function pp_tg_test(PDO $db,int $admin,int $revision): array {
    if((int)$db->query("SELECT GET_LOCK('pp_tg_connection_test',0)")->fetchColumn()!==1)throw new DomainException('A connection test is already running.');
    try{return pp_tg_test_locked($db,$admin,$revision);}
    finally{$db->query("SELECT RELEASE_LOCK('pp_tg_connection_test')");}
}
function pp_tg_test_locked(PDO $db,int $admin,int $revision): array {
    $db->beginTransaction();
    try{
        $row=pp_tg_config($db,true);
        if((int)$row['revision']!==$revision||empty($row['token_cipher']))throw new DomainException('Save your bot token first or reload changed settings.');
        if($row['checked_at']&&strtotime($row['checked_at'].' UTC')>time()-60)throw new DomainException('Wait 60 seconds between connection tests.');
        pp_query($db,"UPDATE telegram_integration SET checked_at=UTC_TIMESTAMP(),check_state='checking',admin_results=NULL WHERE id=1");
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
    $state='secret_error';$botId=$username=null;$webhook=$pending=null;$results=[];
    try{
        $token=pp_tg_decrypt($row['token_cipher']);$me=pp_tg_call($token,'getMe');
        $state=$me['ok']?'api_error':$me['state'];
        if($me['ok']){
            $result=$me['result'];$botId=pp_tg_id($result['id']??null);
            $username=is_string($result['username']??null)&&preg_match('/\A[A-Za-z0-9_]{1,64}\z/',$result['username'])?$result['username']:null;
            if($botId&&$username&&($result['is_bot']??null)===true){
                $info=pp_tg_call($token,'getWebhookInfo');
                if($info['ok']&&is_string($info['result']['url']??null)){
                    $state='ok';$webhook=$info['result']['url']!==''?1:0;$pending=max(0,min(4294967295,(int)($info['result']['pending_update_count']??0)));
                }else $state=$info['ok']?'api_error':$info['state'];
            }
        }
    }catch(Throwable $e){$state='secret_error';}
    foreach($row['ids'] as $id){
        // Only the saved allowlist is used. Stop if configuration was replaced/revoked during the test.
        if((int)pp_query($db,'SELECT revision FROM telegram_integration WHERE id=1')->fetchColumn()!==$revision)throw new DomainException('Settings changed during the test. Save and test again.');
        if($state!=='ok'){$results[]=['id'=>$id,'state'=>'unknown','label'=>'Bot connection not verified'];continue;}
        try{$result=pp_tg_call($token,'sendMessage',['chat_id'=>$id,'text'=>"I as Idea — Partner Console\nConnection test: this Telegram account can receive support notifications.",'disable_notification'=>true]);$results[]=pp_tg_delivery_result($id,$result);}
        catch(Throwable $e){$results[]=['id'=>$id,'state'=>'unknown','label'=>'Delivery not confirmed.'];}
    }
    $changed=pp_query($db,'UPDATE telegram_integration SET check_state=?,bot_id=?,bot_username=?,webhook_present=?,pending_updates=?,admin_results=? WHERE id=1 AND revision=?',[$state,$state==='ok'?$botId:null,$state==='ok'?$username:null,$webhook,$pending,json_encode($results,JSON_THROW_ON_ERROR),$revision])->rowCount();
    if(!$changed)throw new DomainException('Settings changed during the test. Run it again.');
    pp_audit($db,$admin,'telegram_connection_test',$state==='ok'?'success':'denied');
    $public=pp_tg_public(pp_tg_config($db));
    if((int)$public['revision']!==$revision)throw new DomainException('Settings changed during the test. Save and test again.');
    return ['message'=>pp_tg_state_label($state).'.','settings'=>$public,'state_label'=>pp_tg_state_label($state),'checked_label'=>pp_date($public['checked_at'])];
}
