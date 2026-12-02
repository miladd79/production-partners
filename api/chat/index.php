<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__,2).'/partner-console/core.php';
require dirname(__DIR__,2).'/partner-console/chat.php';
$m=pp_chat_http();
if(!pp_chat_enabled())pp_chat_json(404,['error'=>'Chat unavailable.']);
try{
    $token=$_COOKIE['PP_CHAT']??'';
    $summary=$m==='GET'&&($_GET['mode']??'')==='status';
    // No cookie creation or database access for an unregistered visitor's passive status.
    if($summary&&!pp_chat_token($token))pp_chat_json(200,['active'=>false,'unread_visitor'=>0,'latest_incoming'=>'0']);
    $db=pp_db();if(!pp_chat_ready($db))pp_chat_json(503,['error'=>'Chat is not available yet.']);
    $mediaRequest=$m==='GET'&&($_GET['mode']??'')==='media';
    if(!$summary&&!$mediaRequest)pp_chat_prune($db);
    $c=pp_chat_token($token)?pp_chat_by_token($db,$token):null;
    if(($_GET['mode']??'')==='push'){
        if(!$c)pp_chat_json(409,['error'=>'Start a conversation before enabling desktop notifications.']);
        pp_chat_json(200,$m==='GET'?pp_push_status($db,'visitor',(int)$c['id']):pp_push_manage($db,'visitor',(int)$c['id'],pp_chat_input()));
    }
    if($mediaRequest){if(!$c)pp_chat_json(404,['error'=>'Attachment unavailable.']);pp_chat_media_output($db,$_GET['id']??null,(int)$c['id']);}
    if($summary){
        if(!$c)pp_chat_json(200,['active'=>false,'unread_visitor'=>0,'latest_incoming'=>'0']);
        if(($_SERVER['HTTP_X_PP_CHAT_PRESENCE']??'')==='1')pp_chat_touch_presence($db,(int)$c['id']);
        if($c['waiting_since']!==null&&$c['fallback_sent_at']===null&&strtotime($c['waiting_since'].' UTC')<=time()-180)pp_chat_fallback($db,(int)$c['id']);
        pp_chat_json(200,['active'=>true,'unread_visitor'=>pp_chat_unread_visitor($db,(int)$c['id']),'latest_incoming'=>pp_chat_latest_incoming($db,(int)$c['id'])]);
    }
    if($m==='GET'){
        // GET initializes a private credential, never creates a contact record.
        if(!pp_chat_token($token)||(!$c&&isset($_COOKIE['PP_CHAT'])&&pp_query($db,'SELECT id FROM chat_conversations WHERE token_hash=?',[hash('sha256',$token)])->fetchColumn())){
            $token=bin2hex(random_bytes(32));setcookie('PP_CHAT',$token,['expires'=>time()+30*86400,'path'=>'/api/chat/','secure'=>pp_https(),'httponly'=>true,'samesite'=>'Strict']);
        }
        if($c){if(($_SERVER['HTTP_X_PP_CHAT_PRESENCE']??'')==='1')pp_chat_touch_presence($db,(int)$c['id']);setcookie('PP_CHAT',$token,['expires'=>time()+30*86400,'path'=>'/api/chat/','secure'=>pp_https(),'httponly'=>true,'samesite'=>'Strict']);pp_chat_fallback($db,(int)$c['id']);$c=pp_chat_by_token($db,$token);if($c)pp_chat_json(200,['conversation'=>pp_chat_snapshot($db,$c)]);}
        pp_chat_json(200,['conversation'=>null,'whatsapp'=>pp_chat_whatsapp()]);
    }
    if(!pp_chat_token($token))pp_chat_json(409,['error'=>'Open chat again to establish a session.']);
    $in=pp_chat_media_input();$ip=$_SERVER['REMOTE_ADDR']??'unknown';
    if(($in['action']??'')==='start'){
        if(!$c){pp_chat_rate($db,'start',$ip,5);$c=pp_chat_start($db,$token,$in);}
    }elseif(($in['action']??'')==='send'){
        if(!$c||($in['reference']??null)!==$c['public_id'])pp_chat_json(409,['error'=>'This conversation has ended. Start a new conversation.','reset_chat'=>true]);
        pp_chat_rate($db,'send',$token,20);
        pp_chat_append($db,(int)$c['id'],'visitor',pp_chat_text($in['body']??null,6000),pp_chat_request_id($in['request_id']??null));
    }elseif(($in['action']??'')==='send_media'){
        if(!$c||($in['reference']??null)!==$c['public_id'])pp_chat_json(409,['error'=>'This conversation has ended. Start a new conversation.','reset_chat'=>true]);
        pp_chat_rate($db,'media',$token,5);pp_chat_media_send($db,(int)$c['id'],'visitor',$in);
    }elseif(($in['action']??'')==='read'){
        if(!$c||($in['reference']??null)!==$c['public_id'])pp_chat_json(409,['error'=>'This conversation has ended. Start a new conversation.','reset_chat'=>true]);
        pp_chat_rate($db,'read',$token,30);
        pp_chat_mark_read($db,(int)$c['id'],'visitor',$in['ids']??null);
        pp_chat_json(200,['ok'=>true]);
    }else throw new InvalidArgumentException('Unknown action.');
    $c=pp_chat_by_token($db,$token);if(!$c)pp_chat_json(409,['error'=>'This conversation has ended. Start a new conversation.','reset_chat'=>true]);if($c&&($_SERVER['HTTP_X_PP_CHAT_PRESENCE']??'')==='1')pp_chat_touch_presence($db,(int)$c['id']);pp_chat_json(200,['conversation'=>$c?pp_chat_snapshot($db,$c):null]);
 }catch(DomainException $e){
    // Revocation can race with a send, receipt or registration that passed the initial lookup.
    // Re-check the authenticated credential, not the error text or a client-supplied ID.
    if(isset($db,$token)&&pp_chat_token($token)){
        try{if(!pp_chat_by_token($db,$token))pp_chat_json(409,['error'=>'This conversation has ended. Start a new conversation.','reset_chat'=>true]);}catch(Throwable $ignored){}
    }
    pp_chat_failure($e);
}catch(Throwable $e){pp_chat_failure($e);}
