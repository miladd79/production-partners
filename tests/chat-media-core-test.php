<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/chat-media.php';
function media_check(bool $ok,string $message): void {if(!$ok)throw new RuntimeException($message);echo "PASS $message\n";}
$png=base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xo14AAAAASUVORK5CYII=',true);
$info=pp_chat_media_inspect($png,'image');
media_check($info['mime']==='image/png'&&$info['width']===1&&$info['height']===1&&$info['sha256']===hash('sha256',$png),'actual PNG metadata and hash');
foreach(['<svg xmlns="http://www.w3.org/2000/svg"/>','<?php echo 1; ?>','not an image',''] as $bad){
    try{pp_chat_media_inspect($bad,'image');throw new RuntimeException('Invalid image accepted');}catch(DomainException){echo "PASS invalid image rejected\n";}
}
try{pp_chat_media_inspect($png,'voice');throw new RuntimeException('Image accepted as audio');}catch(DomainException){echo "PASS non-audio rejected\n";}
media_check(pp_chat_media_range('',100)===null,'full response');
media_check(pp_chat_media_range('bytes=0-9',100)===[0,9],'explicit range');
media_check(pp_chat_media_range('bytes=90-',100)===[90,99],'open-ended range');
media_check(pp_chat_media_range('bytes=-12',100)===[88,99],'suffix range');
media_check(pp_chat_media_range('bytes=90-999',100)===[90,99],'range clamping');
foreach(['bytes=100-','bytes=-0','bytes=5-3','bytes=0-2,5-6','invalid'] as $bad){
    try{pp_chat_media_range($bad,100);throw new RuntimeException('Invalid range accepted');}catch(InvalidArgumentException){echo "PASS invalid range rejected\n";}
}
