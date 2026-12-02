<?php
declare(strict_types=1);
define('PP_CONSOLE_ENTRY',true);
require dirname(__DIR__,2).'/partner-console/core.php';
require dirname(__DIR__,2).'/partner-console/chat.php';
header('Cache-Control: no-store');
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function pp_webhook_response(int $code): never {http_response_code($code);echo $code===200?'{"ok":true}':'{"ok":false}';exit;}
if(!pp_https()||!pp_tg_webhook_url())pp_webhook_response(404);
if(($_SERVER['REQUEST_METHOD']??'')!=='POST'){header('Allow: POST');pp_webhook_response(405);}
$secret=$_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN']??'';
if(!is_string($secret)||!preg_match('/\A[A-Za-z0-9_-]{64}\z/',$secret))pp_webhook_response(403);
if((int)($_SERVER['CONTENT_LENGTH']??0)>262144)pp_webhook_response(413);
if(!preg_match('~\Aapplication/json(?:\s*;|\z)~i',$_SERVER['CONTENT_TYPE']??''))pp_webhook_response(415);
try{
    $db=pp_db();if(!pp_tg_webhook_ready($db))pp_webhook_response(503);
    if(!pp_tg_webhook_secret_ok(pp_tg_config($db),$secret))pp_webhook_response(403);
    $raw=file_get_contents('php://input',false,null,0,262145);
    if($raw===false||strlen($raw)>262144)pp_webhook_response(413);
    try{$u=json_decode($raw,true,32,JSON_THROW_ON_ERROR|JSON_BIGINT_AS_STRING);}catch(JsonException){pp_webhook_response(400);}
    if(!is_array($u)||pp_tg_update_id($u)===null)pp_webhook_response(400);
    // Acknowledge only after the durable database transaction commits.
    pp_webhook_response(pp_tg_webhook_accept($db,$u,$secret));
}catch(Throwable $e){error_log('Telegram webhook: '.get_class($e));pp_webhook_response(503);}
