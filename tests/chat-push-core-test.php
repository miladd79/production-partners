<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/chat-push.php';
function push_check(bool $ok,string $label): void {if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";}
foreach(['https://fcm.googleapis.com/fcm/send/abc','https://updates.push.services.mozilla.com/wpush/v2/abc','https://web.push.apple.com/Q123','https://db5.notify.windows.com/?token=abc'] as $url)push_check(pp_push_endpoint($url)===$url,'allowed provider');
foreach(['http://fcm.googleapis.com/fcm/send/a','https://fcm.googleapis.com.evil.test/fcm/send/a','https://127.0.0.1/x','https://fcm.googleapis.com:444/fcm/send/a','https://u@fcm.googleapis.com/fcm/send/a','https://fcm.googleapis.com/other','https://fcm.googleapis.com/fcm/send/a#x','https://fcm.googleapis.com\\@evil.test/fcm/send/a'] as $url)push_check(pp_push_endpoint($url)===null,'untrusted endpoint rejected');
$b64=static fn($s)=>rtrim(strtr(base64_encode($s),'+/','-_'),'=');
$sub=['endpoint'=>'https://fcm.googleapis.com/fcm/send/a','keys'=>['p256dh'=>$b64("\x04".str_repeat('p',64)),'auth'=>$b64(str_repeat('a',16))]];
push_check(pp_push_subscription($sub)['contentEncoding']==='aes128gcm','canonical subscription');
$sub['keys']['auth']='bad';try{pp_push_subscription($sub);throw new RuntimeException('Invalid key accepted');}catch(InvalidArgumentException){echo "PASS invalid key rejected\n";}
