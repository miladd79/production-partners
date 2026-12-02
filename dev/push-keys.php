<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/chat-push.php';
$dir=pp_push_dir();
if(!$dir||!is_file($dir.'/vendor/autoload.php'))throw new RuntimeException('Private push runtime not installed.');
if(is_file($dir.'/vapid.json')){
    if(!pp_push_keys())throw new RuntimeException('Existing VAPID file is unreadable or invalid. Restore it from a private backup.');
    echo "Existing VAPID keys retained.\n";exit;
}
require $dir.'/vendor/autoload.php';
$keys=\Minishlink\WebPush\VAPID::createVapidKeys();
$encoded=json_encode($keys,JSON_THROW_ON_ERROR);
$previousMask=umask(0077);
try{$file=fopen($dir.'/vapid.json','x');}finally{umask($previousMask);}
if(!$file)throw new RuntimeException('Unable to create private VAPID file.');
try{
    if(fwrite($file,$encoded)!==strlen($encoded)||!fflush($file))throw new RuntimeException('Unable to write the complete private VAPID file.');
}finally{fclose($file);}
echo "Private VAPID keys generated.\n";
