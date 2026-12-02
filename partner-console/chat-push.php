<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
function pp_push_migrate(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS chat_push_subscriptions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      endpoint_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
      scope ENUM('visitor','admin') NOT NULL,
      conversation_id BIGINT UNSIGNED NULL, admin_session_id BIGINT UNSIGNED NULL,
      subscription_json TEXT NOT NULL, cursor_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
      next_check DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX push_due(next_check,id), INDEX push_visitor(conversation_id), INDEX push_admin(admin_session_id),
      FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
      FOREIGN KEY(admin_session_id) REFERENCES admin_sessions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.005']);
}
function pp_push_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.3.008'])->fetchColumn();
}
function pp_push_delivery_migrate(PDO $db): void {
    $db->exec("ALTER TABLE chat_push_subscriptions ADD COLUMN IF NOT EXISTS delivery_state ENUM('idle','uncertain','accepted','failed','skipped') NOT NULL DEFAULT 'idle'");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.008']);
}
// Runtime and keys must live outside both the web root and repository.
function pp_push_dir(): ?string {
    $raw=getenv('PP_PUSH_RUNTIME');if(!$raw)return null;$path=realpath($raw);if(!$path||!is_dir($path))return null;
    $normalize=static fn($p)=>strtolower(str_replace('\\','/',$p));
    $p=$normalize($path);
    foreach([realpath(dirname(__DIR__)),realpath($_SERVER['DOCUMENT_ROOT']??dirname(__DIR__))] as $base)if($base&&($p===$normalize($base)||str_starts_with($p,rtrim($normalize($base),'/').'/')))return null;
    return $path;
}
function pp_push_decode(string $s,int $length): ?string {
    if(!preg_match('/\A[A-Za-z0-9_-]+\z/',$s))return null;
    $v=base64_decode(strtr($s,'-_','+/'),true);
    return $v!==false&&strlen($v)===$length&&rtrim(strtr(base64_encode($v),'+/','-_'),'=')===$s?$v:null;
}
function pp_push_keys(): ?array {
    $dir=pp_push_dir();if(!$dir||!is_file($dir.'/vendor/autoload.php')||!is_file($dir.'/vapid.json')||!function_exists('curl_init'))return null;
    $file=file_get_contents($dir.'/vapid.json',false,null,0,4096);if($file===false)return null;
    $keys=json_decode($file,true);
    if(!is_array($keys)||!is_string($keys['publicKey']??null)||!is_string($keys['privateKey']??null)||!pp_push_decode($keys['publicKey'],65)||!pp_push_decode($keys['privateKey'],32))return null;
    return ['publicKey'=>$keys['publicKey'],'privateKey'=>$keys['privateKey']];
}
function pp_push_endpoint(mixed $value): ?string {
    if(!is_string($value)||strlen($value)>2048||preg_match('/[\x00-\x20\x7f\\\\]/',$value))return null;
    $u=parse_url($value);if(!$u||($u['scheme']??null)!=='https'||isset($u['user'])||isset($u['pass'])||isset($u['port'])||isset($u['fragment'])||empty($u['path']))return null;
    $host=strtolower($u['host']??'');
    // Known browser push providers only. Do not send to arbitrary user-controlled hosts.
    if(!in_array($host,['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'],true)&&!preg_match('/\A[a-z0-9-]+\.notify\.windows\.com\z/',$host))return null;
    if($host==='fcm.googleapis.com'&&!str_starts_with($u['path'],'/fcm/send/'))return null;
    if($host==='updates.push.services.mozilla.com'&&!str_starts_with($u['path'],'/wpush/'))return null;
    return $value;
}
function pp_push_subscription(mixed $input): array {
    if(!is_array($input)||!($endpoint=pp_push_endpoint($input['endpoint']??null))||!is_array($input['keys']??null))throw new InvalidArgumentException('Unsupported push subscription.');
    $p=$input['keys']['p256dh']??null;$a=$input['keys']['auth']??null;
    if(!is_string($p)||!is_string($a)||!($raw=pp_push_decode($p,65))||ord($raw[0])!==4||!pp_push_decode($a,16))throw new InvalidArgumentException('Invalid push subscription keys.');
    return ['endpoint'=>$endpoint,'keys'=>['p256dh'=>$p,'auth'=>$a],'contentEncoding'=>'aes128gcm'];
}
function pp_push_status(PDO $db,string $scope,int $owner): array {
    $keys=pp_push_ready($db)?pp_push_keys():null;
    return ['available'=>$keys!==null,'public_key'=>$keys['publicKey']??null];
}
function pp_push_manage(PDO $db,string $scope,int $owner,array $in): array {
    if(!pp_push_ready($db))throw new DomainException('Push migration required.');
    $action=$in['action']??null;
    $column=$scope==='admin'?'admin_session_id':'conversation_id';
    if($action==='check'){
        $sub=pp_push_subscription($in['subscription']??null);
        $row=pp_query($db,"SELECT subscription_json FROM chat_push_subscriptions WHERE endpoint_hash=? AND scope=? AND $column=?",[hash('sha256',$sub['endpoint']),$scope,$owner])->fetch();
        $prior=$row?json_decode($row['subscription_json'],true):null;
        return ['registered'=>is_array($prior)&&hash_equals((string)($prior['keys']['auth']??''),$sub['keys']['auth'])&&hash_equals((string)($prior['keys']['p256dh']??''),$sub['keys']['p256dh'])];
    }
    if($action==='unsubscribe'){
        $endpoint=pp_push_endpoint($in['endpoint']??null);if(!$endpoint)throw new InvalidArgumentException('Invalid subscription.');
        pp_query($db,"DELETE FROM chat_push_subscriptions WHERE endpoint_hash=? AND scope=? AND $column=?",[hash('sha256',$endpoint),$scope,$owner]);
        return ['ok'=>true];
    }
    if($action!=='subscribe'||!pp_push_keys())throw new DomainException('Web Push is not configured on this server.');
    $sub=pp_push_subscription($in['subscription']??null);$hash=hash('sha256',$sub['endpoint']);
    pp_chat_rate($db,'push-subscribe',$scope.':'.$owner,8);
    $cursor=pp_chat_latest_incoming($db,$scope==='visitor'?$owner:null);
    $db->beginTransaction();
    try{
        // Serialize the per-owner quota across registrations of different endpoints.
        if($scope==='visitor'){
            if(!pp_query($db,"SELECT id FROM chat_conversations WHERE id=? AND status<>'resolved' AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) FOR UPDATE",[$owner])->fetchColumn())throw new DomainException('Conversation expired.');
        }else{
            if(!pp_query($db,"SELECT s.id FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id WHERE s.id=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP() AND s.last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) AND s.session_version=u.session_version AND u.must_change_password=0 FOR UPDATE",[$owner])->fetchColumn())throw new DomainException('Sign in again.');
        }
        $old=pp_query($db,'SELECT * FROM chat_push_subscriptions WHERE endpoint_hash=? FOR UPDATE',[$hash])->fetch();
        // Rebinding on a new authenticated session requires possession of the full
        // subscription, including its authentication key. Never return stored endpoint data.
        if($old){
            $prior=json_decode($old['subscription_json'],true);
            if($old['scope']!==$scope||!hash_equals((string)($prior['keys']['auth']??''),$sub['keys']['auth'])||!hash_equals((string)($prior['keys']['p256dh']??''),$sub['keys']['p256dh']))throw new DomainException('Reset browser push subscription and retry.');
        }
        $count=(int)pp_query($db,"SELECT COUNT(*) FROM chat_push_subscriptions WHERE scope=? AND $column=? AND endpoint_hash<>?",[$scope,$owner,$hash])->fetchColumn();
        if($count>=5)throw new DomainException('Too many subscriptions. Disable another browser first.');
        $conversation=$scope==='visitor'?$owner:null;$session=$scope==='admin'?$owner:null;
        if($old){
            $same=(string)$old[$column]===(string)$owner;
            pp_query($db,'UPDATE chat_push_subscriptions SET conversation_id=?,admin_session_id=?,subscription_json=?,cursor_id=?,delivery_state=?,next_check=UTC_TIMESTAMP() WHERE id=?',[$conversation,$session,json_encode($sub,JSON_THROW_ON_ERROR),$same?$old['cursor_id']:$cursor,$same?$old['delivery_state']:'idle',$old['id']]);
        }else pp_query($db,'INSERT INTO chat_push_subscriptions(endpoint_hash,scope,conversation_id,admin_session_id,subscription_json,cursor_id) VALUES (?,?,?,?,?,?)',[$hash,$scope,$conversation,$session,json_encode($sub,JSON_THROW_ON_ERROR),$cursor]);
        $db->commit();return ['ok'=>true];
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_push_prune(PDO $db): void {
    $db->exec("DELETE p FROM chat_push_subscriptions p LEFT JOIN chat_conversations c ON c.id=p.conversation_id LEFT JOIN admin_sessions s ON s.id=p.admin_session_id LEFT JOIN admin_users u ON u.id=s.admin_id WHERE (p.scope='visitor' AND (c.id IS NULL OR c.status='resolved' OR c.updated_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY))) OR (p.scope='admin' AND (s.id IS NULL OR s.revoked_at IS NOT NULL OR s.expires_at<=UTC_TIMESTAMP() OR s.last_seen_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) OR s.session_version<>u.session_version OR u.must_change_password<>0))");
}
function pp_push_candidate(PDO $db,array $sub): ?array {
    if($sub['scope']==='visitor'){
        return pp_query($db,"SELECT m.id,c.public_id FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id WHERE c.id=? AND c.status<>'resolved' AND c.updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND m.sender IN ('admin','system') AND m.id>? AND m.read_at IS NULL AND m.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE) ORDER BY m.id DESC LIMIT 1",[$sub['conversation_id'],$sub['cursor_id']])->fetch()?:null;
    }
    return pp_query($db,"SELECT m.id,c.public_id FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id JOIN chat_messages m ON m.sender='visitor' JOIN chat_conversations c ON c.id=m.conversation_id WHERE s.id=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP() AND s.last_seen_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) AND s.session_version=u.session_version AND u.must_change_password=0 AND c.status<>'resolved' AND c.updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND m.id>? AND m.read_at IS NULL AND m.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE) ORDER BY m.id DESC LIMIT 1",[$sub['admin_session_id'],$sub['cursor_id']])->fetch()?:null;
}
function pp_push_tick(PDO $db, ?\Psr\Http\Client\ClientInterface $client = null): array {
    if(!pp_push_ready($db)||!($keys=pp_push_keys()))return ['state'=>'not_configured'];
    if((int)$db->query("SELECT GET_LOCK('pp_chat_push_worker',0)")->fetchColumn()!==1)return ['state'=>'busy'];
    $stats=['state'=>'ok','accepted'=>0,'failed'=>0,'uncertain'=>0,'skipped'=>0];
    try{
        require_once pp_push_dir().'/vendor/autoload.php';
        $client??=new \GuzzleHttp\Client(['timeout'=>6,'connect_timeout'=>3,'allow_redirects'=>false,'verify'=>true,'proxy'=>'']);
        $factory=new \GuzzleHttp\Psr7\HttpFactory();
        $sender=new \Minishlink\WebPush\WebPush(['VAPID'=>['subject'=>'mailto:info@iasidea.ca']+$keys],['TTL'=>60,'urgency'=>'normal','topic'=>'support-chat'],$client,$factory,$factory);
        pp_push_prune($db);
        $due=pp_query($db,"SELECT * FROM chat_push_subscriptions WHERE next_check<=UTC_TIMESTAMP() ORDER BY next_check,id LIMIT 20")->fetchAll();
        $attempts=0;
        foreach($due as $sub){
            if($attempts>=4)break;
            pp_query($db,'UPDATE chat_push_subscriptions SET next_check=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 SECOND) WHERE id=?',[$sub['id']]);
            $message=pp_push_candidate($db,$sub);if(!$message)continue;
            // Reserve before network I/O; no retry of uncertain deliveries. Recheck authorization
            // and unread status immediately before sending. Already in-flight alerts cannot be recalled.
            $reservation=[$sub['id'],$message['id'],$sub['conversation_id'],$sub['admin_session_id']];
            $match='id=? AND cursor_id=? AND conversation_id <=> ? AND admin_session_id <=> ?';
            $claimed=pp_query($db,"UPDATE chat_push_subscriptions SET cursor_id=?,delivery_state='uncertain' WHERE $match",[$message['id'],$sub['id'],$sub['cursor_id'],$sub['conversation_id'],$sub['admin_session_id']])->rowCount();
            if(!$claimed)continue;
            $attempts++;
            $state='skipped';
            try{
                $fresh=pp_query($db,"SELECT * FROM chat_push_subscriptions WHERE $match",$reservation)->fetch();
                if($fresh){
                    $check=$fresh;$check['cursor_id']=$sub['cursor_id'];$candidate=pp_push_candidate($db,$check);
                    if($candidate&&(string)$candidate['id']===(string)$message['id']){
                        $data=pp_push_subscription(json_decode($fresh['subscription_json'],true));
                        $payload=json_encode(['scope'=>$sub['scope'],'id'=>(string)$message['id'],'reference'=>$sub['scope']==='admin'?$message['public_id']:null],JSON_THROW_ON_ERROR);
                        $report=$sender->sendOneNotification(\Minishlink\WebPush\Subscription::create($data),$payload);
                        $code=$report->getResponse()?->getStatusCode();
                        $state=match(true){
                            $report->isSuccess()&&$code>=200&&$code<300=>'accepted',
                            $code>=300&&$code<500=>'failed',
                            default=>'uncertain'
                        };
                        if($report->isSubscriptionExpired())pp_query($db,"DELETE FROM chat_push_subscriptions WHERE $match",$reservation);
                    }
                }
            }catch(Throwable $e){$state='uncertain';error_log('Web Push delivery: '.get_class($e));}
            pp_query($db,"UPDATE chat_push_subscriptions SET delivery_state=? WHERE $match",[$state,...$reservation]);
            $stats[$state]++;
        }
        return $stats;
    }finally{$db->query("SELECT RELEASE_LOCK('pp_chat_push_worker')");}
}
