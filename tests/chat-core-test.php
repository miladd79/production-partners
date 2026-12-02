<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/core.php';
require dirname(__DIR__).'/partner-console/chat.php';
function chat_check(bool $ok,string $msg): void {if(!$ok)throw new RuntimeException($msg);echo "PASS $msg\n";}
chat_check(pp_chat_token(str_repeat('a',64))&&!pp_chat_token('abc')&&!pp_chat_token([]),'token format');
chat_check(pp_chat_request_id(str_repeat('b',32))===str_repeat('b',32),'request ID');
chat_check(pp_chat_public_id(str_repeat('c',24))===str_repeat('c',24),'public reference');
chat_check(pp_chat_contact(['name'=>' Alex ','email'=>'alex@example.test','phone'=>'+1 416 555 0104','notice'=>true])===['Alex','alex@example.test','+1 416 555 0104'],'contact validation');
foreach([['name'=>'Alex','email'=>'bad','phone'=>'+1 416 555 0104','notice'=>true],['name'=>'Alex','email'=>'alex@example.test','phone'=>'abc1234567','notice'=>true],['name'=>'Alex','email'=>'alex@example.test','phone'=>'+1 416 555 0104','notice'=>false]] as $i=>$bad){
    try{pp_chat_contact($bad);throw new RuntimeException('Invalid contact accepted');}catch(InvalidArgumentException){echo "PASS rejects invalid contact $i\n";}
}
chat_check(pp_chat_text(' hello ',6000)==='hello','trim message');
foreach(["\0",str_repeat('a',6001),''] as $bad){try{pp_chat_text($bad,6000);throw new RuntimeException('Invalid message accepted');}catch(InvalidArgumentException){echo "PASS rejects invalid message\n";}}
putenv('PP_CHAT_WHATSAPP_NUMBER=invalid');chat_check(pp_chat_whatsapp()===null,'invalid WhatsApp config');
putenv('PP_CHAT_WHATSAPP_NUMBER=14165550104');chat_check(pp_chat_whatsapp()==='https://wa.me/14165550104','valid WhatsApp config');

putenv('PP_CHAT_WHATSAPP_NUMBER');
chat_check(pp_chat_whatsapp()==='https://wa.me/14163034256','default footer WhatsApp destination');
chat_check(pp_chat_presence(['visitor_last_seen_at'=>gmdate('Y-m-d H:i:s')])['online']===true,'recent presence');
chat_check(pp_chat_presence(['visitor_last_seen_at'=>gmdate('Y-m-d H:i:s',time()-60)])['online']===false,'expired presence');
chat_check(pp_chat_presence(['visitor_last_seen_at'=>null])===['online'=>false,'last_seen_at'=>null],'unknown historic presence');
