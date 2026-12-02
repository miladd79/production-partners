<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__,2).'/partner-console/core.php';
require dirname(__DIR__,2).'/partner-console/chat.php';
$m=pp_chat_http();
if(!pp_chat_enabled())pp_chat_json(404,['error'=>'Chat unavailable.']);
try{
    $db=pp_db();if(!pp_chat_ready($db))pp_chat_json(503,['error'=>'Chat is not available yet.']);
    pp_chat_prune($db);
    $token=$_COOKIE['PP_CHAT']??'';
    $c=pp_chat_token($token)?pp_chat_by_token($db,$token):null;
    if($m==='GET'){
        // GET initializes a private credential, never creates a contact record.
        if(!pp_chat_token($token)||(!$c&&isset($_COOKIE['PP_CHAT'])&&pp_query($db,'SELECT id FROM chat_conversations WHERE token_hash=?',[hash('sha256',$token)])->fetchColumn())){
            $token=bin2hex(random_bytes(32));setcookie('PP_CHAT',$token,['expires'=>time()+30*86400,'path'=>'/api/chat/','secure'=>pp_https(),'httponly'=>true,'samesite'=>'Strict']);
        }
        if($c){setcookie('PP_CHAT',$token,['expires'=>time()+30*86400,'path'=>'/api/chat/','secure'=>pp_https(),'httponly'=>true,'samesite'=>'Strict']);pp_chat_fallback($db,(int)$c['id']);$c=pp_chat_by_token($db,$token);if($c)pp_chat_json(200,['conversation'=>pp_chat_snapshot($db,$c)]);}
        pp_chat_json(200,['conversation'=>null,'whatsapp'=>pp_chat_whatsapp()]);
    }
    if(!pp_chat_token($token))pp_chat_json(409,['error'=>'Open chat again to establish a session.']);
    $in=pp_chat_input();$ip=$_SERVER['REMOTE_ADDR']??'unknown';
    if(($in['action']??'')==='start'){
        if(!$c){pp_chat_rate($db,'start',$ip,5);$c=pp_chat_start($db,$token,$in);}
    }elseif(($in['action']??'')==='send'){
        if(!$c||($in['reference']??null)!==$c['public_id'])pp_chat_json(404,['error'=>'Conversation unavailable.']);
        pp_chat_rate($db,'send',$token,20);
        pp_chat_append($db,(int)$c['id'],'visitor',pp_chat_text($in['body']??null,6000),pp_chat_request_id($in['request_id']??null));
    }elseif(($in['action']??'')==='read'){
        if(!$c||($in['reference']??null)!==$c['public_id'])pp_chat_json(404,['error'=>'Conversation unavailable.']);
        pp_chat_rate($db,'read',$token,30);
        pp_chat_mark_read($db,(int)$c['id'],'visitor',$in['ids']??null);
        pp_chat_json(200,['ok'=>true]);
    }else throw new InvalidArgumentException('Unknown action.');
    $c=pp_chat_by_token($db,$token);pp_chat_json(200,['conversation'=>$c?pp_chat_snapshot($db,$c):null]);
}catch(Throwable $e){pp_chat_failure($e);}
