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
    $in=$m==='POST'?pp_chat_media_input():$_GET;
    if($m==='POST'&&!pp_csrf_ok($in['csrf']??null))pp_chat_json(403,['error'=>'Refresh the console and try again.']);
    if($m==='POST'&&in_array($in['action']??'',['send','send_media','revoke_marketing','revoke_chat'],true))pp_query($db,'UPDATE admin_sessions SET last_seen_at=UTC_TIMESTAMP() WHERE id=? AND revoked_at IS NULL',[$user['session_id']]);
    $pushCsrf=$_SESSION['csrf']??'';
    session_write_close();
    if(($_GET['mode']??'')==='push')pp_chat_json(200,$m==='GET'?pp_push_status($db,'admin',(int)$user['session_id'])+['csrf'=>$pushCsrf]:pp_push_manage($db,'admin',(int)$user['session_id'],$in));
    if($m==='GET'&&($in['mode']??'')==='media')pp_chat_media_output($db,$in['id']??null,null);
    if($m==='GET'&&($in['mode']??'')==='notification')pp_chat_json(200,['latest_incoming'=>pp_chat_latest_incoming($db),'unread'=>(int)pp_query($db,"SELECT COALESCE(SUM(unread_admin),0) FROM chat_conversations WHERE status<>'resolved' AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY)")->fetchColumn()]);
    pp_chat_prune($db);
    if($m==='POST'&&($in['action']??'')==='revoke_marketing'){
        $contact=pp_chat_public_id($in['reference']??null);
        pp_query($db,'UPDATE chat_contacts SET marketing_revoked_at=COALESCE(marketing_revoked_at,UTC_TIMESTAMP()) WHERE source_reference=? AND marketing_email_at IS NOT NULL',[$contact]);
        pp_audit($db,(int)$user['id'],'chat_marketing_revoked');pp_chat_json(200,['ok'=>true]);
    }
    $revoking=$m==='POST'&&($in['action']??'')==='revoke_chat';
    if($revoking)pp_chat_revoke($db,pp_chat_public_id($in['reference']??null),(int)$user['id']);
    $ref=$revoking?null:($in['reference']??null);$c=null;
    if($ref!==null&&$ref!==''){
        $c=pp_query($db,'SELECT * FROM chat_conversations WHERE public_id=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>\'resolved\'',[pp_chat_public_id($ref)])->fetch();
        if(!$c&&$m==='POST')pp_chat_json(404,['error'=>'Conversation expired.']);
    }
    if($m==='POST'&&!$revoking){
        if(!$c)throw new InvalidArgumentException('Select a conversation.');
        switch($in['action']??''){
            case 'send':pp_chat_append($db,(int)$c['id'],'admin',pp_chat_text($in['body']??null,6000),pp_chat_request_id($in['request_id']??null),(int)$user['id']);break;
            case 'send_media':pp_chat_rate($db,'admin-media',(string)$user['id'],10);pp_chat_media_send($db,(int)$c['id'],'admin',$in,(int)$user['id']);break;
            case 'read':pp_chat_mark_read($db,(int)$c['id'],'admin',$in['ids']??null);pp_chat_json(200,['ok'=>true]);
            default:throw new InvalidArgumentException('Unknown action.');
        }
    }
    if($c){pp_chat_fallback($db,(int)$c['id']);$c=pp_query($db,'SELECT * FROM chat_conversations WHERE id=? AND updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>\'resolved\'',[$c['id']])->fetch();}
    $list=pp_query($db,"SELECT public_id,name,status,unread_admin,updated_at,waiting_since,(SELECT CASE WHEN m.body<>'' THEN m.body WHEN a.kind='image' THEN 'Image' WHEN a.kind='voice' THEN 'Voice message' ELSE '' END FROM chat_messages m LEFT JOIN chat_media a ON a.message_id=m.id WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message FROM chat_conversations c WHERE updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>'resolved' ORDER BY updated_at DESC,id DESC LIMIT 100")->fetchAll();
    $detail=$c?array_merge(pp_chat_snapshot($db,$c),['name'=>$c['name'],'phone'=>$c['phone'],'email'=>$c['email'],'waiting_since'=>$c['waiting_since']?str_replace(' ','T',$c['waiting_since']).'Z':null,'unread_admin'=>(int)$c['unread_admin'],'presence'=>pp_chat_presence($c)]):null;
    pp_chat_json(200,['list'=>$list,'conversation'=>$detail,'unread'=>(int)pp_query($db,'SELECT COALESCE(SUM(unread_admin),0) FROM chat_conversations WHERE updated_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 DAY) AND status<>\'resolved\'')->fetchColumn()]);
}catch(Throwable $e){pp_chat_failure($e);}
