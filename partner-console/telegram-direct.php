<?php
declare(strict_types=1);
if(!defined('PP_CONSOLE_ENTRY')){http_response_code(404);exit;}
require_once __DIR__.'/telegram-cleanup.php';

function pp_tg_direct_migrate(PDO $db): void {
    $db->exec("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS telegram_actor VARCHAR(16) CHARACTER SET ascii NULL");
    $db->exec("CREATE TABLE IF NOT EXISTS telegram_reply_sessions (
        id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        recipient VARCHAR(16) CHARACTER SET ascii NOT NULL,
        conversation_id BIGINT UNSIGNED NOT NULL, revision INT UNSIGNED NOT NULL,
        cursor_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
        opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL, closed_at DATETIME NULL,
        INDEX tg_session_actor(recipient,revision,closed_at,expires_at),
        FOREIGN KEY(conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db->exec("CREATE TABLE IF NOT EXISTS telegram_reply_messages (
        session_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        telegram_message_id VARCHAR(20) CHARACTER SET ascii NOT NULL,
        direction ENUM('bot','admin') NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(session_id,telegram_message_id),
        FOREIGN KEY(session_id) REFERENCES telegram_reply_sessions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    pp_query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['14.3.004']);
}
function pp_tg_direct_ready(PDO $db): bool {
    return (bool)pp_query($db,'SELECT version FROM schema_migrations WHERE version=?',['14.3.004'])->fetchColumn();
}
function pp_tg_message_id(mixed $id): ?string {
    if(is_int($id))$id=(string)$id;
    return is_string($id)&&preg_match('/\A[1-9][0-9]{0,18}\z/',$id)?$id:null;
}
function pp_tg_active_session(PDO $db,string $actor,int $revision): ?array {
    return pp_query($db,"SELECT s.*,c.public_id,c.name FROM telegram_reply_sessions s JOIN chat_conversations c ON c.id=s.conversation_id WHERE s.recipient=? AND s.revision=? AND s.closed_at IS NULL AND s.expires_at>UTC_TIMESTAMP() AND c.telegram_notice=1 AND c.status<>'resolved' AND c.updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) ORDER BY s.opened_at DESC LIMIT 1",[$actor,$revision])->fetch()?:null;
}
function pp_tg_close_session(PDO $db,string $actor): void {
    pp_query($db,'UPDATE telegram_reply_sessions SET closed_at=UTC_TIMESTAMP() WHERE recipient=? AND closed_at IS NULL',[$actor]);
}
function pp_tg_session_record(PDO $db,string $session,string $id,string $direction): void {
    pp_query($db,'INSERT IGNORE INTO telegram_reply_messages(session_id,telegram_message_id,direction) VALUES (?,?,?)',[$session,$id,$direction]);
}
function pp_tg_reply_matches(PDO $db,array $session,mixed $reply): bool {
    $id=pp_tg_message_id($reply);if(!$id)return false;
    return (bool)pp_query($db,"SELECT telegram_message_id FROM telegram_reply_messages WHERE session_id=? AND telegram_message_id=? AND direction='bot'",[$session['id'],$id])->fetchColumn();
}
function pp_tg_session_valid(PDO $db,array $context,int $conversation): bool {
    // Called inside pp_chat_append after locking the conversation. Lock the config
    // and session so a concurrent settings save cannot authorize a stale write.
    if(!pp_tg_direct_ready($db))return false;
    $cfg=pp_tg_config($db,true);
    if(empty($cfg['notifications_enabled'])||(int)$cfg['revision']!==$context['revision']||!in_array($context['actor'],$cfg['ids'],true))return false;
    return (bool)pp_query($db,"SELECT id FROM telegram_reply_sessions WHERE id=? AND recipient=? AND conversation_id=? AND revision=? AND closed_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE",[$context['session'],$context['actor'],$conversation,$context['revision']])->fetchColumn();
}
function pp_tg_session_send(PDO $db,string $token,array $session,string $method,array $data,?array $media=null): bool {
    $cfg=pp_tg_config($db);
    $active=pp_tg_active_session($db,$session['recipient'],(int)$session['revision']);
    if(empty($cfg['notifications_enabled'])||(int)$cfg['revision']!==(int)$session['revision']||!in_array($session['recipient'],$cfg['ids'],true)||!$active||$active['id']!==$session['id'])return false;
    $data['chat_id']=$session['recipient'];
    $res=$media===null?pp_tg_call($token,$method,$data):pp_tg_upload($token,$method,$data,$media);
    if($media!==null&&in_array($method,['sendPhoto','sendVoice'],true)&&($res['state']??null)==='request_rejected'){
        $fresh=pp_tg_config($db);$active=pp_tg_active_session($db,$session['recipient'],(int)$session['revision']);
        if((int)$fresh['revision']!==(int)$session['revision']||empty($fresh['notifications_enabled'])||!$active||$active['id']!==$session['id'])return false;
        $res=pp_tg_upload($token,'sendDocument',$data,$media);
    }
    if(pp_tg_delivery_result($session['recipient'],$res)['state']!=='connected')return false;
    $id=pp_tg_message_id($res['result']['message_id']??null);if(!$id)return false;
    pp_tg_cleanup_record($db,$token,$session['id'],$session['recipient'],$id,(int)($res['result']['date']??time()));
    pp_tg_session_record($db,$session['id'],$id,'bot');return true;
}
// Telegram permits one reply_markup per message. Keep the existing inline
// callback on the conversation header and put the custom keyboard on a second message.
function pp_tg_back_keyboard(): array {
    return ['keyboard'=>[[['text'=>'← Back to notifications']]],'resize_keyboard'=>true,
        'is_persistent'=>true,'one_time_keyboard'=>false,'input_field_placeholder'=>'Reply to a conversation message'];
}
function pp_tg_is_back_command(array $msg): bool {
    return is_string($msg['text']??null)&&in_array(trim($msg['text']),['← Back to notifications','/back'],true);
}
function pp_tg_show_back_keyboard(PDO $db,string $token,array $session): bool {
    return pp_tg_session_send($db,$token,$session,'sendMessage',[
        'text'=>'Use the Back button below the message field to leave this conversation.',
        'reply_markup'=>pp_tg_back_keyboard()
    ]);
}
function pp_tg_remove_back_keyboard(PDO $db,string $token,string $actor,int $revision,string $text,?string $sessionId=null): bool {
    $cfg=pp_tg_config($db);
    if((int)$cfg['revision']!==$revision||!in_array($actor,$cfg['ids'],true)||empty($cfg['token_cipher']))return false;
    // Never hide the keyboard of a newly opened conversation.
    if(pp_tg_active_session($db,$actor,$revision))return false;
    $res=pp_tg_call($token,'sendMessage',['chat_id'=>$actor,'text'=>$text,'reply_markup'=>['remove_keyboard'=>true]]);
    $ok=pp_tg_delivery_result($actor,$res)['state']==='connected';
    if($ok&&$sessionId&&($id=pp_tg_message_id($res['result']['message_id']??null)))pp_tg_cleanup_record($db,$token,$sessionId,$actor,$id,(int)($res['result']['date']??time()));
    return $ok;
}
function pp_tg_exit_session(PDO $db,string $token,string $actor,int $revision,string $text='Back to notifications. Website history is unchanged.'): bool {
    $sessionId=pp_query($db,'SELECT id FROM telegram_reply_sessions WHERE recipient=? AND revision=? AND closed_at IS NULL ORDER BY opened_at DESC LIMIT 1',[$actor,$revision])->fetchColumn();
    pp_tg_close_session($db,$actor);
    return pp_tg_remove_back_keyboard($db,$token,$actor,$revision,$text,$sessionId?(string)$sessionId:null);
}
function pp_tg_open_session(PDO $db,string $token,array $cfg,string $actor,string $ref,mixed $notification): string {
    $id=pp_tg_message_id($notification);if(!$id)return 'Conversation unavailable.';
    $c=pp_query($db,"SELECT c.id,c.name,c.public_id FROM telegram_outbox o JOIN chat_conversations c ON c.id=o.conversation_id WHERE o.recipient=? AND o.telegram_message_id=? AND o.revision=? AND o.state='sent' AND c.public_id=? AND c.telegram_notice=1 AND c.status<>'resolved' AND c.updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)",[$actor,$id,$cfg['revision'],$ref])->fetch();
    if(!$c)return 'Conversation expired or access changed.';
    $existing=pp_tg_active_session($db,$actor,(int)$cfg['revision']);
    if($existing&&(int)$existing['conversation_id']===(int)$c['id']){
        pp_tg_show_back_keyboard($db,$token,$existing);
        return 'This conversation is already open. Reply to its messages.';
    }
    pp_tg_close_session($db,$actor);
    $sessionId=bin2hex(random_bytes(16));
    // Include the most recent ten messages, then mirror new messages incrementally.
    $recent=pp_query($db,'SELECT MIN(id) FROM (SELECT id FROM chat_messages WHERE conversation_id=? ORDER BY id DESC LIMIT 10) AS recent',[$c['id']])->fetchColumn();
    $cursor=$recent===null?0:max(0,(int)$recent-1);
    pp_query($db,'INSERT INTO telegram_reply_sessions(id,recipient,conversation_id,revision,cursor_id,expires_at) VALUES (?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE))',[$sessionId,$actor,$c['id'],$cfg['revision'],$cursor]);
    $session=pp_tg_active_session($db,$actor,(int)$cfg['revision']);
    if(!$session||!pp_tg_session_send($db,$token,$session,'sendMessage',[
        'text'=>"Conversation with ".pp_tg_excerpt($c['name'],120)."\n\nReply to this message or any bot message in this conversation to send text, an image or a voice message. Use Back or /back to stop replying.\nRecent messages will appear below.",
        'reply_markup'=>['inline_keyboard'=>[[['text'=>'Back to notifications','callback_data'=>'back:'.$sessionId]]]]
    ])){pp_tg_exit_session($db,$token,$actor,(int)$cfg['revision'],'Unable to open reply session. Try again.');return 'Unable to open reply session. Try again.';}
    // An uncertain keyboard delivery does not invalidate the working inline Back button.
    if(!pp_tg_show_back_keyboard($db,$token,$session))return 'Conversation opened. Use the inline Back button if the keyboard is unavailable.';
    return 'Conversation opened.';
}
function pp_tg_back(PDO $db,string $token,string $actor,int $revision,string $sessionId,mixed $notification): string {
    $s=pp_tg_active_session($db,$actor,$revision);
    if(!$s||$s['id']!==$sessionId||!pp_tg_reply_matches($db,$s,$notification))return 'This reply session is no longer active.';
    $removed=pp_tg_exit_session($db,$token,$actor,$revision);
    return $removed?'Back to notifications. Website history is unchanged.':'Session closed. Keyboard removal not confirmed; use /back to retry.';
}
function pp_tg_download(string $token,string $fileId,int $limit): string {
    if(!preg_match('/\A[A-Za-z0-9_-]{1,512}\z/',$fileId)||!in_array($limit,[5242880,10485760],true))throw new DomainException('Invalid attachment.');
    $file=pp_tg_call($token,'getFile',['file_id'=>$fileId]);
    $path=$file['result']['file_path']??null;
    if(!$file['ok']||!is_string($path)||strlen($path)>256||!preg_match('~\A[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*/[A-Za-z0-9_.-]+\z~',$path)||str_contains($path,'..')||(int)($file['result']['file_size']??0)>$limit)throw new DomainException('Telegram attachment unavailable or too large.');
    $ch=curl_init('https://api.telegram.org/file/bot'.$token.'/'.$path);if(!$ch)throw new DomainException('Attachment unavailable.');
    $body='';
    try{
        curl_setopt_array($ch,[CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>15,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_WRITEFUNCTION=>static function($ch,string $chunk)use(&$body,$limit): int {if(strlen($body)+strlen($chunk)>$limit)return 0;$body.=$chunk;return strlen($chunk);}]);
        if(curl_exec($ch)===false||(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200||$body==='')throw new DomainException('Telegram attachment could not be downloaded.');
        return $body;
    }finally{curl_close($ch);}
}
function pp_tg_upload(string $token,string $method,array $fields,array $media): array {
    $types=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp','audio/ogg'=>'ogg','audio/mp4'=>'m4a','audio/webm'=>'webm'];
    $mime=$media['mime'];if(!isset($types[$mime])||!class_exists('CURLStringFile'))return ['ok'=>false,'state'=>'media_runtime'];
    $field=match($method){'sendPhoto'=>'photo','sendVoice'=>'voice','sendDocument'=>'document',default=>throw new InvalidArgumentException('Unsupported media method.')};
    $fields[$field]=new CURLStringFile($media['content'],'attachment.'.$types[$mime],$mime);
    return pp_tg_call($token,$method,$fields,true);
}
function pp_tg_incoming_media(string $token,array $msg): ?array {
    $kind=null;$file=null;
    if(is_array($msg['photo']??null)&&$msg['photo']){
        $kind='image';$photos=$msg['photo'];$file=end($photos);
    }elseif(is_array($msg['voice']??null)){
        $kind='voice';$file=$msg['voice'];
        if((int)($file['duration']??0)>120)throw new DomainException('Voice messages must be at most two minutes.');
    }elseif(is_array($msg['document']??null)&&in_array($msg['document']['mime_type']??null,['image/jpeg','image/png','image/webp'],true)){
        $kind='image';$file=$msg['document'];
    }elseif(isset($msg['document'])||isset($msg['audio'])||isset($msg['video'])||isset($msg['sticker'])||isset($msg['animation']))throw new DomainException('Only text, images and voice recordings are supported.');
    if($kind===null)return null;
    $limit=$kind==='image'?10485760:5242880;
    if(!is_array($file)||!is_string($file['file_id']??null)||(int)($file['file_size']??0)>$limit)throw new DomainException('Attachment is too large or unavailable.');
    return pp_chat_media_inspect(pp_tg_download($token,$file['file_id'],$limit),$kind);
}
function pp_tg_admin_reply(PDO $db,string $token,array $cfg,string $actor,array $msg): void {
    $text=is_string($msg['text']??null)?$msg['text']:'';
    $s=pp_tg_active_session($db,$actor,(int)$cfg['revision']);
    // ReplyKeyboard buttons arrive as ordinary text. Intercept before reply/media
    // validation and before any canonical chat append, including when no session exists.
    if(pp_tg_is_back_command($msg)){
        $date=$msg['date']??null;
        if(!is_int($date)||$date<time()-600||($s&&$date<strtotime($s['opened_at'].' UTC')-2))return;
        if($s&&($id=pp_tg_message_id($msg['message_id']??null)))pp_tg_cleanup_record($db,$token,$s['id'],$actor,$id,$date);
        pp_tg_exit_session($db,$token,$actor,(int)$cfg['revision']);return;
    }
    $mid=pp_tg_message_id($msg['message_id']??null);
    if(!$s||!$mid||!pp_tg_reply_matches($db,$s,$msg['reply_to_message']['message_id']??null)){
        pp_tg_call($token,'sendMessage',['chat_id'=>$actor,'text'=>'Not sent. Open Reply to message and use Reply on a message in that conversation.']);return;
    }
    if(!is_int($msg['date']??null)||$msg['date']<time()-600||$msg['date']<strtotime($s['opened_at'].' UTC')-2){
        pp_tg_session_send($db,$token,$s,'sendMessage',['text'=>'Not sent: this message is too old. Please send it again.']);return;
    }
    $committed=false;
    try{
        pp_chat_rate($db,'telegram-reply',$actor,20);
        $media=pp_tg_incoming_media($token,$msg);
        $body=$media===null?$text:(is_string($msg['caption']??null)?trim($msg['caption']):'');
        if($media===null||$body!=='')$body=pp_chat_text($body,6000);
        // Same Telegram message, same request ID; no duplicate chat write on replay.
        $request=substr(hash('sha256','telegram:'.explode(':',$token,2)[0].':'.$actor.':'.$mid),0,32);
        pp_chat_append($db,(int)$s['conversation_id'],'admin',$body,$request,null,$media,['actor'=>$actor,'revision'=>(int)$cfg['revision'],'session'=>$s['id']]);
        $committed=true;
        pp_tg_cleanup_record($db,$token,$s['id'],$actor,$mid,$msg['date']);
        pp_tg_session_record($db,$s['id'],$mid,'admin');
        pp_query($db,'UPDATE telegram_reply_sessions SET expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) WHERE id=? AND closed_at IS NULL',[$s['id']]);
        pp_tg_session_send($db,$token,$s,'sendMessage',['text'=>'✓ Sent to '.pp_tg_excerpt($s['name'],120).'.']);
    }catch(DomainException|InvalidArgumentException|OverflowException $e){
        pp_tg_session_send($db,$token,$s,'sendMessage',['text'=>$committed?'Message saved. Check Partner Console for confirmation.':'Not sent. Check the message, attachment limits or conversation status.']);
    }catch(Throwable $e){
        error_log('Telegram reply: '.get_class($e));
        pp_tg_session_send($db,$token,$s,'sendMessage',['text'=>$committed?'Message saved. Check Partner Console for confirmation.':'Delivery not confirmed. Check Partner Console before retrying.']);
    }
}
function pp_tg_sync_sessions(PDO $db): void {
    $cfg=pp_tg_config($db);
    if(empty($cfg['notifications_enabled'])||empty($cfg['token_cipher'])||$cfg['check_state']==='checking')return;
    $token=pp_tg_decrypt($cfg['token_cipher']);
    foreach($cfg['ids'] as $actor){
        $s=pp_tg_active_session($db,$actor,(int)$cfg['revision']);if(!$s)continue;
        $m=pp_query($db,'SELECT m.id,m.body,m.sender,m.telegram_actor,a.kind,a.mime,a.bytes FROM chat_messages m LEFT JOIN chat_media a ON a.message_id=m.id WHERE m.conversation_id=? AND m.id>? ORDER BY m.id LIMIT 1',[$s['conversation_id'],$s['cursor_id']])->fetch();
        if(!$m)continue;
        // Reserve cursor before network send. An uncertain delivery is not blindly repeated.
        if(!pp_query($db,'UPDATE telegram_reply_sessions SET cursor_id=? WHERE id=? AND cursor_id=? AND closed_at IS NULL',[$m['id'],$s['id'],$s['cursor_id']])->rowCount())continue;
        if($m['sender']==='admin'&&$m['telegram_actor']===$actor)continue;
        $who=match($m['sender']){'visitor'=>preg_replace('/[\r\n\t]+/u',' ',pp_tg_excerpt($s['name'],120)),'admin'=>'Support','system'=>'System',default=>'Message'};
        $sent=false;
        if($m['kind']!==null){
            $media=pp_query($db,'SELECT mime,content FROM chat_media WHERE message_id=?',[$m['id']])->fetch();
            if($media){
                // WebM is not a native Telegram voice format; send as a private file.
                $method=$m['kind']==='image'&&in_array($m['mime'],['image/jpeg','image/png'],true)?'sendPhoto':($m['kind']==='voice'&&in_array($m['mime'],['audio/ogg','audio/mp4'],true)?'sendVoice':'sendDocument');
                $sent=pp_tg_session_send($db,$token,$s,$method,['caption'=>$who."\n".pp_tg_excerpt($m['body'],400)],$media);
            }
        }else $sent=pp_tg_session_send($db,$token,$s,'sendMessage',['text'=>$who."\n".pp_tg_excerpt($m['body'],3000)]);
        if($sent){
            pp_query($db,"UPDATE telegram_outbox SET state='cancelled',result_code='mirrored',finished_at=UTC_TIMESTAMP() WHERE message_id=? AND recipient=? AND revision=? AND state='queued'",[$m['id'],$actor,$cfg['revision']]);
        }else{
            // Stop the session rather than silently pretending the transcript is complete.
            pp_tg_exit_session($db,$token,$actor,(int)$cfg['revision'],'Transcript delivery not confirmed. Open Partner Console or reopen the conversation.');
        }
    }
}
