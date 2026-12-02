<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/chat.php';
function wh_check(bool $ok,string $label): void {if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";}
putenv('PP_CONSOLE_KEY='.str_repeat('k',64));
foreach(['','http://support.example.com','https://localhost','https://127.0.0.1','https://support.example.com/path','https://support.example.com:8001','https://u@support.example.com'] as $origin){putenv('PP_TELEGRAM_WEBHOOK_ORIGIN='.$origin);wh_check(pp_tg_webhook_url()===null,'unsafe origin rejected');}
putenv('PP_TELEGRAM_WEBHOOK_ORIGIN=https://support.example.com');
wh_check(pp_tg_webhook_url()==='https://support.example.com/api/telegram/webhook.php','explicit URL');
$secret=bin2hex(random_bytes(32));$cfg=['transport_mode'=>'webhook','webhook_secret_hash'=>hash('sha256',$secret),'ids'=>['123456789']];
wh_check(pp_tg_webhook_secret_ok($cfg,$secret),'valid header');
wh_check(!pp_tg_webhook_secret_ok($cfg,str_repeat('x',64)),'invalid header');
$off=$cfg;$off['transport_mode']='polling';wh_check(!pp_tg_webhook_secret_ok($off,$secret),'polling rejects webhook');
$u=['update_id'=>42,'message'=>['message_id'=>5,'date'=>time(),'from'=>['id'=>123456789,'is_bot'=>false,'first_name'=>'private'],'chat'=>['id'=>123456789,'type'=>'private'],'text'=>'hello','reply_to_message'=>['message_id'=>4,'text'=>'customer private text'],'voice'=>['file_id'=>'test','duration'=>4,'file_size'=>20]]];
wh_check(pp_tg_update_id($u)==='42'&&pp_tg_update_actor($cfg,$u)==='123456789','authorized message');
$payload=pp_tg_update_payload($u);wh_check(!str_contains(json_encode($payload),'customer private text')&&!isset($payload['message']['from']['first_name']),'nested private data minimized');
$bad=$u;$bad['message']['chat']['type']='group';wh_check(pp_tg_update_actor($cfg,$bad)===null,'group rejected');
$bad=$u;$bad['message']['from']['id']=987654321;wh_check(pp_tg_update_actor($cfg,$bad)===null,'wrong actor rejected');
$cb=['update_id'=>43,'callback_query'=>['id'=>'callback','data'=>'reply:'.str_repeat('a',24),'from'=>$u['message']['from'],'message'=>['message_id'=>4,'chat'=>$u['message']['chat'],'text'=>'private']]];
wh_check(pp_tg_update_actor($cfg,$cb)==='123456789'&&!isset(pp_tg_update_payload($cb)['callback_query']['message']['text']),'callback minimized');
$plain=json_encode($payload,JSON_THROW_ON_ERROR);$aad=pp_tg_inbox_aad('12345','42',1,'123456789');$cipher=pp_tg_private_seal($plain,'inbox',$aad);
wh_check(!str_contains($cipher,'hello')&&pp_tg_private_open($cipher,'inbox',$aad)===$plain,'encrypted inbox round trip');
try{pp_tg_private_open($cipher,'inbox',$aad.'x');throw new LogicException('Wrong AAD accepted');}catch(RuntimeException){echo "PASS wrong AAD rejected\n";}
try{pp_tg_private_open($cipher,'webhook-secret',$aad);throw new LogicException('Wrong purpose accepted');}catch(RuntimeException){echo "PASS purpose isolation\n";}
