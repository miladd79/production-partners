<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__).'/partner-console/chat-push.php';
$dir=pp_push_dir();
if(!$dir||!is_file($dir.'/vendor/autoload.php'))throw new RuntimeException('Private push runtime not installed.');
if(is_file($dir.'/vapid.json')){echo "Existing VAPID keys retained.\n";exit;}
require $dir.'/vendor/autoload.php';
$keys=\Minishlink\WebPush\VAPID::createVapidKeys();
$file=fopen($dir.'/vapid.json','x');
if(!$file)throw new RuntimeException('Unable to create private VAPID file.');
chmod($dir.'/vapid.json',0600);
fwrite($file,json_encode($keys,JSON_THROW_ON_ERROR));fclose($file);
echo "Private VAPID keys generated.\n";
