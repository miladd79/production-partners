<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require __DIR__.'/core.php';require __DIR__.'/chat.php';
$m=pp_chat_http();
try{
    pp_session_start();$db=pp_db();
    // Polling must not indefinitely extend administrator idle expiry.
    $user=pp_actor($db,false);
    if(!$user)pp_chat_json(401,['error'=>'Sign in again.']);
    if((int)$user['must_change_password'])pp_chat_json(403,['error'=>'Password change required.']);
    if(!pp_chat_ready($db))pp_chat_json(503,['error'=>'Run the chat migration first.']);
    $in=$m==='POST'?pp_chat_input():$_GET;
    if($m==='POST'&&!pp_csrf_ok($in['csrf']??null))pp_chat_json(403,['error'=>'Refresh the console and try again.']);
    if($m==='POST'&&in_array($in['action']??'',['send','resolve'],true))pp_query($db,'UPDATE admin_sessions SET last_seen_at=UTC_TIMESTAMP() WHERE id=? AND revoked_at IS NULL',[$user['session_id']]);
    session_write_close();
    $ref=$in['reference']??null;$c=null;
    if($ref!==null&&$ref!==''){
        $c=pp_query($db,'SELECT * FROM chat_conversations WHERE public_id=?',[pp_chat_public_id($ref)])->fetch();
        if(!$c)pp_chat_json(404,['error'=>'Conversation unavailable.']);
    }
    if($m==='POST'){
        if(!$c)throw new InvalidArgumentException('Select a conversation.');
        switch($in['action']??''){
            case 'send':pp_chat_append($db,(int)$c['id'],'admin',pp_chat_text($in['body']??null,6000),pp_chat_request_id($in['request_id']??null),(int)$user['id']);break;
            case 'read':if(!is_string($in['last_id']??null)||!ctype_digit($in['last_id']))throw new InvalidArgumentException('Invalid message reference.');pp_query($db,'UPDATE chat_conversations SET unread_admin=0 WHERE id=? AND NOT EXISTS(SELECT 1 FROM chat_messages WHERE conversation_id=? AND id>? AND sender=\'visitor\')',[$c['id'],$c['id'],(int)($in['last_id']??0)]);break;
            case 'resolve':pp_query($db,"UPDATE chat_conversations SET status='resolved',waiting_since=NULL,unread_admin=0,updated_at=UTC_TIMESTAMP() WHERE id=?",[$c['id']]);break;
            default:throw new InvalidArgumentException('Unknown action.');
        }
    }
    if($c){pp_chat_fallback($db,(int)$c['id']);$c=pp_query($db,'SELECT * FROM chat_conversations WHERE id=?',[$c['id']])->fetch();}
    $list=pp_query($db,"SELECT public_id,name,status,unread_admin,updated_at,waiting_since,(SELECT body FROM chat_messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) AS last_message FROM chat_conversations c ORDER BY updated_at DESC,id DESC LIMIT 100")->fetchAll();
    $detail=$c?array_merge(pp_chat_snapshot($db,$c),['name'=>$c['name'],'phone'=>$c['phone'],'email'=>$c['email'],'waiting_since'=>$c['waiting_since']?str_replace(' ','T',$c['waiting_since']).'Z':null,'unread_admin'=>(int)$c['unread_admin']]):null;
    pp_chat_json(200,['list'=>$list,'conversation'=>$detail,'unread'=>(int)pp_query($db,'SELECT COALESCE(SUM(unread_admin),0) FROM chat_conversations')->fetchColumn()]);
}catch(Throwable $e){pp_chat_failure($e);}
