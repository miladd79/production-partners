<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/telegram.php';
function tg_check(bool $ok,string $msg): void {if(!$ok)throw new RuntimeException($msg);echo "PASS $msg\n";}
tg_check(pp_tg_admin_ids(['123456789',' 987654321 ','','4503599627370495'])===['123456789','987654321','4503599627370495'],'valid four slots, preserves numeric strings');
tg_check(count(pp_tg_admin_ids(['1','2','3','4']))===4,'four administrators supported');
foreach([['1','2','3','4','5'],['1','1'],['-100123'],['@admin'],['0'],['001'],['4503599627370496'],['x'=> '1'],[123]] as $bad){
    try{pp_tg_admin_ids($bad);throw new RuntimeException('Invalid allowlist accepted');}catch(InvalidArgumentException){echo "PASS invalid allowlist rejected\n";}
}
$ids=['123456789','987654321'];$from=['id'=>123456789,'is_bot'=>false];$chat=['id'=>123456789,'type'=>'private'];
tg_check(pp_tg_authorized_actor($ids,$from,$chat)==='123456789','authorized personal chat');
tg_check(pp_tg_authorized_actor($ids,$from,['id'=>987654321,'type'=>'private'])===null,'wrong chat rejected');
tg_check(pp_tg_authorized_actor($ids,$from,['id'=>123456789,'type'=>'group'])===null,'group rejected');
tg_check(pp_tg_authorized_actor([], $from,$chat)===null,'removed administrator rejected');
tg_check(pp_tg_authorized_actor($ids,['id'=>123456789,'is_bot'=>true],$chat)===null,'bots rejected');
tg_check(pp_tg_token('https://example.invalid')===null,'invalid token rejected');
putenv('PP_CONSOLE_KEY='.str_repeat('t',64));
$token='123456789:'.str_repeat('x',35);
$cipher=pp_tg_encrypt($token);
tg_check($cipher!==pp_tg_encrypt($token)&&!str_contains($cipher,$token),'random nonce encryption');
tg_check(pp_tg_decrypt($cipher)===$token,'token round trip');
$raw=base64_decode(substr($cipher,3),true);$raw[15]=chr(ord($raw[15])^1);
try{pp_tg_decrypt('v1:'.base64_encode($raw));throw new RuntimeException('Tampered ciphertext accepted');}catch(RuntimeException $e){tg_check($e->getMessage()!=='Tampered ciphertext accepted','tampered ciphertext rejected');}
putenv('PP_CONSOLE_KEY='.str_repeat('z',64));
try{pp_tg_decrypt($cipher);throw new RuntimeException('Wrong key accepted');}catch(RuntimeException $e){tg_check($e->getMessage()!=='Wrong key accepted','wrong key rejected');}
$public=pp_tg_public(['token_cipher'=>$cipher,'revision'=>1,'ids'=>$ids,'bot_username'=>null]);
tg_check($public['has_token']&&!array_key_exists('token_cipher',$public),'safe public projection');
try{pp_tg_call($token,'deleteMyCommands');throw new RuntimeException('Mutating method accepted');}catch(InvalidArgumentException){echo "PASS transport rejects unsupported methods\n";}

$id='123456789';
tg_check(pp_tg_delivery_result($id,['ok'=>true,'result'=>['chat'=>['id'=>123456789,'type'=>'private'],'message_id'=>7]])['state']==='connected','confirmed private recipient');
tg_check(pp_tg_delivery_result($id,['ok'=>true,'result'=>['chat'=>['id'=>123456789,'type'=>'group'],'message_id'=>7]])['state']==='unknown','non-private result not connected');
tg_check(pp_tg_delivery_result($id,['ok'=>true,'result'=>['chat'=>['id'=>987654321,'type'=>'private'],'message_id'=>7]])['state']==='unknown','wrong recipient not connected');
tg_check(pp_tg_delivery_result($id,['ok'=>false,'state'=>'not_reachable'])['state']==='failed','blocked recipient');
tg_check(pp_tg_delivery_result($id,['ok'=>false,'state'=>'network_error'])['state']==='unknown','network failure is not proof of rejection');
$filtered=pp_tg_public(['token_cipher'=>$cipher,'ids'=>[$id],'admin_results'=>json_encode([['id'=>$id,'state'=>'connected','label'=>'ok'],['id'=>'987654321','state'=>'connected','label'=>'ok']])]);
tg_check(count($filtered['admin_results'])===1&&!array_key_exists('token_cipher',$filtered),'stale recipient filtered out');
