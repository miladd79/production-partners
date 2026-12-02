<?php
declare(strict_types=1);
if (!defined('PP_CONSOLE_ENTRY')) { http_response_code(404); exit; }

require_once __DIR__.'/chat-media.php';
require_once __DIR__.'/telegram-notifications.php';
require_once __DIR__.'/chat-push.php';

function pp_chat_migrate(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS chat_conversations (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, public_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
        token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL, email VARCHAR(254) NOT NULL, phone VARCHAR(40) NOT NULL,
        status ENUM('waiting','active','resolved') NOT NULL DEFAULT 'waiting',
        unread_admin INT UNSIGNED NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, waiting_since DATETIME NULL, fallback_sent_at DATETIME NULL,
        INDEX(status,updated_at), INDEX(waiting_since)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db->exec("CREATE TABLE IF NOT EXISTS chat_messages (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, conversation_id BIGINT UNSIGNED NOT NULL,
        request_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        sender ENUM('visitor','admin','system') NOT NULL, body TEXT NOT NULL,
        admin_id BIGINT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY chat_request(conversation_id,request_id), INDEX(conversation_id,id),
        FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db->exec("CREATE TABLE IF NOT EXISTS chat_rate_limits (
        bucket_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        window_started DATETIME NOT NULL, attempts INT UNSIGNED NOT NULL
    ) ENGINE=InnoDB");
    pp_query($db,"INSERT IGNORE INTO schema_migrations(version) VALUES (?)",['14.1.001']);
}
function pp_chat_retention_migrate(PDO $db): void {
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.1.002'])->fetchColumn())return;
    $db->exec("CREATE TABLE IF NOT EXISTS chat_contacts (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, source_reference CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL, email VARCHAR(254) NOT NULL, phone VARCHAR(40) NOT NULL,
        marketing_email_at DATETIME NULL, marketing_revoked_at DATETIME NULL, marketing_notice VARCHAR(32) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(created_at,id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db->exec("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS read_at DATETIME NULL");
    $db->exec("ALTER TABLE chat_conversations ADD INDEX IF NOT EXISTS chat_expiry (updated_at)");
    // Old support-only contacts never acquire marketing permission during migration.
    $db->exec("INSERT IGNORE INTO chat_contacts(source_reference,name,email,phone,created_at) SELECT public_id,name,email,phone,created_at FROM chat_conversations");
    $db->exec("UPDATE chat_conversations SET unread_admin=(SELECT COUNT(*) FROM chat_messages WHERE conversation_id=chat_conversations.id AND sender='visitor' AND read_at IS NULL)");
    $db->exec("UPDATE chat_conversations SET status='active',waiting_since=NULL WHERE status='resolved'");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.1.002']);
}
function pp_chat_presence_migrate(PDO $db): void {
    if(pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.1.003'])->fetchColumn())return;
    $db->exec("ALTER TABLE chat_conversations ADD COLUMN IF NOT EXISTS visitor_last_seen_at DATETIME NULL");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.1.003']);
}
function pp_chat_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.2.001'])->fetchColumn();
}
// Presence is separate from the retention clock.
function pp_chat_touch_presence(PDO $db,int $id): void {
    pp_query($db,"UPDATE chat_conversations SET visitor_last_seen_at=UTC_TIMESTAMP() WHERE id=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>'resolved' AND (visitor_last_seen_at IS NULL OR visitor_last_seen_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 4 SECOND))",[$id]);
}
function pp_chat_presence(array $c): array {
    $last=$c['visitor_last_seen_at']??null;
    $seen=$last?strtotime($last.' UTC'):false;
    return ['online'=>$seen!==false&&$seen>=time()-30,'last_seen_at'=>$seen!==false?gmdate('Y-m-d\TH:i:s\Z',$seen):null];
}
function pp_chat_unread_visitor(PDO $db,int $id): int {
    return (int)pp_query($db,"SELECT COUNT(*) FROM chat_messages WHERE conversation_id=? AND sender='admin' AND read_at IS NULL",[$id])->fetchColumn();
}
function pp_chat_latest_incoming(PDO $db,?int $conversation=null): string {
    if($conversation!==null)return (string)pp_query($db,"SELECT COALESCE(MAX(id),0) FROM chat_messages WHERE conversation_id=? AND sender IN ('admin','system')",[$conversation])->fetchColumn();
    return (string)pp_query($db,"SELECT COALESCE(MAX(m.id),0) FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id WHERE m.sender='visitor' AND c.status<>'resolved' AND c.updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)")->fetchColumn();
}
function pp_chat_prune(PDO $db,int $limit=100): int {
    // Preserve the separate contact record. Never delete a conversation whose contact copy is missing.
    $limit=max(1,min(1000,$limit));
    return $db->exec("DELETE FROM chat_conversations WHERE updated_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)
        AND EXISTS (SELECT 1 FROM chat_contacts WHERE source_reference=chat_conversations.public_id) ORDER BY updated_at LIMIT ".$limit);
}
// Revocation closes the conversation, invalidates access via the old token,
 // and preserves its independent contact record and original retention deadline.
function pp_chat_revoke(PDO $db,string $reference,int $adminId): void {
    $db->beginTransaction();
    try{
        $c=pp_query($db,'SELECT id,status FROM chat_conversations WHERE public_id=? FOR UPDATE',[$reference])->fetch();
        if($c&&$c['status']!=='resolved'){
            pp_query($db,"UPDATE chat_conversations SET status='resolved',waiting_since=NULL,unread_admin=0 WHERE id=?",[$c['id']]);
            pp_audit($db,$adminId,'chat_revoke');
        }
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_chat_mark_read(PDO $db,int $id,string $reader,mixed $ids): void {
    if(!in_array($reader,['visitor','admin'],true)||!is_array($ids)||!array_is_list($ids)||count($ids)>100||!$ids)throw new InvalidArgumentException('Invalid read receipt.');
    foreach($ids as $v)if(!is_string($v)||!preg_match('/\A[1-9][0-9]{0,19}\z/',$v))throw new InvalidArgumentException('Invalid message reference.');
    $ids=array_values(array_unique($ids));$sender=$reader==='admin'?'visitor':'admin';
    $db->beginTransaction();
    try{
        $c=pp_query($db,"SELECT id FROM chat_conversations WHERE id=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>'resolved' FOR UPDATE",[$id])->fetch();
        if(!$c)throw new DomainException('Conversation expired.');
        $marks=implode(',',array_fill(0,count($ids),'?'));
        pp_query($db,"UPDATE chat_messages SET read_at=UTC_TIMESTAMP() WHERE conversation_id=? AND sender=? AND read_at IS NULL AND id IN ($marks)",array_merge([$id,$sender],$ids));
        if($reader==='admin')pp_query($db,"UPDATE chat_conversations SET unread_admin=(SELECT COUNT(*) FROM chat_messages WHERE conversation_id=? AND sender='visitor' AND read_at IS NULL) WHERE id=?",[$id,$id]);
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_chat_enabled(): bool {
    $forwarded=isset($_SERVER['HTTP_FORWARDED'])||isset($_SERVER['HTTP_X_FORWARDED_FOR'])||isset($_SERVER['HTTP_X_FORWARDED_HOST'])||isset($_SERVER['HTTP_X_FORWARDED_PROTO']);
    return (pp_local()&&!$forwarded) || (pp_https() && getenv('PP_CHAT_ENABLED')==='1');
}
function pp_chat_whatsapp(): ?string {
    require_once dirname(__DIR__).'/config/chat-contact.php';
    return pp_chat_contact_url();
}
function pp_chat_token(mixed $v): bool {return is_string($v)&&preg_match('/\A[a-f0-9]{64}\z/',$v)===1;}
function pp_chat_request_id(mixed $v): string {
    if(!is_string($v)||!preg_match('/\A[a-f0-9]{32}\z/',$v))throw new InvalidArgumentException('Invalid message reference.');
    return $v;
}
function pp_chat_public_id(mixed $v): string {
    if(!is_string($v)||!preg_match('/\A[a-f0-9]{24}\z/',$v))throw new InvalidArgumentException('Invalid conversation.');
    return $v;
}
function pp_chat_text(mixed $v,int $max): string {
    if(!is_string($v)||strlen($v)>$max||!preg_match('//u',$v)||preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/',$v))throw new InvalidArgumentException('Invalid text.');
    $v=trim($v);if($v==='')throw new InvalidArgumentException('Required text is missing.');return $v;
}
function pp_chat_contact(array $in): array {
    $name=pp_chat_text($in['name']??null,120);
    $email=pp_chat_text($in['email']??null,254);
    $phone=pp_chat_text($in['phone']??null,40);
    if(!filter_var($email,FILTER_VALIDATE_EMAIL)||!preg_match('/\A[+0-9(). -]{7,40}\z/',$phone)||strlen(preg_replace('/\D/','',$phone))<7||strlen(preg_replace('/\D/','',$phone))>15)throw new InvalidArgumentException('Check your contact information.');
    if(($in['notice']??false)!==true)throw new InvalidArgumentException('Please acknowledge the privacy notice.');
    return [$name,$email,$phone];
}
function pp_chat_rate(PDO $db,string $kind,string $key,int $max): void {
    $secret=pp_env('PP_CONSOLE_KEY');if(strlen($secret)<32)throw new RuntimeException('Invalid private key');
    $bucket=hash_hmac('sha256','chat:'.$kind.':'.$key,$secret);
    $db->beginTransaction();
    try{
        pp_query($db,'INSERT INTO chat_rate_limits(bucket_key,window_started,attempts) VALUES (?,UTC_TIMESTAMP(),0) ON DUPLICATE KEY UPDATE bucket_key=bucket_key',[$bucket]);
        $r=pp_query($db,'SELECT attempts,window_started<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) AS expired FROM chat_rate_limits WHERE bucket_key=? FOR UPDATE',[$bucket])->fetch();
        if((int)$r['expired']){pp_query($db,'UPDATE chat_rate_limits SET attempts=0,window_started=UTC_TIMESTAMP() WHERE bucket_key=?',[$bucket]);$r['attempts']=0;}
        if((int)$r['attempts'] >= $max)throw new OverflowException('Please wait before trying again.');
        pp_query($db,'UPDATE chat_rate_limits SET attempts=attempts+1 WHERE bucket_key=?',[$bucket]);$db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_chat_by_token(PDO $db,string $token): ?array {
    if(!pp_chat_token($token))return null;
    return pp_query($db,'SELECT * FROM chat_conversations WHERE token_hash=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>\'resolved\'',[hash('sha256',$token)])->fetch()?:null;
}
function pp_chat_start(PDO $db,string $token,array $in): array {
    $existing=pp_chat_by_token($db,$token);if($existing)return $existing;
    [$name,$email,$phone]=pp_chat_contact($in);
    $db->beginTransaction();
    try{
        $inserted=pp_query($db,'INSERT IGNORE INTO chat_conversations(public_id,token_hash,name,email,phone) VALUES (?,?,?,?,?)',[bin2hex(random_bytes(12)),hash('sha256',$token),$name,$email,$phone])->rowCount()===1;
        $c=pp_chat_by_token($db,$token)??throw new DomainException('Conversation expired. Start again.');
        if($inserted&&pp_tg_notifications_ready($db)&&($in['telegram_notice']??null)==='telegram-support-v1'){
            pp_query($db,'UPDATE chat_conversations SET telegram_notice=1 WHERE id=?',[$c['id']]);
        }
        $marketing=($in['marketing_email']??false)===true;
        $marketingNotice=($in['marketing_notice']??null)==='chat-email-v2'?'chat-email-v2':'chat-email-v1';
        pp_query($db,"INSERT IGNORE INTO chat_contacts(source_reference,name,email,phone,marketing_email_at,marketing_notice) VALUES (?,?,?,?,IF(?,UTC_TIMESTAMP(),NULL),?)",[$c['public_id'],$c['name'],$c['email'],$c['phone'],$marketing?1:0,$marketing?$marketingNotice:null]);
        // Notify on the first actual visitor message, not on contact registration.
        $db->commit();return $c;
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_chat_messages(PDO $db,int $id,int $after=0): array {
    $rows=pp_query($db,'SELECT m.id,m.sender,m.body,m.created_at,m.read_at,a.kind,a.mime,a.bytes,a.width,a.height FROM chat_messages m LEFT JOIN chat_media a ON a.message_id=m.id WHERE m.conversation_id=? AND m.id>? ORDER BY m.id LIMIT 500',[$id,max(0,$after)])->fetchAll();
    return array_map(static fn($r)=>['id'=>(string)$r['id'],'sender'=>$r['sender'],'body'=>$r['body'],'at'=>str_replace(' ','T',$r['created_at']).'Z','read'=>$r['read_at']!==null,'media'=>$r['kind']===null?null:['kind'=>$r['kind'],'mime'=>$r['mime'],'bytes'=>(int)$r['bytes'],'width'=>(int)$r['width'],'height'=>(int)$r['height']]],$rows);
}
function pp_chat_append(PDO $db,int $id,string $sender,string $body,string $request,?int $admin=null,?array $media=null,?array $telegram=null): void {
    if(!in_array($sender,['visitor','admin'],true))throw new InvalidArgumentException('Invalid sender.');
    $body=$media!==null&&$body===''?'':pp_chat_text($body,6000);$request=pp_chat_request_id($request);
    $db->beginTransaction();
    try{
        $c=pp_query($db,'SELECT status FROM chat_conversations WHERE id=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) FOR UPDATE',[$id])->fetch();
        if(!$c||$c['status']==='resolved')throw new DomainException('Conversation unavailable.');
        if($telegram!==null&&($sender!=='admin'||!pp_tg_session_valid($db,$telegram,$id)))throw new DomainException('Telegram reply session expired.');
        $prior=pp_query($db,'SELECT m.sender,m.body,a.sha256,a.kind FROM chat_messages m LEFT JOIN chat_media a ON a.message_id=m.id WHERE m.conversation_id=? AND m.request_id=?',[$id,$request])->fetch();
        if($prior){if($prior['sender']!==$sender||$prior['body']!==$body||$prior['sha256']!==($media['sha256']??null)||$prior['kind']!==($media['kind']??null))throw new DomainException('Message reference already used.');$db->commit();return;}
        if((int)pp_query($db,'SELECT COUNT(*) FROM chat_messages WHERE conversation_id=?',[$id])->fetchColumn()>=490)throw new DomainException('Conversation limit reached. Please contact us directly.');
        if($media!==null&&(int)pp_query($db,'SELECT COALESCE(SUM(a.bytes),0) FROM chat_media a JOIN chat_messages m ON m.id=a.message_id WHERE m.conversation_id=?',[$id])->fetchColumn()+$media['bytes']>50*1024*1024)throw new DomainException('Conversation attachment limit reached.');
        pp_query($db,'INSERT INTO chat_messages(conversation_id,request_id,sender,body,admin_id) VALUES (?,?,?,?,?)',[$id,$request,$sender,$body,$admin]);
        $messageId=$db->lastInsertId();
        if($telegram!==null)pp_query($db,'UPDATE chat_messages SET telegram_actor=? WHERE id=?',[$telegram['actor'],$messageId]);
        if($media!==null){
            $stmt=$db->prepare('INSERT INTO chat_media(message_id,kind,mime,bytes,sha256,width,height,content) VALUES (?,?,?,?,?,?,?,?)');
            foreach([$messageId,$media['kind'],$media['mime'],$media['bytes'],$media['sha256'],$media['width'],$media['height']] as $i=>$v)$stmt->bindValue($i+1,$v,$v===null?PDO::PARAM_NULL:(is_int($v)?PDO::PARAM_INT:PDO::PARAM_STR));
            $stmt->bindValue(8,$media['content'],PDO::PARAM_LOB);$stmt->execute();
        }
        if($sender==='visitor')pp_query($db,"UPDATE chat_conversations SET status='waiting',waiting_since=COALESCE(waiting_since,UTC_TIMESTAMP()),unread_admin=unread_admin+1,updated_at=UTC_TIMESTAMP() WHERE id=?",[$id]);
        else pp_query($db,"UPDATE chat_conversations SET status='active',waiting_since=NULL,fallback_sent_at=NULL,updated_at=UTC_TIMESTAMP() WHERE id=?",[$id]);
        if($sender==='visitor')pp_tg_enqueue($db,$id,(string)$messageId,$media['kind']??'text');
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_chat_fallback(PDO $db,int $id): void {
    $wa=pp_chat_whatsapp();if(!$wa)return;
    $db->beginTransaction();
    try{
        $c=pp_query($db,"SELECT status,waiting_since,fallback_sent_at,waiting_since<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 3 MINUTE) AS due FROM chat_conversations WHERE id=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) FOR UPDATE",[$id])->fetch();
        if($c&&$c['status']==='waiting'&&$c['fallback_sent_at']===null&&(int)$c['due']===1){
            // Row lock serializes human replies and automated fallback.
            pp_query($db,"INSERT INTO chat_messages(conversation_id,request_id,sender,body) VALUES (?,?,'system',?)",[$id,bin2hex(random_bytes(16)),"Thanks for your patience! Our team may be busy assisting other clients. For a faster response, feel free to reach us on WhatsApp."]);
            pp_query($db,'UPDATE chat_conversations SET fallback_sent_at=UTC_TIMESTAMP() WHERE id=?',[$id]);
        }
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function pp_chat_snapshot(PDO $db,array $c): array {
    return ['reference'=>$c['public_id'],'status'=>$c['status'],'messages'=>pp_chat_messages($db,(int)$c['id']),'unread_visitor'=>pp_chat_unread_visitor($db,(int)$c['id']),'latest_incoming'=>pp_chat_latest_incoming($db,(int)$c['id']),'whatsapp'=>pp_chat_whatsapp()];
}
function pp_chat_json(int $status,array $payload): never {
    http_response_code($status);echo json_encode($payload,JSON_INVALID_UTF8_SUBSTITUTE|JSON_UNESCAPED_UNICODE);exit;
}
function pp_chat_http(): string {
    header('Content-Type: application/json; charset=UTF-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('X-Robots-Tag: noindex, nofollow');
    $m=$_SERVER['REQUEST_METHOD']??'';
    if(!in_array($m,['GET','POST'],true)){header('Allow: GET, POST');pp_chat_json(405,['error'=>'Method not allowed.']);}
    if(!pp_https()&&!pp_local())pp_chat_json(404,['error'=>'Unavailable.']);
    $host=$_SERVER['HTTP_HOST']??'';
    $origin=(pp_https()?'https':'http').'://'.$host;
    if(!preg_match('/\A[a-zA-Z0-9.-]+(?::[0-9]{1,5})?\z/',$host)||in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'',['cross-site','same-site'],true)||($m==='POST'&&($_SERVER['HTTP_ORIGIN']??'')!==$origin))pp_chat_json(403,['error'=>'Invalid request origin.']);
    return $m;
}
function pp_chat_input(): array {
    if(strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json')pp_chat_json(415,['error'=>'JSON required.']);
    if((int)($_SERVER['CONTENT_LENGTH']??0)>16384)pp_chat_json(413,['error'=>'Request too large.']);
    $raw=file_get_contents('php://input',false,null,0,16385);
    if($raw===false||strlen($raw)>16384)pp_chat_json(413,['error'=>'Request too large.']);
    $in=json_decode($raw,true,12,JSON_THROW_ON_ERROR);if(!is_array($in)||array_is_list($in))throw new InvalidArgumentException('Invalid request.');return $in;
}
function pp_chat_failure(Throwable $e): never {
    if($e instanceof InvalidArgumentException||$e instanceof JsonException)pp_chat_json(422,['error'=>'Check the information and try again.']);
    if($e instanceof DomainException)pp_chat_json(409,['error'=>$e->getMessage()]);
    if($e instanceof OverflowException){header('Retry-After: 60');pp_chat_json(429,['error'=>'Please wait before trying again.']);}
    $id=bin2hex(random_bytes(6));error_log('Live chat ['.$id.'] '.get_class($e));pp_chat_json(503,['error'=>'Chat is temporarily unavailable. Please contact us directly.','error_id'=>$id]);
}
